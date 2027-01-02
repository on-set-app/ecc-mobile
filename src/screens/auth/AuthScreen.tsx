import type { ReactNode, RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type ScrollViewInstance } from 'react-native';

import { KeyboardAvoider, KeyboardScrollView, RoundButton, ScreenShell, Stack, Text } from '@/src/design/components';
import { BackGlyph } from '@/src/design/icons/glyphs';
import { MIN_TOUCH_TARGET, space } from '@/src/design/tokens';

// =============================================================================
// The frame every sign-in and sign-up screen shares (2026-12-22): the ON-SET
// canvas with its enter animation (ScreenShell), then one scroll view that
// keeps taps while the keyboard is up: a top row with the round Back button
// at the start (a pushed signed-out screen) and, at the end, the screen's own
// controls (Sign out on a signed-in step), which scrolls with the page; a
// large bold title, one short grey line, generous room, and the form.
//   * `bottom` (Sign in, Create account: "or continue with", Apple and Google,
//     the way to the other screen) sits near the bottom of the page: a spacer
//     pushes it down while the form is short, and it scrolls with the form when
//     large text or the keyboard leaves no room, so nothing is clipped.
//   * `footer` (a signed-in step's primary action) is pinned under the scroll
//     view, above the keyboard.
// =============================================================================

interface Props {
  title: string;
  /** The one short grey line under the title. */
  lead?: string;
  /** Back (a pushed signed-out screen). Omit on a signed-in step. */
  onBack?: () => void;
  /** Trailing header controls (Sign out on a signed-in step). */
  actions?: ReactNode;
  /** The scroll view a form lives in, for useFormErrors. */
  scrollRef?: RefObject<ScrollViewInstance | null>;
  /** Near the bottom of the page, after the form (scrolls with it). */
  bottom?: ReactNode;
  /** Pinned under the scroll view: a step's primary action. */
  footer?: ReactNode;
  children: ReactNode;
}

export function AuthScreen({ title, lead, onBack, actions, scrollRef, bottom, footer, children }: Props) {
  const { t } = useTranslation();
  const hasTopRow = Boolean(onBack || actions);
  return (
    <ScreenShell>
      <KeyboardAvoider>
        <KeyboardScrollView
          ref={scrollRef}
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: space[4],
            // The top row scrolls with the page (the sign-in steps have no
            // native bar), so nothing passes under it.
            paddingTop: hasTopRow ? space[2] : space[5],
            paddingBottom: space[6],
          }}
        >
          {hasTopRow ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                minHeight: MIN_TOUCH_TARGET,
                marginBottom: space[5],
              }}
            >
              {onBack ? (
                <RoundButton accessibilityLabel={t('common.back')} onPress={onBack} mirrored>
                  {({ color }) => <BackGlyph color={color} />}
                </RoundButton>
              ) : (
                <View />
              )}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>{actions}</View>
            </View>
          ) : null}
          <Stack gap={2} style={{ marginBottom: space[8] }}>
            <Text variant="largeTitle" accessibilityRole="header">
              {title}
            </Text>
            {lead ? (
              <Text variant="callout" tone="secondary">
                {lead}
              </Text>
            ) : null}
          </Stack>
          <Stack gap={4}>{children}</Stack>
          {bottom ? (
            <>
              <View style={{ flexGrow: 1, minHeight: space[8] }} />
              {bottom}
            </>
          ) : null}
        </KeyboardScrollView>
        {footer ? (
          <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[4], gap: space[2] }}>
            {footer}
          </View>
        ) : null}
      </KeyboardAvoider>
    </ScreenShell>
  );
}
