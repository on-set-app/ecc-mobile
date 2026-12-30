import { MaterialSurface, useRimWidth } from '@/components/ui/chrome-material';
import type { IconSymbolName } from '@/components/ui/icon-symbol';
import {
  Button as SwiftButton,
  ConfirmationDialog,
  Host as SwiftHost,
  Text as SwiftText,
} from '@expo/ui/swift-ui';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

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
import { useTheme } from '../theme';
import { Button } from './Button';
import { ListRow } from './ListGroup';
import { Stack } from './Stack';
import { SheetPanel } from './SheetPanel';
import { Text } from './Text';

// =============================================================================
// ConfirmSheet — the ON-SET replacement for Alert.alert and centered dialogs.
// -----------------------------------------------------------------------------
// The design language has no centered modal: every interruption rises from
// the bottom as a sheet (scrim + grabber + top-rounded surface), matching
// ReportSheet / the filter sheets. This provider gives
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
}

export interface ConfirmSheetApi {
  show(options: ConfirmSheetOptions): void;
}

/** iOS reports the Modal's show and dismissal; Android's Dialog has no onDismiss. */
const WAITS_FOR_NATIVE = Platform.OS === 'ios';

/**
 * On iOS a decision (`presentation: 'confirm'`) is the system confirmation
 * dialog (DESIGN.md, Materials): Liquid Glass on iOS 26+, rising from the
 * bottom of the screen, a destructive action red and Cancel apart. Android
 * and web keep the solid bottom sheet below, as do the menus that stay on it.
 */
const SYSTEM_DIALOG = Platform.OS === 'ios';

/** How long the system dialog takes to leave before an action runs, so one that shows another can. */
const DIALOG_EXIT_MS = 350;

const ConfirmSheetContext = createContext<ConfirmSheetApi | null>(null);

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
  // the dialog animates away; `dialogOpen` presents and dismisses it.
  const [dialog, setDialog] = useState<ConfirmSheetOptions | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const dialogRef = useRef<ConfirmSheetOptions | null>(null);
  const dialogActionRef = useRef<(() => void) | null>(null);
  const putDialog = useCallback((next: ConfirmSheetOptions | null) => {
    dialogRef.current = next;
    if (next) setDialog(next);
    setDialogOpen(next !== null);
  }, []);
  const onDialogPresentedChange = useCallback(
    (presented: boolean) => {
      if (presented) return;
      const left = dialogRef.current;
      const action = dialogActionRef.current;
      dialogActionRef.current = null;
      putDialog(null);
      if (action) setTimeout(action, DIALOG_EXIT_MS);
      else left?.onDismiss?.();
    },
    [putDialog],
  );

  const showAny = useCallback(
    (next: ConfirmSheetOptions) => {
      if (SYSTEM_DIALOG && next.presentation !== 'menu') {
        dialogActionRef.current = null;
        putDialog(next);
        return;
      }
      show(next);
    },
    [putDialog, show],
  );

  const api = useMemo<ConfirmSheetApi>(() => ({ show: showAny }), [showAny]);

  return (
    <ConfirmSheetContext.Provider value={api}>
      {children}
      {SYSTEM_DIALOG ? (
        <SystemConfirmDialog
          options={dialog}
          open={dialogOpen}
          onChoose={(action) => {
            dialogActionRef.current = action.onPress ?? null;
          }}
          onPresentedChange={onDialogPresentedChange}
        />
      ) : null}
      <Modal
        key={sheet.generation}
        visible={options !== null}
        transparent
        animationType="slide"
        onRequestClose={dismiss}
        onShow={onModalShown}
        onDismiss={WAITS_FOR_NATIVE ? onModalHidden : undefined}
      >
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Pressable
            style={[StyleSheet.absoluteFill, { backgroundColor: theme.scrimSheet }]}
            onPress={dismiss}
            accessibilityRole="button"
            accessibilityLabel={options?.cancelLabel ?? options?.title ?? ''}
          />
          <SheetPanel
            style={{
              paddingHorizontal: space[5],
              paddingBottom: Platform.OS === 'ios' ? space[8] : space[5],
            }}
          >
            {options?.presentation === 'menu' ? (
              <Stack gap={3}>
                {options.title || options.message ? (
                  <Stack gap={1} style={{ paddingHorizontal: space[2] }}>
                    {options.title ? (
                      <Text variant="headline" tone="primary" align="center">
                        {options.title}
                      </Text>
                    ) : null}
                    {options.message ? (
                      <Text variant="footnote" tone="secondary" align="center">
                        {options.message}
                      </Text>
                    ) : null}
                  </Stack>
                ) : null}
                {/* Clipped on an inner view, so the card's shadow is not cut off on iOS. */}
                <MaterialSurface tone="card" cornerRadius={radius.lg}>
                  <View style={menuClip(rimWidth)}>
                  {(options.actions ?? []).map((action, index) => (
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
                {options.cancelLabel ? (
                  <MaterialSurface tone="card" cornerRadius={radius.lg}>
                    <View style={menuClip(rimWidth)}>
                      <ListRow title={options.cancelLabel} chevron={false} onPress={dismiss} />
                    </View>
                  </MaterialSurface>
                ) : null}
              </Stack>
            ) : (
            <Stack gap={4}>
              <Stack gap={1}>
                <Text variant="title3" tone="primary">
                  {options?.title ?? ''}
                </Text>
                {options?.message ? (
                  <Text variant="callout" tone="secondary">
                    {options.message}
                  </Text>
                ) : null}
              </Stack>
              <Stack gap={2}>
                {(options?.actions ?? []).map((action, index) => (
                  <Button
                    key={`${index}-${action.label}`}
                    label={action.label}
                    variant={action.variant ?? 'primary'}
                    size="lg"
                    fullWidth
                    onPress={() => runAction(action)}
                  />
                ))}
                {options?.cancelLabel ? (
                  <Button
                    label={options.cancelLabel}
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
 * The system confirmation dialog, attached to a one-point anchor at the
 * bottom centre of the screen so it rises from there. On iOS 26 it shows as
 * a popover with no Cancel row (a tap outside cancels, and fires onDismiss);
 * earlier iOS shows the action sheet with Cancel. The strip draws nothing and takes
 * no touches. An action's press is recorded and runs once the dialog has
 * gone (onPresentedChange), the same order as the sheet's.
 */
function SystemConfirmDialog({
  options: shown,
  open,
  onChoose,
  onPresentedChange,
}: {
  options: ConfirmSheetOptions | null;
  open: boolean;
  onChoose: (action: ConfirmSheetAction) => void;
  onPresentedChange: (presented: boolean) => void;
}) {
  return (
    <View pointerEvents="none" style={dialogStrip}>
      <SwiftHost style={dialogAnchor} ignoreSafeArea="all">
        <ConfirmationDialog
          title={shown?.title ?? ''}
          titleVisibility="visible"
          isPresented={open}
          onIsPresentedChange={onPresentedChange}
        >
          <ConfirmationDialog.Trigger>
            <SwiftText> </SwiftText>
          </ConfirmationDialog.Trigger>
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
      </SwiftHost>
    </View>
  );
}

const dialogStrip = { position: 'absolute', start: 0, end: 0, bottom: 0, height: 1, alignItems: 'center' } as const;
/** A one-point anchor in the middle of the strip: where iOS 26 shows the dialog as a popover, it rises from the bottom centre. */
const dialogAnchor = { width: 1, height: 1 } as const;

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
