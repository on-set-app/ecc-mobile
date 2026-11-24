import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../theme';
import { MIN_TOUCH_TARGET, radius, space } from '../tokens';
import { HeaderTextButton } from './HeaderTextButton';
import { KeyboardAvoider, useSheetBottomPadding } from './KeyboardAvoider';
import { Stack } from './Stack';
import { Text } from './Text';

// =============================================================================
// FormSheet — the ON-SET 2 form sheet (one implementation for every screen).
// -----------------------------------------------------------------------------
// DESIGN.md modal grammar: a grabber, Cancel leading and the verb trailing in
// the sheet's own bar, swipe/scrim to dismiss. "Make an offer" and other
// commitments keep one big footer button instead of a bar verb — pass
// `footer` and omit `verb`.
//
// The sheet sits on the grouped canvas (`theme.bg`) so inset list groups and
// fields read as surfaces on it, like an iOS form sheet. Every dismiss path
// (scrim, hardware back, Cancel) is blocked while `busy`, so a sheet cannot
// vanish mid-request.
// =============================================================================

const SHEET_MAX_HEIGHT = '92%';

export interface FormSheetVerb {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** Shows a spinner in place of the verb. */
  busy?: boolean;
  tone?: 'primary' | 'danger';
}

export interface FormSheetProps {
  visible: boolean;
  title: string;
  /** Cancel, scrim tap and hardware back. */
  onCancel: () => void;
  /** Leading bar label. Defaults to "Cancel". */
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
  children,
}: FormSheetProps) {
  const { t } = useTranslation();
  const locked = busy || lockedAlias;
  const cancelText = cancelLabel ?? t('common.cancel');
  const theme = useTheme();
  const bottomPadding = useSheetBottomPadding();
  const insets = useSafeAreaInsets();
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
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={leading}
    >
      <View style={{ flex: 1 }}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.scrimSheet }]}
          onPress={cancel}
          accessibilityRole="button"
          accessibilityLabel={scrimLabel ?? cancelText}
        />
        {/* A full-height sheet shrinks when the keyboard opens; the top inset
            keeps its bar out from under the status bar while it does. */}
        <KeyboardAvoider
          style={[{ justifyContent: 'flex-end' }, fill ? { paddingTop: insets.top + space[2] } : null]}
        >
          <View
            style={{
              backgroundColor: theme.bg,
              borderTopLeftRadius: radius.xl,
              borderTopRightRadius: radius.xl,
              ...(fill ? { height: SHEET_MAX_HEIGHT, flexShrink: 1 } : { maxHeight: SHEET_MAX_HEIGHT }),
              paddingBottom: footer ? 0 : bottomPadding,
            }}
          >
            <View style={{ alignItems: 'center', paddingTop: space[2] }}>
              <View style={{ width: 36, height: 5, borderRadius: radius.pill, backgroundColor: theme.border }} />
            </View>

            {/* Header: Cancel leading, title centred, verb trailing. */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                minHeight: MIN_TOUCH_TARGET + space[1],
                paddingHorizontal: space[4],
                gap: space[2],
              }}
            >
              <View style={{ flex: 1, alignItems: 'flex-start' }}>
                <HeaderTextButton
                  label={leadingAction?.label ?? cancelText}
                  onPress={leading}
                  disabled={locked}
                />
              </View>
              <Text
                variant="headline"
                align="center"
                numberOfLines={1}
                accessibilityRole="header"
                style={{ flexShrink: 1, maxWidth: '60%' }}
              >
                {title}
              </Text>
              <View style={{ flex: 1, alignItems: 'flex-end' }}>
                {verb ? (
                  verb.busy ? (
                    <View style={{ minHeight: MIN_TOUCH_TARGET, minWidth: MIN_TOUCH_TARGET, justifyContent: 'center', alignItems: 'center' }}>
                      <ActivityIndicator color={theme.text.secondary} />
                    </View>
                  ) : (
                    <HeaderTextButton
                      label={verb.label}
                      onPress={verb.onPress}
                      disabled={locked || verb.disabled}
                      tone={verb.tone}
                      emphasized
                    />
                  )
                ) : null}
              </View>
            </View>

            {header ? (
              <View style={{ paddingHorizontal: space[4], paddingTop: space[1], paddingBottom: space[2] }}>
                {header}
              </View>
            ) : null}

            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{
                paddingHorizontal: space[4],
                paddingTop: space[2],
                paddingBottom: space[6],
              }}
            >
              <Stack gap={gap}>{children}</Stack>
            </ScrollView>

            {footer ? (
              <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: bottomPadding }}>
                {footer}
              </View>
            ) : null}
          </View>
        </KeyboardAvoider>
      </View>
    </Modal>
  );
}

/** A plain footnote section label above a field group (sentence case, never caps). */
export function SheetSectionLabel({ label }: { label: string }) {
  return (
    <Text variant="footnote" tone="secondary" accessibilityRole="header" style={{ paddingHorizontal: space[4] }}>
      {label}
    </Text>
  );
}
