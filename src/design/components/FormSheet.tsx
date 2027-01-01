import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formSheetVerbState } from '../sheet-action';
import { useTheme } from '../theme';
import { space } from '../tokens';
import { HeaderTextButton } from './HeaderTextButton';
import { KeyboardAvoider, KeyboardScrollView, useSheetBottomPadding } from './KeyboardAvoider';
import { SheetBar } from './SheetBar';
import { SheetCloseButton } from './SheetCloseButton';
import { SheetPanel } from './SheetPanel';
import { useSheetPresence } from './sheet-presence';
import { Stack } from './Stack';
import { Text } from './Text';

// =============================================================================
// FormSheet — the form sheet (one implementation for every screen).
// -----------------------------------------------------------------------------
// DESIGN.md, Sheets: a grabber, the round close button leading and the verb
// trailing in the sheet's own bar, scrim tap or Android back to dismiss. "Make an offer" and
// other commitments keep one big footer button instead of a bar verb — pass
// `footer` and omit `verb`. The bar verb is the sheet's primary action: a
// the shared gold primary (round 4, E4 — decision 10), red for
// `tone: 'danger'`, muted when disabled, never hidden. Cancel is the round
// xmark button (SheetCloseButton), labelled with the cancel label; a
// stepping sheet's Back is the round back button.
//
// The sheet is SheetPanel: it floats off the screen's edges like the iOS 26
// sheet, glass on iOS 26+ and solid elsewhere. It is our own sheet, not the
// system's (@expo/ui BottomSheet), because of the keyboard: our fields keep
// the one keyboard behaviour (KeyboardAvoider and KeyboardScrollView), so
// the sheet rides up and floats above the keys, and the focused field and
// the footer stay in view. Every dismiss path (scrim, hardware back, Cancel)
// is blocked while `busy`, so a sheet cannot vanish mid-request.
// =============================================================================

const SHEET_MAX_HEIGHT = '92%';

export interface FormSheetVerb {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /**
   * Shows a spinner in the verb's pill (same size). Defaults to the sheet's
   * `busy`: a sheet's one request is its verb's.
   */
  busy?: boolean;
  tone?: 'primary' | 'danger';
  /** Spoken with the verb; say why it is disabled while it is. */
  accessibilityHint?: string;
}

export interface FormSheetProps {
  visible: boolean;
  /**
   * The bar's title. Leave it out only when the sheet's first line is its
   * own heading (a question the content asks), so it is not said twice.
   */
  title?: string;
  /** Cancel, scrim tap and hardware back. */
  onCancel: () => void;
  /** The leading close button's accessibility label. Defaults to "Cancel". */
  cancelLabel?: string;
  /** Accessibility label of the scrim. Defaults to the cancel label. */
  scrimLabel?: string;
  /** Trailing bar verb (Send, Apply). */
  verb?: FormSheetVerb;
  /** One big footer action instead of a bar verb (Make an offer). */
  footer?: ReactNode;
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
  onCancel,
  cancelLabel,
  scrimLabel,
  verb,
  footer,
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
            contentStyle={{ paddingBottom: footer ? 0 : bottomPadding }}
            onDragDismiss={locked ? undefined : onCancel}
            presence={presence.panel}
          >
            {/* Header: close leading, title centred, verb trailing. */}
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
                  <Text variant="headline" align="center" numberOfLines={1} accessibilityRole="header">
                    {title}
                  </Text>
                ) : null
              }
              trailing={
                verb ? (
                  <HeaderTextButton
                    label={verb.label}
                    onPress={verb.onPress}
                    disabled={verbState.disabled}
                    busy={verbState.busy}
                    tone={verb.tone}
                    accessibilityHint={verb.accessibilityHint}
                    prominent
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

            {footer ? (
              <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: bottomPadding }}>
                {footer}
              </View>
            ) : null}
          </SheetPanel>
        </KeyboardAvoider>
      </View>
    </Modal>
  );
}
