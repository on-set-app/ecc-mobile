import { MaterialSurface, useRimWidth } from '@/components/ui/chrome-material';
import type { IconSymbolName } from '@/components/ui/icon-symbol';
import {
  Button as SwiftButton,
  ConfirmationDialog,
  Host as SwiftHost,
  RNHostView,
  Text as SwiftText,
} from '@expo/ui/swift-ui';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import { Animated, Modal, Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import Svg, { Path } from 'react-native-svg';

import {
  initialSheetState,
  dropSheet,
  nextSheetState,
  sheetWatchdogMs,
  type SheetEvent,
  type SheetState,
} from '../sheet-presentation';
import { radius, space } from '../tokens';
import { noAnchors, resolveAnchor, withAnchor, withoutAnchor, type AnchorRegistry } from './confirm-anchor';
import { useTheme } from '../theme';
import { Button } from './Button';
import { useSheetBottomPadding } from './KeyboardAvoider';
import { ListRow } from './ListGroup';
import { Stack } from './Stack';
import { SheetPanel } from './SheetPanel';
import { useSheetPresence } from './sheet-presence';
import { Text } from './Text';

// =============================================================================
// ConfirmSheet — the ON-SET replacement for Alert.alert and centered dialogs.
// -----------------------------------------------------------------------------
// The design language has no centered modal: every interruption rises from
// the bottom as a sheet (scrim, and the floating SheetPanel with its grabber
// that every sheet is drawn on). This provider gives
// screens an imperative Alert-shaped API so call sites stay one expression:
//
//   const confirmSheet = useConfirmSheet();
//   confirmSheet.show({
//     title, message,
//     actions: [{ label, variant: 'destructive', onPress }],
//     cancelLabel: t('common.cancel'),
//   });
//
// Actions render as stacked full-width buttons in the order given; the
// cancel label (when provided) renders last as a ghost button. Scrim tap,
// hardware back, and cancel all dismiss and fire onDismiss. An action press
// dismisses first, then runs its onPress — same contract as Alert.alert.
// On iOS a decision is the system confirmation dialog instead; `anchor`
// names the ConfirmAnchor around the button that asks, so it grows from it.
// =============================================================================

/** The menu cards clip their rows (pressed fills) to the card's inner corners. */
function menuClip(rimWidth: number) {
  return { borderRadius: radius.lg - rimWidth, borderCurve: 'continuous', overflow: 'hidden' } as const;
}

export interface ConfirmSheetAction {
  label: string;
  variant?: 'primary' | 'secondary' | 'destructive';
  onPress?: () => void;
  /** Menu presentation only: marks the current choice with a checkmark. */
  selected?: boolean;
  /** Menu presentation only: a leading icon box, as on the design's sheet rows. */
  icon?: IconSymbolName;
  /** Menu presentation only: a second line under the label. */
  detail?: string;
}

export interface ConfirmSheetOptions {
  title: string;
  message?: string;
  actions?: ConfirmSheetAction[];
  /** Rendered last as a ghost button. Omit for sheets that must not offer a
   *  neutral way out (rare — prefer providing it). */
  cancelLabel?: string;
  /** Fired on scrim tap, hardware back, or the cancel button — not on
   *  action presses. */
  onDismiss?: () => void;
  /**
   * `confirm` (default): a decision — title, message, stacked buttons.
   * `menu`: an action sheet for "…" menus and pickers — the actions are a
   * grouped list (destructive rows red, the current choice checked) and
   * Cancel is its own row below, like the iOS action sheet.
   */
  presentation?: 'confirm' | 'menu';
  /**
   * iOS: the id of the ConfirmAnchor around the button that asks, so the
   * confirmation grows from it. Without one, or when that anchor is not
   * mounted, it rises from the bottom centre. Ignored by menus.
   */
  anchor?: string;
}

export interface ConfirmSheetApi {
  show(options: ConfirmSheetOptions): void;
}

/** iOS reports the Modal's show and dismissal; Android's Dialog has no onDismiss. */
const WAITS_FOR_NATIVE = Platform.OS === 'ios';

/**
 * On iOS a decision (`presentation: 'confirm'`) is the system confirmation
 * dialog (DESIGN.md, Materials): Liquid Glass on iOS 26+, growing from the
 * button that asks (ConfirmAnchor) or else from the bottom centre, a
 * destructive action red and Cancel apart. Android
 * and web keep the solid bottom sheet below, as do the menus that stay on it.
 */
const SYSTEM_DIALOG = Platform.OS === 'ios';

/** How long the system dialog takes to leave before an action runs, so one that shows another can. */
const DIALOG_EXIT_MS = 350;

const ConfirmSheetContext = createContext<ConfirmSheetApi | null>(null);

/** The system dialog: what it says, whether it shows, and who draws it (an anchor's token, or null for the bottom centre). */
interface DialogState {
  options: ConfirmSheetOptions | null;
  open: boolean;
  presenter: string | null;
}
const closedDialog: DialogState = { options: null, open: false, presenter: null };

/** What a ConfirmAnchor reads from its provider (iOS only). */
interface AnchorApi {
  dialog: DialogState;
  register(id: string, token: string): () => void;
  onChoose(action: ConfirmSheetAction): void;
  onPresentedChange(presenter: string | null, presented: boolean): void;
}
const ConfirmAnchorContext = createContext<AnchorApi | null>(null);

export function useConfirmSheet(): ConfirmSheetApi {
  const ctx = useContext(ConfirmSheetContext);
  if (!ctx) {
    throw new Error('useConfirmSheet must be used within ConfirmSheetProvider');
  }
  return ctx;
}

export function ConfirmSheetProvider({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const rimWidth = useRimWidth();
  const bottomPadding = useSheetBottomPadding();
  const [options, setOptions] = useState<ConfirmSheetOptions | null>(null);
  // An action's onPress must run after the sheet has left the tree —
  // Alert.alert semantics; some handlers immediately present another sheet.
  const pendingRef = useRef<(() => void) | null>(null);
  // The Modal's lifecycle (sheet-presentation.ts): on iOS each step waits for
  // its native event, and a sheet that never shows or never reports leaving
  // gets a fresh Modal, so a stuck host cannot swallow the app's touches.
  const [sheet, setSheet] = useState<SheetState>(initialSheetState);
  const sheetRef = useRef<SheetState>(initialSheetState);

  // The options as last set, for handlers that run outside a render (the
  // watchdog's refusal, Cancel). Written with every setOptions.
  const optionsRef = useRef<ConfirmSheetOptions | null>(null);
  const putOptions = useCallback((next: ConfirmSheetOptions | null) => {
    optionsRef.current = next;
    setOptions(next);
  }, []);
  // Set when the chosen action waits for the fresh Modal (see below).
  const pendingAfterRemountRef = useRef(false);

  const runPending = useCallback(() => {
    const pending = pendingRef.current;
    pendingRef.current = null;
    pending?.();
  }, []);

  const step = useCallback(
    (event: SheetEvent) => {
      const moved = nextSheetState(sheetRef.current, event, { waitsForNative: WAITS_FOR_NATIVE });
      sheetRef.current = moved.state;
      setSheet(moved.state);
      if (moved.refused) {
        if (__DEV__) console.warn('[ConfirmSheet] the sheet went away without the user (refused, or dismissed by iOS)');
        pendingRef.current = null;
        // Cleared first, then whoever asked hears it went away: a sheet
        // their onDismiss shows is kept.
        dropSheet(optionsRef.current, () => putOptions(null));
      }
      if (moved.runPending === 'now') runPending();
      // After the fresh Modal mounts, and a frame later: the thrown-away
      // controller may still be animating out, and a sheet the action shows
      // at once would be refused.
      else if (moved.runPending === 'nextFrame') pendingAfterRemountRef.current = true;
    },
    [putOptions, runPending],
  );

  useEffect(() => {
    if (!pendingAfterRemountRef.current) return undefined;
    pendingAfterRemountRef.current = false;
    const frame = requestAnimationFrame(runPending);
    return () => cancelAnimationFrame(frame);
  }, [sheet.generation, runPending]);

  useEffect(() => {
    const ms = sheetWatchdogMs(sheet.phase, { waitsForNative: WAITS_FOR_NATIVE });
    if (ms === null) return undefined;
    const timer = setTimeout(() => step('timeout'), ms);
    return () => clearTimeout(timer);
  }, [sheet, step]);

  const show = useCallback(
    (next: ConfirmSheetOptions) => {
      pendingRef.current = null;
      putOptions(next);
      step('show');
    },
    [putOptions, step],
  );

  const dismiss = useCallback(() => {
    step('hide');
    dropSheet(optionsRef.current, () => putOptions(null));
  }, [putOptions, step]);

  const runAction = useCallback(
    (action: ConfirmSheetAction) => {
      if (WAITS_FOR_NATIVE) {
        // Modal.onDismiss (iOS-only) fires the action once the sheet has
        // actually left the screen — required when the action presents
        // another modal.
        pendingRef.current = action.onPress ?? null;
        putOptions(null);
        step('hide');
      } else {
        putOptions(null);
        step('hide');
        action.onPress?.();
      }
    },
    [putOptions, step],
  );

  const onModalShown = useCallback(() => step('shown'), [step]);

  // The machine decides whether this onDismiss is the sheet's own (and runs
  // the pending action then), or a late one from a sheet already replaced.
  const onModalHidden = useCallback(() => step('dismissed'), [step]);

  // --- The system dialog (iOS decisions) ---------------------------------
  // The content stays after the dialog closes, so it is still drawn while
  // the dialog animates away; `open` presents and dismisses it. `presenter`
  // is the ConfirmAnchor it grows from (its token), or null for the bottom
  // centre: one dialog at a time, whoever draws it.
  const [dialog, setDialog] = useState<DialogState>(closedDialog);
  const dialogRef = useRef<DialogState>(closedDialog);
  const dialogActionRef = useRef<(() => void) | null>(null);
  const putDialog = useCallback((next: DialogState) => {
    dialogRef.current = next;
    setDialog(next);
  }, []);
  const onDialogPresentedChange = useCallback(
    (presenter: string | null, presented: boolean) => {
      const current = dialogRef.current;
      // A late report from a dialog already replaced, or already closed.
      if (presented || !current.open || current.presenter !== presenter) return;
      const action = dialogActionRef.current;
      dialogActionRef.current = null;
      putDialog({ ...current, open: false });
      if (action) setTimeout(action, DIALOG_EXIT_MS);
      else current.options?.onDismiss?.();
    },
    [putDialog],
  );
  const onDialogChoose = useCallback((action: ConfirmSheetAction) => {
    dialogActionRef.current = action.onPress ?? null;
  }, []);

  // The anchors mounted under this provider (confirm-anchor.ts). Read only
  // when a confirmation shows, so registering re-renders nothing.
  const anchorsRef = useRef<AnchorRegistry>(noAnchors);
  const registerAnchor = useCallback(
    (id: string, token: string) => {
      anchorsRef.current = withAnchor(anchorsRef.current, id, token);
      return () => {
        anchorsRef.current = withoutAnchor(anchorsRef.current, id, token);
        // Its button went away with the dialog open: iOS takes the dialog
        // down and reports nothing, so whoever asked hears it went away.
        onDialogPresentedChange(token, false);
      };
    },
    [onDialogPresentedChange],
  );

  const showAny = useCallback(
    (next: ConfirmSheetOptions) => {
      if (SYSTEM_DIALOG && next.presentation !== 'menu') {
        dialogActionRef.current = null;
        putDialog({ options: next, open: true, presenter: resolveAnchor(anchorsRef.current, next.anchor) });
        return;
      }
      show(next);
    },
    [putDialog, show],
  );

  const anchorApi = useMemo<AnchorApi>(
    () => ({ dialog, register: registerAnchor, onChoose: onDialogChoose, onPresentedChange: onDialogPresentedChange }),
    [dialog, registerAnchor, onDialogChoose, onDialogPresentedChange],
  );

  const api = useMemo<ConfirmSheetApi>(() => ({ show: showAny }), [showAny]);

  // The scrim fades, the panel slides; the Modal stays up until it has left,
  // so iOS reports the dismissal (and the pending action runs) after the exit.
  const presence = useSheetPresence(options !== null, sheet.generation);
  // What the sheet says stays drawn while it leaves: the options are cleared
  // the moment it is dismissed.
  const [lastShown, setLastShown] = useState<ConfirmSheetOptions | null>(null);
  if (options !== null && options !== lastShown) setLastShown(options);
  const drawn = options ?? lastShown;

  return (
    <ConfirmSheetContext.Provider value={api}>
      <ConfirmAnchorContext.Provider value={SYSTEM_DIALOG ? anchorApi : null}>{children}</ConfirmAnchorContext.Provider>
      {SYSTEM_DIALOG ? (
        <BottomCentreDialog
          options={dialog.presenter === null ? dialog.options : null}
          open={dialog.open && dialog.presenter === null}
          onChoose={onDialogChoose}
          onPresentedChange={onDialogPresentedChange}
        />
      ) : null}
      <Modal
        key={sheet.generation}
        visible={presence.mounted}
        transparent
        animationType="none"
        onRequestClose={dismiss}
        onShow={onModalShown}
        onDismiss={WAITS_FOR_NATIVE ? onModalHidden : undefined}
      >
        {/* Inert while it leaves: nothing in a sheet already dismissed answers. */}
        <View style={{ flex: 1, justifyContent: 'flex-end' }} pointerEvents={options === null ? 'none' : 'auto'}>
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: presence.scrimOpacity }]}>
            <Pressable
              style={[StyleSheet.absoluteFill, { backgroundColor: theme.scrimSheet }]}
              onPress={dismiss}
              accessibilityRole="button"
              accessibilityLabel={drawn?.cancelLabel ?? drawn?.title ?? ''}
            />
          </Animated.View>
          <SheetPanel
            style={{ maxHeight: '92%', flexShrink: 1 }}
            contentStyle={{ paddingHorizontal: space[5], paddingTop: space[3], paddingBottom: bottomPadding }}
            onDragDismiss={dismiss}
            presence={presence.panel}
          >
            {drawn?.presentation === 'menu' ? (
              <Stack gap={3}>
                {drawn.title || drawn.message ? (
                  <Stack gap={1} style={{ paddingHorizontal: space[2] }}>
                    {drawn.title ? (
                      <Text variant="headline" tone="primary" align="center">
                        {drawn.title}
                      </Text>
                    ) : null}
                    {drawn.message ? (
                      <Text variant="footnote" tone="secondary" align="center">
                        {drawn.message}
                      </Text>
                    ) : null}
                  </Stack>
                ) : null}
                {/* Clipped on an inner view, so the card's shadow is not cut off on iOS. */}
                <MaterialSurface tone="card" cornerRadius={radius.lg}>
                  <View style={menuClip(rimWidth)}>
                  {(drawn.actions ?? []).map((action, index) => (
                    <View key={`${index}-${action.label}`}>
                      {index > 0 ? (
                        <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.border, marginStart: space[4] }} />
                      ) : null}
                      <ListRow
                        title={action.label}
                        subtitle={action.detail}
                        icon={action.icon}
                        tone={action.variant === 'destructive' ? 'danger' : 'primary'}
                        chevron={false}
                        onPress={() => runAction(action)}
                        trailing={action.selected ? <CheckGlyph color={theme.text.primary} /> : undefined}
                        accessibilityLabel={[action.label, action.detail].filter(Boolean).join(', ')}
                      />
                    </View>
                  ))}
                  </View>
                </MaterialSurface>
                {drawn.cancelLabel ? (
                  <MaterialSurface tone="card" cornerRadius={radius.lg}>
                    <View style={menuClip(rimWidth)}>
                      <ListRow title={drawn.cancelLabel} chevron={false} onPress={dismiss} />
                    </View>
                  </MaterialSurface>
                ) : null}
              </Stack>
            ) : (
            <Stack gap={4}>
              <Stack gap={1}>
                <Text variant="title3" tone="primary">
                  {drawn?.title ?? ''}
                </Text>
                {drawn?.message ? (
                  <Text variant="callout" tone="secondary">
                    {drawn.message}
                  </Text>
                ) : null}
              </Stack>
              <Stack gap={2}>
                {(drawn?.actions ?? []).map((action, index) => (
                  <Button
                    key={`${index}-${action.label}`}
                    label={action.label}
                    variant={action.variant ?? 'primary'}
                    size="lg"
                    fullWidth
                    onPress={() => runAction(action)}
                  />
                ))}
                {drawn?.cancelLabel ? (
                  <Button
                    label={drawn.cancelLabel}
                    variant="secondary"
                    size="lg"
                    fullWidth
                    onPress={dismiss}
                  />
                ) : null}
              </Stack>
            </Stack>
            )}
          </SheetPanel>
        </View>
      </Modal>
    </ConfirmSheetContext.Provider>
  );
}

/**
 * The system confirmation dialog, attached to its trigger: iOS 26 shows it as
 * a popover growing from the trigger, with no Cancel row (a tap outside
 * cancels, and fires onDismiss); earlier iOS shows the action sheet with
 * Cancel. An action's press is recorded and runs once the dialog has gone
 * (onPresentedChange), the same order as the sheet's. Drawn by a
 * ConfirmAnchor around the button that asks, or by the bottom-centre anchor.
 */
function SystemConfirmDialog({
  options: shown,
  open,
  presenter,
  onChoose,
  onPresentedChange,
  trigger,
}: {
  options: ConfirmSheetOptions | null;
  open: boolean;
  presenter: string | null;
  onChoose: (action: ConfirmSheetAction) => void;
  onPresentedChange: (presenter: string | null, presented: boolean) => void;
  trigger: ReactNode;
}) {
  return (
    <ConfirmationDialog
      title={shown?.title ?? ''}
      titleVisibility="visible"
      isPresented={open}
      onIsPresentedChange={(presented) => onPresentedChange(presenter, presented)}
    >
      <ConfirmationDialog.Trigger>{trigger}</ConfirmationDialog.Trigger>
      <ConfirmationDialog.Actions>
        {(shown?.actions ?? []).map((action, index) => (
          <SwiftButton
            key={`${index}-${action.label}`}
            label={action.label}
            role={action.variant === 'destructive' ? 'destructive' : undefined}
            onPress={() => onChoose(action)}
          />
        ))}
        {shown?.cancelLabel ? <SwiftButton label={shown.cancelLabel} role="cancel" /> : null}
      </ConfirmationDialog.Actions>
      {shown?.message ? (
        <ConfirmationDialog.Message>
          <SwiftText>{shown.message}</SwiftText>
        </ConfirmationDialog.Message>
      ) : null}
    </ConfirmationDialog>
  );
}

/**
 * Where a confirmation has no button to grow from (it follows a network
 * answer, a toast, a gesture, another sheet): a one-point anchor at the bottom
 * centre of the screen, so it rises from there. The strip draws nothing and
 * takes no touches.
 */
function BottomCentreDialog({
  options,
  open,
  onChoose,
  onPresentedChange,
}: {
  options: ConfirmSheetOptions | null;
  open: boolean;
  onChoose: (action: ConfirmSheetAction) => void;
  onPresentedChange: (presenter: string | null, presented: boolean) => void;
}) {
  return (
    <View pointerEvents="none" style={dialogStrip}>
      <SwiftHost style={dialogAnchor} ignoreSafeArea="all">
        <SystemConfirmDialog
          options={options}
          open={open}
          presenter={null}
          onChoose={onChoose}
          onPresentedChange={onPresentedChange}
          trigger={<SwiftText> </SwiftText>}
        />
      </SwiftHost>
    </View>
  );
}

const dialogStrip = { position: 'absolute', start: 0, end: 0, bottom: 0, height: 1, alignItems: 'center' } as const;
/** A one-point anchor in the middle of the strip: where iOS 26 shows the dialog as a popover, it rises from the bottom centre. */
const dialogAnchor = { width: 1, height: 1 } as const;

/**
 * The button that asks for a confirmation, so the confirmation grows from it
 * (DESIGN.md, Materials). Wrap the button and pass the same id as `anchor`:
 *
 *   <ConfirmAnchor id="delete-account">
 *     <Button label={t('settings.deleteAccount')} onPress={askToDelete} />
 *   </ConfirmAnchor>
 *   confirmSheet.show({ anchor: 'delete-account', title, actions, cancelLabel });
 *
 * The button keeps its own press: React Native still dispatches touches to
 * content hosted in the normal tree (RNHostView). On iOS the button is the
 * trigger of the system dialog, inside a SwiftUI host sized like a View
 * (`style`); on Android and web it is drawn as it is. Ids are per screen;
 * where a list repeats the button, give each row its own id.
 */
export function ConfirmAnchor({
  id,
  style,
  children,
}: {
  id: string;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const anchors = useContext(ConfirmAnchorContext);
  const token = useId();
  const register = anchors?.register;
  useEffect(() => register?.(id, token), [register, id, token]);
  if (!anchors) return style ? <View style={style}>{children}</View> : <>{children}</>;
  const mine = anchors.dialog.presenter === token;
  return (
    <SwiftHost style={style} ignoreSafeArea="all">
      <SystemConfirmDialog
        options={mine ? anchors.dialog.options : null}
        open={mine && anchors.dialog.open}
        presenter={token}
        onChoose={anchors.onChoose}
        onPresentedChange={anchors.onPresentedChange}
        trigger={
          <RNHostView matchContents boundedByHost>
            <>{children}</>
          </RNHostView>
        }
      />
    </SwiftHost>
  );
}

/**
 * A modal route's own sheet host. The app-wide provider's Modal lives in the
 * app root, and on iOS a Modal is presented by the view controller it is
 * mounted under: the root one, which is already presenting the route's
 * sheet, so UIKit refuses and the confirmation never appears (QA
 * 2026-12-17: Add role on a live call did nothing). Wrapped in this, the
 * route's `useConfirmSheet()` gets a provider mounted inside the sheet, the
 * way RoleSkillPicker's Modal is. src/design/modal-routes.test.ts keeps every
 * modal route that asks with a sheet on it.
 */
export function withScreenConfirmSheet<P extends object>(Screen: ComponentType<P>): ComponentType<P> {
  function WithScreenConfirmSheet(props: P) {
    return (
      <ConfirmSheetProvider>
        <Screen {...props} />
      </ConfirmSheetProvider>
    );
  }
  WithScreenConfirmSheet.displayName = `withScreenConfirmSheet(${Screen.displayName ?? Screen.name})`;
  return WithScreenConfirmSheet;
}

function CheckGlyph({ color }: { color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path d="M5 12.5l4.5 4.5L19 7.5" stroke={color} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
