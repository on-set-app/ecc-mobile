import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formSheetVerbState } from '../sheet-action';
import { useTheme } from '../theme';
import { space } from '../tokens';
import { Button } from './Button';
import { KeyboardAvoider, KeyboardScrollView, useSheetBottomPadding } from './KeyboardAvoider';
import { SheetBar } from './SheetBar';
import { SheetCloseButton } from './SheetCloseButton';
import { SheetConfirmButton } from './SheetConfirmButton';
import { SheetPanel } from './SheetPanel';
import { useSheetPresence } from './sheet-presence';
import { Stack } from './Stack';
import { Text } from './Text';

// =============================================================================
// FormSheet — the form sheet (one implementation for every screen).
// -----------------------------------------------------------------------------
// DESIGN.md, Sheets: a grabber, the round close button leading, the title
// centred, scrim tap, Android back or a pull down to dismiss. Then one of
// two shapes, never both:
//   - `verb`: a sheet that filters, picks a date or edits. Its verb (Apply,
//     Done, Save) is the round gold check trailing the bar
//     (SheetConfirmButton), labelled with the verb for screen readers and the
//     e2e flows; muted when disabled, never hidden. No footer.
//   - `action`: a sheet that sends or ends something (Send offer, Block,
//     Decline offer). The bar holds only the close button; the action is one
//     full-width button at the foot that names it, the gold primary or red
//     for `tone: 'danger'`. It rides above the keyboard.
// Cancel is the round xmark button (SheetCloseButton), labelled with the
// cancel label; a stepping sheet's Back is the round back button.
//
// The sheet is SheetPanel: it floats off the screen's edges like the iOS 26
// sheet, glass on iOS 26+ and solid elsewhere. It is our own sheet, not the
// system's (@expo/ui BottomSheet), because of the keyboard: our fields keep
// the one keyboard behaviour (KeyboardAvoider and KeyboardScrollView), so
// the sheet rides up and floats above the keys, and the focused field and
// the action stay in view. Every dismiss path (scrim, hardware back, Cancel)
// is blocked while `busy`, so a sheet cannot vanish mid-request.
// =============================================================================

const SHEET_MAX_HEIGHT = '92%';

/** The round gold check of a sheet that filters, picks or edits. */
export interface FormSheetVerb {
  /** The verb, spoken by screen readers and matched by the e2e flows ("Apply filters"). */
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /**
   * Shows a spinner in the check (same size). Defaults to the sheet's
   * `busy`: a sheet's one request is its verb's.
   */
  busy?: boolean;
  /** Spoken with the verb; say why it is disabled while it is. */
  accessibilityHint?: string;
  testID?: string;
}

/** The one full-width button at the foot of a sheet that sends or ends something. */
export interface FormSheetAction {
  /** Names the action ("Send offer", "Block", "Decline offer"). */
  label: string;
  onPress: () => void;
  /** `danger` (red) for an action that blocks, declines or cancels. */
  tone?: 'primary' | 'danger';
  disabled?: boolean;
  /** A spinner in the button. Defaults to the sheet's `busy`. */
  busy?: boolean;
  /** Spoken with the action; say why it is disabled while it is. */
  accessibilityHint?: string;
  testID?: string;
}

export interface FormSheetProps {
  visible: boolean;
  /**
   * The bar's title. Leave it out only when the sheet's first line is its
   * own heading (a question the content asks), so it is not said twice.
   */
  title?: string;
  /** A footnote under the title (the talent filter's live count). */
  subtitle?: string;
  /** Cancel, scrim tap and hardware back. */
  onCancel: () => void;
  /** The leading close button's accessibility label. Defaults to "Cancel". */
  cancelLabel?: string;
  /** Accessibility label of the scrim. Defaults to the cancel label. */
  scrimLabel?: string;
  /** The round gold check trailing the bar (Apply, Done, Save). */
  verb?: FormSheetVerb;
  /** The full-width action at the foot instead of a bar verb (Send offer, Block). */
  action?: FormSheetAction;
  /** Blocks every dismiss path and the verb while a request is in flight. */
  busy?: boolean;
  /** @deprecated alias of `busy`. */
  locked?: boolean;
  /** Gap between children (space key). Default 6 (24 pt between groups). */
  gap?: keyof typeof space;
  /**
   * Replaces the leading Cancel with another bar action — Back inside a
   * sheet that steps (DESIGN.md: Cancel on step 1, Back after). Android's
   * back button follows it; the scrim still calls `onCancel`.
   */
  leadingAction?: { label: string; onPress: () => void };
  /** Pinned between the bar and the scrolling content (a search field). */
  header?: ReactNode;
  /**
   * Hold the sheet at its full height, so content that changes length (a
   * list being filtered, a step with fewer rows) does not make it jump.
   */
  fill?: boolean;
  /**
   * iOS only: called once the sheet has finished closing (the modal's own
   * onDismiss, after the panel's slide out). Navigate from here rather than in the same tick as hiding
   * the sheet: a stack change while the modal is still leaving can leave
   * iOS showing an empty screen. Other platforms never call it.
   */
  onDismissed?: () => void;
  children: ReactNode;
}

export function FormSheet({
  visible,
  title,
  subtitle,
  onCancel,
  cancelLabel,
  scrimLabel,
  verb,
  action,
  busy = false,
  locked: lockedAlias = false,
  gap = 6,
  leadingAction,
  header,
  fill = false,
  onDismissed,
  children,
}: FormSheetProps) {
  const { t } = useTranslation();
  const locked = busy || lockedAlias;
  const cancelText = cancelLabel ?? t('common.cancel');
  const theme = useTheme();
  const bottomPadding = useSheetBottomPadding();
  const insets = useSafeAreaInsets();
  const verbState = formSheetVerbState(verb ?? {}, locked);
  // The scrim fades, the panel slides; the Modal stays up until it has left.
  const presence = useSheetPresence(visible);
  const cancel = () => {
    if (!locked) onCancel();
  };
  const leading = () => {
    if (locked) return;
    if (leadingAction) leadingAction.onPress();
    else onCancel();
  };

  return (
    <Modal
      visible={presence.mounted}
      animationType="none"
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={leading}
      onDismiss={Platform.OS === 'ios' ? onDismissed : undefined}
    >
      {/* Inert while it leaves: nothing in a sheet already closed answers. */}
      <View style={{ flex: 1 }} pointerEvents={visible ? 'auto' : 'none'}>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: presence.scrimOpacity }]}>
          <Pressable
            style={[StyleSheet.absoluteFill, { backgroundColor: theme.scrimSheet }]}
            onPress={cancel}
            accessibilityRole="button"
            accessibilityLabel={scrimLabel ?? cancelText}
          />
        </Animated.View>
        {/* The sheet floats above the keyboard and shrinks when it opens
            (its content scrolls); the top inset keeps its bar out from
            under the status bar while it does. */}
        <KeyboardAvoider style={{ justifyContent: 'flex-end', paddingTop: insets.top + space[2] }}>
          <SheetPanel
            style={[fill ? { height: SHEET_MAX_HEIGHT } : { maxHeight: SHEET_MAX_HEIGHT }, { flexShrink: 1 }]}
            contentStyle={{ paddingBottom: action ? 0 : bottomPadding }}
            onDragDismiss={locked ? undefined : onCancel}
            presence={presence.panel}
          >
            {/* Header: close leading, title centred, the check trailing. */}
            <SheetBar
              leading={
                <SheetCloseButton
                  label={leadingAction?.label ?? cancelText}
                  kind={leadingAction ? 'back' : 'close'}
                  onPress={leading}
                  disabled={locked}
                />
              }
              title={
                title ? (
                  <View style={{ alignItems: 'center', maxWidth: '100%' }}>
                    <Text variant="sheetTitle" align="center" numberOfLines={1} accessibilityRole="header">
                      {title}
                    </Text>
                    {subtitle ? (
                      <Text variant="footnote" tone="secondary" align="center" numberOfLines={1}>
                        {subtitle}
                      </Text>
                    ) : null}
                  </View>
                ) : null
              }
              trailing={
                verb ? (
                  <SheetConfirmButton
                    label={verb.label}
                    onPress={verb.onPress}
                    disabled={verbState.disabled}
                    busy={verbState.busy}
                    accessibilityHint={verb.accessibilityHint}
                    testID={verb.testID}
                  />
                ) : null
              }
            />

            {header ? (
              <View style={{ paddingHorizontal: space[4], paddingTop: space[1], paddingBottom: space[2] }}>
                {header}
              </View>
            ) : null}

            <KeyboardScrollView
              contentContainerStyle={{
                paddingHorizontal: space[4],
                paddingTop: space[2],
                paddingBottom: space[6],
              }}
            >
              <Stack gap={gap}>{children}</Stack>
            </KeyboardScrollView>

            {action ? (
              <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: bottomPadding }}>
                <Button
                  label={action.label}
                  variant={action.tone === 'danger' ? 'danger' : 'primary'}
                  size="lg"
                  fullWidth
                  // In flight it keeps its colour with a spinner; only a
                  // real disabled state mutes it (as the bar's check does).
                  disabled={Boolean(action.disabled) && !(action.busy ?? locked)}
                  loading={action.busy ?? locked}
                  accessibilityHint={action.accessibilityHint}
                  onPress={action.onPress}
                  testID={action.testID}
                />
              </View>
            ) : null}
          </SheetPanel>
        </KeyboardAvoider>
      </View>
    </Modal>
  );
}
