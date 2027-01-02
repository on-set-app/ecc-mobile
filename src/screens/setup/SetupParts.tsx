import type { ReactNode, RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type HostInstance, type ScrollViewInstance } from 'react-native';

import {
  FieldError,
  KeyboardAvoider,
  KeyboardScrollView,
  RoundButton,
  ScreenShell,
  Text,
} from '@/src/design/components';
import { BackGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';

// =============================================================================
// The parts every setup screen shares (the design's chooseRole, talentSetup,
// talentTypes, talentMedia, producerSetup and setupDone):
//
//   SetupScreen   the canvas (ScreenShell: the enter animation, still with
//                 Reduce Motion), the header drawn as the design draws it —
//                 the round Back and the large title on one line, trailing
//                 actions after it — and the form in a scroll view that keeps
//                 taps while the keyboard is up. The primary button sits in
//                 the flow right after the fields, as drawn, not pinned.
//   SetupNotice   the design's amber notice: a short line on the warm tint.
//   SetupFieldSet the design's bordered group of fields with its legend
//                 (Playing age: From / To), with its one error under it.
//
// Form errors follow the app's one pattern, as on sign-in: useFormErrors,
// one FieldError (in `danger`) under each field, never stacked, and the one
// FormMessage only for what no field owns. The design draws setup fields as
// outlined boxes, so they stay Inputs rather than FormCard rows.
// =============================================================================

interface SetupScreenProps {
  title: string;
  /** The round Back button, leading. Omit where nothing is behind the step. */
  onBack?: () => void;
  /** Trailing header controls (Sign out where the account is all there is behind). */
  actions?: ReactNode;
  /** The scroll view a form lives in, for useFormErrors. */
  scrollRef?: RefObject<ScrollViewInstance | null>;
  children: ReactNode;
}

export function SetupScreen({ title, onBack, actions, scrollRef, children }: SetupScreenProps) {
  const { t } = useTranslation();
  return (
    <ScreenShell>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[2] + 2,
          minHeight: MIN_TOUCH_TARGET,
          paddingHorizontal: space[4],
          paddingTop: space[2],
        }}
      >
        {onBack ? (
          <RoundButton accessibilityLabel={t('common.back')} onPress={onBack} mirrored>
            {({ color }) => <BackGlyph color={color} />}
          </RoundButton>
        ) : null}
        {/* Wraps at large text sizes instead of shrinking. */}
        <Text variant="title1" accessibilityRole="header" style={{ flex: 1 }}>
          {title}
        </Text>
        {actions ? <View style={{ flexDirection: 'row', gap: space[1] }}>{actions}</View> : null}
      </View>
      <KeyboardAvoider>
        <KeyboardScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: space[4],
            paddingTop: space[5],
            paddingBottom: space[8],
            gap: space[4],
          }}
        >
          {children}
        </KeyboardScrollView>
      </KeyboardAvoider>
    </ScreenShell>
  );
}

/** The design's amber notice: one or two lines on the warm tint. */
export function SetupNotice({ children }: { children: string }) {
  const theme = useTheme();
  return (
    <View style={{ padding: space[3], borderRadius: radius.md, backgroundColor: theme.accentSoft }}>
      <Text variant="footnote" style={{ color: theme.accentText }}>
        {children}
      </Text>
    </View>
  );
}

/** A section title inside a setup form ("Photo slots", "Introduction video"). */
export function SetupSectionTitle({ children }: { children: string }) {
  return (
    <Text variant="title2" accessibilityRole="header" style={{ paddingTop: space[2] }}>
      {children}
    </Text>
  );
}

/**
 * Fields that belong together, in the design's outlined box with the legend
 * on its edge. The group's one error sits under the box.
 */
export function SetupFieldSet({
  legend,
  error,
  fieldRef,
  errorRef,
  children,
}: {
  legend: string;
  error?: string;
  fieldRef?: (node: HostInstance | null) => void;
  errorRef?: (node: HostInstance | null) => void;
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View ref={fieldRef} collapsable={false} style={{ gap: 6 }}>
      <View
        accessibilityRole="none"
        style={{
          borderWidth: StyleSheet.hairlineWidth * 2,
          borderColor: error ? theme.danger : theme.border,
          borderRadius: radius.md,
          padding: space[3],
          paddingTop: space[4],
          marginTop: space[2],
        }}
      >
        <View
          style={{
            position: 'absolute',
            top: -space[2] - 2,
            start: space[3],
            paddingHorizontal: space[1],
            backgroundColor: theme.bg,
          }}
        >
          <Text variant="subhead" accessibilityRole="header">
            {legend}
          </Text>
        </View>
        {children}
      </View>
      {error ? <FieldError ref={errorRef} message={error} /> : null}
    </View>
  );
}
