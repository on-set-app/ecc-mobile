import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { IconSymbol } from '@/components/ui/icon-symbol';
import FunnelHeader, { useSignupSteps } from '@/src/components/FunnelHeader';
import { AnimatedIcon, Button, FieldError, Stack, Text, useSelectIconTrigger } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { SIGNED_OUT_ENTRY_ROUTE, TALENT_FUNNEL_ROUTES } from '@/src/lib/auth-routes';
import { signOutToWelcome } from '@/src/lib/sign-out';
import { categoryPickCap, offeredCategories } from '@/src/lib/talent-types';
import { categoryLabel, categoryMeta, type CategoryMeta } from '@/src/shared/taxonomy/categories';
import type { TalentCategory } from '@/src/shared/enums';
import type { SkillGroupIcon } from '@/src/shared/taxonomy/skill-taxonomy';
import { getFunnel, patchFunnel } from '@/src/store/funnel';
import { useSession } from '@/src/store/session';
import { useTalentTypesServer } from '@/src/store/talent-types';

// =============================================================================
// What do you do? (A-03) — step 2 of the talent sign-up bar.
// -----------------------------------------------------------------------------
// Round 4 set 2: this step now comes AFTER the account exists (email → code →
// account type → name → here → skills → profile wizard). The root gate sends
// a new talent here through /talent-onboarding, which will not open without
// a category. Nothing is behind this screen for a signed-in user, so its
// leading action is Sign out (as on /role), not Back. A signed-out visitor
// (an old link) has no account to attach the picks to: the signed-out entry.
//
// ON-SET 2 (pilot A-03): labelled step bar, title1 + one-line sub, the
// categories as a two-column grid of checkbox tiles in CATEGORY_META's
// order. Round 4 set 3 (B1): the nine types, never the transitional MODEL —
// unless a draft from an older build restored it, so it can be removed. No
// talent profile exists yet at this step, so the app can't tell an old
// server (§1.4): it offers the nine and relies on the backend deploying
// set 3 first. Selection is ink: a 2 pt ink
// outline and an ink check badge. Footer: the running count leading, one
// Continue trailing, disabled until one is picked. Every tap persists to the
// AsyncStorage funnel store so it survives leaving the funnel or the app.
// =============================================================================

const TILE_MIN_HEIGHT = 112;
const TILE_ICON_SIZE = 26;
const SELECTED_BORDER_WIDTH = 2;
const CHECK_BADGE_SIZE = 22;
const COLUMNS = 2;

export default function FunnelCatsScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const steps = useSignupSteps('cats');
  const signedOut = useSession().status === 'signed-out';

  const server = useTalentTypesServer();
  const [selected, setSelected] = useState<TalentCategory[]>([]);
  // Picks restored from the draft, so a value no longer offered stays listed.
  const [restored, setRestored] = useState<TalentCategory[]>([]);
  const [saving, setSaving] = useState(false);
  // Continue was pressed with nothing picked (round 4, F).
  const [missingShown, setMissingShown] = useState(false);

  // Rehydrate from the funnel store (picks survive leaving and coming back).
  useEffect(() => {
    let cancelled = false;
    void getFunnel().then((funnel) => {
      if (!cancelled && funnel.categories.length > 0) {
        setSelected(funnel.categories);
        setRestored(funnel.categories);
      }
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
      // Persist every tap (not just Continue): the language button reloads
      // the whole JS bundle, and unsaved taps would be lost (review
      // finding). Fire-and-forget — storage failure only costs resilience.
      void patchFunnel({ categories: next });
      return next;
    });
  };

  if (signedOut) return <Redirect href={SIGNED_OUT_ENTRY_ROUTE as never} />;

  const canContinue = selected.length > 0;

  const onContinue = async () => {
    if (saving) return;
    // Round 4 (F): Continue stays enabled (a multi-choice step); pressed
    // with nothing picked, the hint beside it becomes the error.
    if (!canContinue) {
      setMissingShown(true);
      AccessibilityInfo.announceForAccessibility(t('funnel.cats.hintPick'));
      return;
    }
    setSaving(true);
    try {
      await patchFunnel({ categories: selected });
      router.push(TALENT_FUNNEL_ROUTES.Skills);
    } finally {
      setSaving(false);
    }
  };

  const offered = offeredCategories(server, restored);
  const tiles = offered
    .map((value) => categoryMeta(value))
    .filter((meta): meta is CategoryMeta => meta !== undefined);
  // Rows of two, so both tiles in a row share the taller one's height. With
  // an odd count the last row holds one tile, which spans the row.
  const rows: CategoryMeta[][] = [];
  for (let i = 0; i < tiles.length; i += COLUMNS) {
    rows.push(tiles.slice(i, i + COLUMNS));
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        <FunnelHeader onSignOut={() => void signOutToWelcome(router)} steps={steps} />

        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: space[4],
            paddingTop: space[5],
            paddingBottom: space[6],
            gap: space[5],
          }}
        >
          <WithPageIllustration kind="spotlight">
            <Stack gap={1}>
              <Text variant="title1" accessibilityRole="header">
                {t('funnel.cats.title')}
              </Text>
              <Text variant="callout" tone="secondary">
                {t('funnel.cats.sub')}
              </Text>
            </Stack>
          </WithPageIllustration>

          <View style={{ gap: space[3] }}>
            {rows.map((row) => (
              <View key={row[0].value} style={{ flexDirection: 'row', gap: space[3] }}>
                {row.map((meta) => (
                  <CategoryTile
                    key={meta.value}
                    iconPath={meta.iconPath}
                    symbol={meta.symbol}
                    label={categoryLabel(meta.value, lang)}
                    blurb={meta.blurb[lang]}
                    selected={selected.includes(meta.value)}
                    onPress={() => toggle(meta.value)}
                  />
                ))}
              </View>
            ))}
          </View>
        </ScrollView>

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: space[3],
            paddingHorizontal: space[4],
            paddingTop: space[3],
            paddingBottom: space[4],
          }}
        >
          {!canContinue && missingShown ? (
            <View style={{ flex: 1 }}>
              <FieldError message={t('funnel.cats.hintPick')} />
            </View>
          ) : (
            <Text
              variant="footnote"
              tone="secondary"
              style={{ flex: 1 }}
              accessibilityLiveRegion="polite"
            >
              {canContinue
                ? t('funnel.cats.count', {
                    n: selected.length,
                    max: categoryPickCap(tiles.map((meta) => meta.value)),
                  })
                : t('funnel.cats.hintPick')}
            </Text>
          )}
          <Button
            label={t('common.continue')}
            variant="primary"
            size="lg"
            loading={saving}
            onPress={() => void onContinue()}
          />
        </View>
      </SafeAreaView>
    </View>
  );
}

// =============================================================================
// One checkbox tile: stroke icon, label, one-line blurb, ink check badge.
// The icon springs once when a press selects the tile (not for picks restored
// from the funnel store, not on deselect; docs/design/motion-guideline.md).
// =============================================================================
function CategoryTile({
  iconPath,
  symbol,
  label,
  blurb,
  selected,
  onPress,
}: {
  iconPath?: string;
  symbol?: SkillGroupIcon;
  label: string;
  blurb: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const selectMotion = useSelectIconTrigger(selected);

  return (
    <Pressable
      onPress={() => {
        selectMotion.arm();
        onPress();
      }}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      accessibilityLabel={label}
      accessibilityHint={blurb}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: TILE_MIN_HEIGHT,
        gap: space[2],
        padding: space[3],
        borderRadius: radius.lg,
        borderWidth: SELECTED_BORDER_WIDTH,
        borderColor: selected ? theme.text.primary : 'transparent',
        backgroundColor: pressed ? theme.pressedFill : theme.surface,
      })}
    >
      <AnimatedIcon trigger={selectMotion.trigger} style={{ alignSelf: 'flex-start' }}>
        {symbol ? (
          <IconSymbol name={symbol} size={TILE_ICON_SIZE} color={theme.text.primary} />
        ) : (
          <Svg width={TILE_ICON_SIZE} height={TILE_ICON_SIZE} viewBox="0 0 24 24" fill="none">
            <Path
              d={iconPath}
              stroke={theme.text.primary}
              strokeWidth={1.7}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </Svg>
        )}
      </AnimatedIcon>
      <View style={{ gap: 2 }}>
        <Text variant="label">{label}</Text>
        <Text variant="footnote" tone="secondary">
          {blurb}
        </Text>
      </View>

      {selected ? (
        <View
          style={{
            position: 'absolute',
            top: space[2],
            end: space[2],
            width: CHECK_BADGE_SIZE,
            height: CHECK_BADGE_SIZE,
            borderRadius: CHECK_BADGE_SIZE / 2,
            backgroundColor: theme.text.primary,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
            <Path
              d="M4 12.5 L9.5 18 L20 6.5"
              stroke={theme.bg}
              strokeWidth={3.2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </View>
      ) : null}
    </Pressable>
  );
}
