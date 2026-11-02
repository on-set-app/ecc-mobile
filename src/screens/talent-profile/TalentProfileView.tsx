import type { ReactNode } from 'react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, View, useWindowDimensions } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { color, MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import { CreditsPanel } from '@/src/screens/CreditsPanel';
import type { CreditView } from '@/src/shared/dto/credits';
import type { TalentPublicView } from '@/src/shared/dto/talent';

import { CompCardStats } from './CompCardStats';
import { CompletenessCard } from './CompletenessCard';
import {
  HERO_TITLE_FADE_END_RATIO,
  HERO_TITLE_FADE_START_RATIO,
} from './constants';
import { ExternalCreditsSection } from './ExternalCreditsSection';
import { FreshnessBanner } from './FreshnessBanner';
import { MediaGallery } from './MediaGallery';
import { MediaViewerModal } from './MediaViewerModal';
import { ProfileHero, heroHeightFor } from './ProfileHero';
import { ProfileSections } from './ProfileSections';
import { ShowreelRow } from './ShowreelRow';
import { SocialLinksRow } from './SocialLinksRow';
import { SpecGrid } from './SpecGrid';

// =============================================================================
// TalentProfileView — the ONE cinematic profile layout, shared by:
//   - the producer-facing screen (mode "viewer": back pill, report
//     action, credits panel), and
//   - the talent's own tab (mode "owner": completeness/edit slot, no back).
// Scroll order: full-bleed hero → comp-card stats → owner slot → gallery
// → about/craft/voice → credits → social icon row. The hero identity
// crossfades into a compact flat title bar on scroll.
// =============================================================================

export interface TalentProfileViewProps {
  readonly profile: TalentPublicView;
  readonly mode: 'owner' | 'viewer';
  /** Viewer mode: verified work history rendered below the sections. */
  readonly credits?: { items: CreditView[]; total: number };
  /** Rendered at the hero's top inline-end (report ⋯ / sign-out). */
  readonly topEndAction?: ReactNode;
  /** Owner mode: completeness hint + verification + edit CTA block. */
  readonly ownerSlot?: ReactNode;
  /** Rendered last, below the social row (e.g. the quiet sign-out link). */
  readonly footerSlot?: ReactNode;
  /**
   * Owner mode: tap target of the completeness card (→ the
   * complete-profile hub). The card renders only when this is set, the
   * mode is 'owner', and completeness < 100.
   */
  readonly onCompleteProfile?: () => void;
  readonly onBack?: () => void;
  readonly refreshing: boolean;
  readonly onRefresh: () => void;
}

export function TalentProfileView({
  profile,
  mode,
  credits,
  topEndAction,
  ownerSlot,
  footerSlot,
  onCompleteProfile,
  onBack,
  refreshing,
  onRefresh,
}: TalentProfileViewProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const heroHeight = heroHeightFor(width, height);

  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  // Phase 4: designated showreel (at most one active VIDEO per talent).
  // The row opens the shared viewer at this gallery index.
  const showreelIndex = profile.media.findIndex(
    (m) => m.kind === 'VIDEO' && m.isShowreel,
  );

  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      'worklet';
      scrollY.value = event.contentOffset.y;
    },
  });

  // Compact title bar fades in over the same band the hero identity fades
  // out (see ProfileHero) — a clean crossfade with no dead zone.
  const compactBarStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      scrollY.value,
      [heroHeight * HERO_TITLE_FADE_START_RATIO, heroHeight * HERO_TITLE_FADE_END_RATIO],
      [0, 1],
      'clamp',
    ),
  }));

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.accent}
            progressViewOffset={insets.top + space[4]}
          />
        }
        contentContainerStyle={{ paddingBottom: insets.bottom + space[16] }}
        showsVerticalScrollIndicator={false}
      >
        <ProfileHero
          profile={profile}
          scrollY={scrollY}
          creditsTotal={credits?.total ?? null}
          mode={mode}
        />

        <CompCardStats profile={profile} />

        <SpecGrid profile={profile} />

        <View style={{ gap: space[6], paddingTop: space[5] }}>
          {mode === 'owner' && onCompleteProfile && profile.completeness < 100 ? (
            <View style={{ paddingHorizontal: space[5] }}>
              <CompletenessCard profile={profile} onPress={onCompleteProfile} />
            </View>
          ) : null}

          {ownerSlot ? (
            <View style={{ paddingHorizontal: space[5], gap: space[3] }}>{ownerSlot}</View>
          ) : null}

          <MediaGallery media={profile.media} onOpen={setViewerIndex} />

          {/* Renders null when no typed-slot photo exists — no wrapper View,
              so the stack gap never doubles around an empty slot. */}
          {mode === 'owner' ? <FreshnessBanner media={profile.media} /> : null}

          {showreelIndex >= 0 ? (
            <View style={{ paddingHorizontal: space[5] }}>
              <ShowreelRow
                asset={profile.media[showreelIndex]}
                onOpen={() => setViewerIndex(showreelIndex)}
              />
            </View>
          ) : null}

          <ProfileSections profile={profile} />

          {mode === 'viewer' && credits ? (
            <View style={{ paddingHorizontal: space[5] }}>
              <CreditsPanel
                talentId={profile.id}
                credits={credits.items}
                total={credits.total}
              />
            </View>
          ) : null}

          <ExternalCreditsSection credits={profile.externalCredits} />

          <SocialLinksRow links={profile.socialLinks} />

          {footerSlot ? (
            <View style={{ paddingHorizontal: space[5] }}>{footerSlot}</View>
          ) : null}
        </View>
      </Animated.ScrollView>

      {/* Compact flat title bar — fades in as the hero identity fades
          out. Non-interactive; the fixed controls row below stays on top. */}
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            paddingTop: insets.top,
            backgroundColor: theme.surface,
            borderBottomWidth: 1,
            borderBottomColor: theme.border,
          },
          compactBarStyle,
        ]}
      >
        <View
          style={{
            height: 48,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: space[16],
          }}
        >
          <Text variant="label" tone="primary" weight="700" numberOfLines={1} compact>
            {profile.displayName}
          </Text>
        </View>
      </Animated.View>

      {/* Fixed top controls — independent of scroll so back/report stay
          reachable after the hero scrolls away. */}
      <View
        style={{
          position: 'absolute',
          top: insets.top + space[2],
          start: space[4],
          end: space[4],
          height: 36,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
        pointerEvents="box-none"
      >
        {onBack ? <FloatingBackButton onPress={onBack} /> : <View style={{ width: 36 }} />}
        {topEndAction ?? <View style={{ width: 36 }} />}
      </View>

      <MediaViewerModal
        media={profile.media}
        initialIndex={viewerIndex ?? 0}
        visible={viewerIndex !== null}
        onClose={() => setViewerIndex(null)}
      />
    </View>
  );
}

/** Scrim-backed "Back" pill, legible over any hero photo. */
function FloatingBackButton({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('common.back')}
      style={{
        minHeight: MIN_TOUCH_TARGET,
        paddingHorizontal: space[3],
        borderRadius: radius.pill,
        backgroundColor: color.scrim.overlay,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text variant="label" weight="600" style={{ color: color.onMedia.primary }}>
        {t('common.back')}
      </Text>
    </Pressable>
  );
}
