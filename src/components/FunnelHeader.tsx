import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { BackLink, HeaderTextButton, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, size, space } from '@/src/design/tokens';
import { setAppLocale, type AppLocale } from '@/src/i18n';

// =============================================================================
// FunnelHeader — the chrome of the pre-auth funnel and the onboarding wizards
// (ON-SET 2). These flows keep their own bar instead of the native header
// (DESIGN.md exception for welcome / role choice / wizards):
//
//   leading  — Back (BackLink) on every step after the first. A wizard whose
//              first step leaves the flow shows Cancel there instead (modal
//              grammar: Cancel on step 1, Back after; never Back and X).
//   trailing — a plain text action ("Skip") or, on /welcome only, the
//              language button.
//   below    — the labelled step bar (`FunnelSteps`), when the screen is a
//              step of a flow.
//
// The language toggle flips layout direction, which reloads the JS bundle
// (src/i18n/index.ts). That is SAFE on funnel screens because all funnel
// selections live in AsyncStorage (src/store/funnel) — do NOT show it on
// screens whose critical state lives in route params (e.g. the code screen
// would lose email/mode on reload).
// =============================================================================

export interface FunnelHeaderProps {
  /** Back handler. Omit to hide Back (e.g. on /welcome). */
  onBack?: () => void;
  /** Cancel handler — replaces Back on the first step of a wizard. */
  onCancel?: () => void;
  /** Trailing bar text action ("Skip"). */
  trailing?: { label: string; onPress: () => void; disabled?: boolean };
  /** Show the language button (welcome only). */
  showLanguage?: boolean;
  /** Step bar under the row. */
  steps?: FunnelStepsProps;
}

export default function FunnelHeader({
  onBack,
  onCancel,
  trailing,
  showLanguage = false,
  steps,
}: FunnelHeaderProps) {
  const { t } = useTranslation();

  let leading: ReactNode = null;
  if (onCancel) leading = <HeaderTextButton label={t('common.cancel')} onPress={onCancel} />;
  else if (onBack) leading = <BackLink onPress={onBack} />;

  return (
    <View style={{ paddingHorizontal: space[4], gap: space[2] }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          minHeight: MIN_TOUCH_TARGET,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>{leading}</View>
        {trailing ? (
          <HeaderTextButton
            label={trailing.label}
            onPress={trailing.onPress}
            disabled={trailing.disabled}
            emphasized
          />
        ) : showLanguage ? (
          <LanguageButton />
        ) : null}
      </View>
      {steps ? <FunnelSteps {...steps} /> : null}
    </View>
  );
}

// -----------------------------------------------------------------------------
// LanguageButton — gray capsule (36 visual, 48 hit) naming the OTHER language
// in its own script ("العربية" while in EN, "English" while in AR). Plain
// text, no glyph.
// -----------------------------------------------------------------------------
export function LanguageButton() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');

  const toggleLocale = async () => {
    const next: AppLocale = i18n.language === 'en' ? 'ar' : 'en';
    await setAppLocale(next);
  };

  return (
    <Pressable
      onPress={() => void toggleLocale()}
      accessibilityRole="button"
      style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' }}
    >
      {({ pressed }) => (
        <View
          style={{
            minHeight: size.controlSm,
            justifyContent: 'center',
            paddingHorizontal: space[4],
            borderRadius: radius.pill,
            backgroundColor: pressed ? theme.pressedFill : theme.chip,
          }}
        >
          <Text variant="label" compact maxFontSizeMultiplier={1.6}>
            {t('locale.toggle')}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

// -----------------------------------------------------------------------------
// FunnelSteps — labelled step bar (ON-SET 2 `Steps`): one 4 pt bar per step,
// ink for done and current, chip for next; the current label is ink
// semibold, the others secondary. Replaces the old dots + "2 / 4" counter.
// -----------------------------------------------------------------------------
export interface FunnelStepsProps {
  /** Step labels in order. */
  items: readonly string[];
  /** 0-based index of the current step. */
  value: number;
  /** Screen-reader name of the bar ("Sign-up steps"). */
  label: string;
}

const STEP_BAR_HEIGHT = 4;

/** The talent sign-up funnel: What you do · Skills · Account · Profile. */
export function useSignupSteps(value: number): FunnelStepsProps {
  const { t } = useTranslation();
  return {
    label: t('funnel.steps.label'),
    value,
    items: [
      t('funnel.steps.cats'),
      t('funnel.steps.skills'),
      t('funnel.steps.account'),
      t('funnel.steps.profile'),
    ],
  };
}

export function FunnelSteps({ items, value, label }: FunnelStepsProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{
        min: 1,
        max: items.length,
        now: value + 1,
        text: `${items[value] ?? ''}, ${t('wizard.step', { current: value + 1, total: items.length })}`,
      }}
      style={{ flexDirection: 'row', gap: space[1] }}
    >
      {items.map((item, i) => {
        const reached = i <= value;
        const current = i === value;
        return (
          <View key={item} style={{ flex: 1, gap: 6 }}>
            <View
              style={{
                height: STEP_BAR_HEIGHT,
                borderRadius: STEP_BAR_HEIGHT / 2,
                backgroundColor: reached ? theme.text.primary : theme.chip,
              }}
            />
            <Text
              variant="caption"
              tone={current ? 'primary' : 'secondary'}
              weight={current ? '600' : '500'}
              numberOfLines={1}
              maxFontSizeMultiplier={1.6}
            >
              {item}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
