import type { ReactNode } from 'react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { CreditsPanel } from '@/src/screens/CreditsPanel';
import { ReelViewer } from '@/src/screens/media/ReelViewer';
import type { CreditView } from '@/src/shared/dto/credits';
import type { TalentPublicView } from '@/src/shared/dto/talent';

import { nextProfileStep, ProfileProgressRow } from './CompletenessCard';
import { ExternalCreditsSection } from './ExternalCreditsSection';
import { MediaGallery } from './MediaGallery';
import { MediaViewerModal } from './MediaViewerModal';
import { ProfileFacts } from './ProfileFacts';
import { ProfileHero } from './ProfileHero';
import { ProfileSections } from './ProfileSections';
import { ShowreelRow } from './ShowreelRow';
import { SocialLinksRow } from './SocialLinksRow';

// =============================================================================
// TalentProfileView — the ONE comp-card layout (P-01 / P-08), shared by:
//   - the talent's own Profile tab (mode "owner": a tab root, so the caller
//     passes the large-title row; ONE progress row with the next step), and
//   - the producer-facing pushed screen (mode "viewer": the route renders
//     the native header with share / "…"; credits panel).
// Scroll order: headshot + name + lead line → completeness → details list →
// photos → showreel → about → skills → languages → credits → links.
// Content leads; chrome stays native and quiet (DESIGN.md).
// =============================================================================

export interface TalentProfileViewProps {
  readonly profile: TalentPublicView;
  readonly mode: 'owner' | 'viewer';
  /** Viewer mode: verified work history rendered below the sections. */
  readonly credits?: { items: CreditView[]; total: number };
  /** Owner mode: the tab root's large-title row, first in the scroll. */
  readonly titleRow?: ReactNode;
  /** Owner mode: extra rows under the hero (share). */
  readonly ownerSlot?: ReactNode;
  /** Rendered last, at the end of the scroll. */
  readonly footerSlot?: ReactNode;
  /**
   * Owner mode: tap target of the completeness row (→ the complete-profile
   * hub). The row renders only when this is set and completeness < 100.
   */
  readonly onCompleteProfile?: () => void;
  /** The "3 of 4 checks done" line opens the Trust checks sheet (P-12). */
  readonly onTrustPress?: () => void;
  /** Extra bottom padding for a bottom bar the caller renders or sits under. */
  readonly bottomInset?: number;
  /** Keeps the scroll indicator clear of a bar that floats over the scroll. */
  readonly scrollIndicatorInsets?: { bottom: number };
  readonly refreshing: boolean;
  readonly onRefresh: () => void;
}

export function TalentProfileView({
  profile,
  mode,
  credits,
  titleRow,
  ownerSlot,
  footerSlot,
  onCompleteProfile,
  onTrustPress,
  bottomInset = 0,
  scrollIndicatorInsets,
  refreshing,
  onRefresh,
}: TalentProfileViewProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [showreelOpen, setShowreelOpen] = useState(false);
  const isOwner = mode === 'owner';
  // Owner: ONE progress row says the next thing to do. The checks count
  // stays under the name, where it opens the Trust checks sheet.
  const hasProgressRow =
    isOwner && onCompleteProfile !== undefined && nextProfileStep(profile) !== null;

  // Phase 4: designated showreel (at most one active VIDEO per talent).
  // It plays in the vertical ReelViewer on its own: the row means "play the
  // showreel", so it opens straight into full-screen playback rather than a
  // photo pager that a sideways swipe would leave. Gallery tiles keep the
  // mixed MediaViewerModal, whose video pages use the same ReelVideo player.
  const showreel = profile.media.find((m) => m.kind === 'VIDEO' && m.isShowreel) ?? null;
  // The headshot opens the viewer at its own gallery entry when it has one.
  const headshotIndex = profile.media.findIndex(
    (m) => m.kind === 'IMAGE' && (m.url === profile.primaryPhotoUrl || m.isPrimary),
  );

  const scroll = (
    <ScrollView
      // Pushed screens sit under the native header; the tab root wraps this
      // in a top safe area instead.
      contentInsetAdjustmentBehavior={isOwner ? undefined : 'automatic'}
      scrollIndicatorInsets={scrollIndicatorInsets}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.text.secondary} />
      }
      contentContainerStyle={{
        paddingHorizontal: space[4],
        paddingTop: isOwner ? space[2] : space[4],
        paddingBottom: space[16] + bottomInset,
        gap: space[8],
      }}
    >
      <View style={{ gap: space[4] }}>
        {titleRow}
        <ProfileHero
          profile={profile}
          onTrustPress={onTrustPress}
          onOpenPhoto={headshotIndex >= 0 ? () => setViewerIndex(headshotIndex) : undefined}
        />
      </View>

      {hasProgressRow ? (
        <ProfileProgressRow profile={profile} onCompleteProfile={onCompleteProfile} />
      ) : null}

      {ownerSlot}

      <ProfileFacts profile={profile} />

      {profile.media.length > 0 ? <MediaGallery media={profile.media} onOpen={setViewerIndex} /> : null}

      {showreel ? <ShowreelRow asset={showreel} onOpen={() => setShowreelOpen(true)} /> : null}

      <ProfileSections profile={profile} />

      {mode === 'viewer' && credits ? (
        <CreditsPanel talentId={profile.id} credits={credits.items} total={credits.total} />
      ) : null}

      <ExternalCreditsSection credits={profile.externalCredits} />

      <SocialLinksRow links={profile.socialLinks} />

      {footerSlot}
    </ScrollView>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {isOwner ? (
        <SafeAreaView style={{ flex: 1 }} edges={['top']}>
          {scroll}
        </SafeAreaView>
      ) : (
        scroll
      )}

      <MediaViewerModal
        media={profile.media}
        initialIndex={viewerIndex ?? 0}
        visible={viewerIndex !== null}
        onClose={() => setViewerIndex(null)}
      />

      {showreel ? (
        <ReelViewer
          items={[
            {
              id: showreel.id,
              videoUrl: showreel.url,
              posterUrl: showreel.thumbUrl,
              durationMs: showreel.durationMs,
              caption: { title: profile.displayName, subtitle: t('profile.showreel.label') },
            },
          ]}
          initialIndex={0}
          visible={showreelOpen}
          onClose={() => setShowreelOpen(false)}
        />
      ) : null}
    </View>
  );
}
