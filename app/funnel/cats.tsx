import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import FunnelHeader from '@/src/components/FunnelHeader';
import { Button, Stack, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { safeBack } from '@/src/lib/safe-back';
import { TALENT_CATEGORIES_MAX } from '@/src/shared/constants/talent';
import { CATEGORY_META, categoryLabel } from '@/src/shared/taxonomy/categories';
import type { TalentCategory } from '@/src/shared/enums';
import { getFunnel, patchFunnel } from '@/src/store/funnel';

// =============================================================================
// Funnel step 2/4 — "What do you do?" category picker.
// -----------------------------------------------------------------------------
// Six selectable cards in CATEGORY_META's prototype order (c1..c6 — NOT enum
// order). Selection is min-1 gated; the running count reads "N of 6". State
// persists to the AsyncStorage funnel store on Continue so it survives the
// RTL bundle reload and reappears on remount.
// =============================================================================

const CHECKBOX_SIZE = 24;
const SELECTED_BORDER_WIDTH = 1.5;
const ICON_TILE_SIZE = 44;

export default function FunnelCatsScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();

  const [selected, setSelected] = useState<TalentCategory[]>([]);
  const [saving, setSaving] = useState(false);

  // Rehydrate from the funnel store — survives the RTL language-flip reload.
  useEffect(() => {
    let cancelled = false;
    void getFunnel().then((funnel) => {
      if (!cancelled && funnel.categories.length > 0) setSelected(funnel.categories);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const toggle = (value: TalentCategory) => {
    setSelected((prev) => {
      const next = prev.includes(value)
        ? prev.filter((v) => v !== value)
        : [...prev, value];
      // Persist every tap (not just Continue): the language pill reloads
      // the whole JS bundle, and unsaved taps would be lost (review
      // finding). Fire-and-forget — storage failure only costs resilience.
      void patchFunnel({ categories: next });
      return next;
    });
  };

  const canContinue = selected.length > 0;

  const onContinue = async () => {
    if (!canContinue || saving) return;
    setSaving(true);
    try {
      await patchFunnel({ categories: selected });
      router.push('/funnel/skills');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        <FunnelHeader step={2} onBack={() => safeBack(router, '/welcome')} />

        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: space[5],
            paddingTop: space[4],
            paddingBottom: space[6],
          }}
        >
          <Stack gap={2}>
            <Text variant="display" tone="primary">
              {t('funnel.cats.title')}
            </Text>
            <Text variant="body" tone="secondary">
              {t('funnel.cats.sub')}
            </Text>
          </Stack>

          <View style={{ height: space[5] }} />

          <Stack gap={3}>
            {CATEGORY_META.map((meta) => (
              <CategoryCard
                key={meta.value}
                iconPath={meta.iconPath}
                label={categoryLabel(meta.value, lang)}
                blurb={meta.blurb[lang]}
                selected={selected.includes(meta.value)}
                onPress={() => toggle(meta.value)}
              />
            ))}
          </Stack>
        </ScrollView>

        <View
          style={{
            paddingHorizontal: space[5],
            paddingBottom: space[6],
            paddingTop: space[3],
            gap: space[3],
          }}
        >
          <Text
            variant="caption"
            align="center"
            // A hint, not a warning: amber before the user has done anything
            // read as an error on arrival (QA 2026-11-02).
            style={{ color: theme.text.tertiary }}
          >
            {canContinue
              ? t('funnel.cats.count', { n: selected.length, max: TALENT_CATEGORIES_MAX })
              : t('funnel.cats.hintPick')}
          </Text>
          <Button
            label={t('common.continue')}
            variant="primary"
            size="lg"
            fullWidth
            disabled={!canContinue}
            loading={saving}
            onPress={() => void onContinue()}
          />
        </View>
      </SafeAreaView>
    </View>
  );
}

// =============================================================================
// One selectable category card: icon tile + label/blurb + checkbox square.
// =============================================================================
function CategoryCard({
  iconPath,
  label,
  blurb,
  selected,
  onPress,
}: {
  iconPath: string;
  label: string;
  blurb: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        paddingVertical: space[3],
        paddingHorizontal: space[4],
        borderRadius: radius.lg,
        borderWidth: SELECTED_BORDER_WIDTH,
        borderColor: selected ? theme.accent : theme.border,
        backgroundColor: theme.surface,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      {/* 24x24 stroke icon from the prototype, on a soft neutral tile. */}
      <View
        style={{
          width: ICON_TILE_SIZE,
          height: ICON_TILE_SIZE,
          borderRadius: radius.sm,
          backgroundColor: selected ? theme.accentSoft : theme.chip,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
          <Path
            d={iconPath}
            stroke={selected ? theme.accent : theme.text.secondary}
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </Svg>
      </View>

      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="h3" tone="primary">
          {label}
        </Text>
        <Text variant="bodySm" tone="secondary">
          {blurb}
        </Text>
      </View>

      {/* 24px checkbox square with a ✓ when selected. */}
      <View
        style={{
          width: CHECKBOX_SIZE,
          height: CHECKBOX_SIZE,
          borderRadius: radius.xs,
          borderWidth: selected ? 0 : SELECTED_BORDER_WIDTH,
          borderColor: theme.border,
          backgroundColor: selected ? theme.accent : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {selected ? (
          <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
            <Path
              d="M4 12.5 L9.5 18 L20 6.5"
              stroke={theme.accentContrast}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        ) : null}
      </View>
    </Pressable>
  );
}
