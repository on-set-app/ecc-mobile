import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { DrillInIcon, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { applyRtlAndMaybeReload, type AppLocale } from '@/src/i18n';

// =============================================================================
// FunnelHeader — shared pre-auth funnel chrome (ON-SET Phase 3).
// -----------------------------------------------------------------------------
// One row used by every funnel screen (welcome, cats, skills, signup, login):
//   start  — back chevron (RTL-aware via DrillInIcon), only when onBack given
//   center — optional 4-segment step indicator + LTR "n / 4" counter
//   end    — persistent language pill (locale.toggle names the OTHER language
//            in its own script: "العربية" while in EN, "English" while in AR)
//
// The language toggle flips layout direction, which reloads the JS bundle
// (src/i18n/index.ts). That is SAFE on funnel screens because all funnel
// selections live in AsyncStorage (src/store/funnel) — do NOT mount this
// header on screens whose critical state lives in route params (e.g. the
// OTP verify screen would lose phone/mode on reload).
// =============================================================================

const TOTAL_STEPS = 4;
const SEGMENT_WIDTH = 18;
const SEGMENT_HEIGHT = 4;

export interface FunnelHeaderProps {
  /** 1-based position in the 4-step funnel. Omit to hide the indicator. */
  step?: number;
  /** Back handler. Omit to hide the back chevron (e.g. on /welcome). */
  onBack?: () => void;
}

export default function FunnelHeader({ step, onBack }: FunnelHeaderProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');

  const toggleLocale = async () => {
    const next: AppLocale = i18n.language === 'en' ? 'ar' : 'en';
    await i18n.changeLanguage(next);
    // Reloads the bundle when the direction actually flips — see src/i18n.
    await applyRtlAndMaybeReload(next);
  };

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: space[5],
        paddingTop: space[2],
        minHeight: 44,
      }}
    >
      {onBack ? (
        <Pressable
          onPress={onBack}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
        >
          <DrillInIcon direction="back" tone="secondary" />
        </Pressable>
      ) : null}

      <View
        style={{
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: space[3],
        }}
      >
        {step ? (
          <>
            <View style={{ flexDirection: 'row', gap: space[1] }}>
              {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
                <View
                  key={i}
                  style={{
                    width: SEGMENT_WIDTH,
                    height: SEGMENT_HEIGHT,
                    borderRadius: radius.pill,
                    backgroundColor: i < step ? theme.accent : theme.border,
                  }}
                />
              ))}
            </View>
            {/* Counter is numerals-only — force LTR so "2 / 4" never mirrors. */}
            <Text
              variant="caption"
              tone="tertiary"
              weight="600"
              style={{ writingDirection: 'ltr' }}
            >
              {`${step} / ${TOTAL_STEPS}`}
            </Text>
          </>
        ) : null}
      </View>

      <Pressable
        onPress={toggleLocale}
        hitSlop={8}
        accessibilityRole="button"
        style={{
          paddingHorizontal: space[3],
          paddingVertical: 6,
          borderRadius: radius.pill,
          backgroundColor: theme.chip,
        }}
      >
        <Text variant="label" tone="secondary" weight="600" compact>
          {t('locale.toggle')}
        </Text>
      </Pressable>
    </View>
  );
}
