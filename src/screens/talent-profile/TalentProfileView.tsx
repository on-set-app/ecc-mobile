import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Button,
  FLOATING_CHROME_LAYER,
  RoundButton,
  Segment,
  StatusBarBackdrop,
  Text,
} from '@/src/design/components';
import { MoreIcon } from '@/src/design/icons/MoreIcon';
import { ChevronGlyph, EyeGlyph, PencilGlyph, SettingsGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { roundButtonMetrics, RoundButtonSizes } from '@/src/lib/floating-chrome';
import { showsGuardianMark } from '@/src/lib/guardian-minors';
import {
  PROFILE_TAB_LABEL_KEYS,
  resolveProfileTab,
  ProfileTabs,
  type ProfileScreenTab,
} from '@/src/lib/profile-tabs';
import {
  heroPhotos,
  isProducerLayout,
  ProfileModes,
  showreelOf,
  NO_PROFILE_EDITOR,
  statCells,
  tabSections,
  visibleTabs,
  type AvailabilityChoice,
  type HeroPhoto,
  type ProfileEditHandler,
  type ProfileMode,
  type ProfileViewInput,
} from '@/src/lib/profile-view-model';
import { GuardianProfileCard } from '@/src/screens/guardian/GuardianProfileCard';
import { ReelViewer } from '@/src/screens/media/ReelViewer';
import type { CreditView } from '@/src/shared/dto/credits';
import type { TalentPublicView } from '@/src/shared/dto/talent';
import { useGuardianMinors } from '@/src/store/public-features';

import { ActingTab } from './ActingTab';
import { CommercialTab } from './CommercialTab';
import { MediaViewerModal } from './MediaViewerModal';
import { ModelingTab } from './ModelingTab';
import { OverviewTab } from './OverviewTab';
import { ProfileCompletionCard } from './ProfileCompletionCard';
import { ProfileHeroPager } from './ProfileHeroPager';
import { ProfileIdentity } from './ProfileIdentity';
import { ProfileStatsCard } from './ProfileStatsCard';
import {
  PROFILE_EDIT_ROUTE,
  PROFILE_GALLERY_ROUTE,
  PROFILE_HUB_ROUTE,
  SETTINGS_ROUTE,
} from './profile-routes';

// =============================================================================
// TalentProfileView — the ONE talent profile layout (talent profile phase,
// M2; ProfileOverview, ProfileActing/Commercial/Modeling, ProducerHero and
// ProducerOverview boards), shared by:
//   - owner     the talent's own Profile tab: "My profile" + Settings, the
//               hero with "Edit photos", Edit profile (the screen's one
//               amber) + Preview profile, one "Complete your profile" card;
//   - producer  a producer's pushed screen: round back and "more" floating
//               over the top (rendered first, over the kit's
//               StatusBarBackdrop, on FLOATING_CHROME_LAYER, so screen
//               readers reach Back first); the route draws the floating
//               action bar;
//   - preview   the owner's "Preview profile": the producer layout with no
//               actions.
// Then the segmented tabs (Overview + the talent's work types) and the tab.
// Which sections show is decided in src/lib/profile-view-model.ts. The page
// is solid; glass is only on the M1 kit's floating controls.
// =============================================================================

const ROUND_GLYPH_SIZE = 22;
const BUTTON_GLYPH_SIZE = 18;
const TOP_BUTTON = roundButtonMetrics(RoundButtonSizes.Regular);
/** The round button's padded hit box overhangs its circle; keep the circle on the 16 margin. */
const TOP_BUTTON_OVERHANG = (TOP_BUTTON.hitBox - TOP_BUTTON.diameter) / 2;

type Route = string | typeof PROFILE_GALLERY_ROUTE;

export interface TalentProfileViewProps {
  readonly profile: TalentPublicView;
  readonly mode: ProfileMode;
  /** ON-SET work history (completed bookings), when loaded. */
  readonly credits?: { items: CreditView[]; total: number };
  /** Owner: account rows at the end of the Overview tab (visibility, invites). */
  readonly ownerSlot?: ReactNode;
  /** Owner: opens the producer-style preview of this profile. */
  readonly onPreview?: () => void;
  /** Owner: every "Edit" / "Add" of the tabs. */
  readonly onEdit?: ProfileEditHandler;
  /** Owner: the status pill's menu choice (the screen writes it). */
  readonly onChangeAvailability?: (choice: AvailabilityChoice) => void;
  /** Producer layout: the round back button. */
  readonly onBack?: () => void;
  /** Producer: the round "more" button (report). Absent in the preview. */
  readonly onMore?: () => void;
  /** Bottom padding for a bar over the scroll (tab bar, floating action bar). */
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
  ownerSlot,
  onPreview,
  onEdit = NO_PROFILE_EDITOR,
  onChangeAvailability,
  onBack,
  onMore,
  bottomInset = 0,
  scrollIndicatorInsets,
  refreshing,
  onRefresh,
}: TalentProfileViewProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  // B7: a guardian-managed child's profile, while the guardian switch is on.
  const guardianMark = showsGuardianMark(profile, useGuardianMinors());
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [showreelOpen, setShowreelOpen] = useState(false);
  const [selectedTab, setSelectedTab] = useState<ProfileScreenTab>(ProfileTabs.Overview);
  const owner = mode === ProfileModes.Owner;
  const producerLayout = isProducerLayout(mode);

  const input: ProfileViewInput = { ...profile, onSetCreditCount: credits?.total };
  const photos = heroPhotos(profile);
  const tabs = visibleTabs(mode, input);
  const tab = resolveProfileTab(selectedTab, tabs);
  const sections = tabSections(tab, mode, input);
  // At most one active showreel; it plays in the vertical ReelViewer.
  const showreel = showreelOf(profile);
  const openPhoto = (photo: HeroPhoto) => {
    if (photo.mediaIndex !== null) setViewerIndex(photo.mediaIndex);
  };
  const go = (route: Route) => () => router.push(route as never);

  // Producer layout: the round buttons float at the top; content starts below them.
  const chromeTop = insets.top + space[2];
  const topPadding = producerLayout ? chromeTop + TOP_BUTTON.hitBox + space[2] : space[2];

  const tabContent = (() => {
    switch (tab) {
      case ProfileTabs.Overview:
        return (
          <OverviewTab
            profile={profile}
            input={input}
            mode={mode}
            sections={sections}
            ownerSlot={ownerSlot}
            onOpenMedia={setViewerIndex}
            credits={credits}
            onOpenShowreel={() => setShowreelOpen(true)}
            onEdit={onEdit}
          />
        );
      case ProfileTabs.Acting:
        return (
          <ActingTab
            profile={profile}
            input={input}
            mode={mode}
            sections={sections}
            credits={credits}
            onOpenShowreel={() => setShowreelOpen(true)}
            onEdit={onEdit}
          />
        );
      case ProfileTabs.Commercial:
        return (
          <CommercialTab
            profile={profile}
            input={input}
            mode={mode}
            sections={sections}
            onOpenPhoto={openPhoto}
            onEdit={onEdit}
          />
        );
      case ProfileTabs.Modeling:
        return (
          <ModelingTab
            profile={profile}
            input={input}
            mode={mode}
            sections={sections}
            onOpenPhoto={openPhoto}
            onEdit={onEdit}
          />
        );
    }
  })();

  const scroll = (
    <ScrollView
      scrollIndicatorInsets={scrollIndicatorInsets}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={theme.text.secondary}
          progressViewOffset={producerLayout ? topPadding : undefined}
        />
      }
      contentContainerStyle={{
        paddingHorizontal: space[4],
        paddingTop: topPadding,
        paddingBottom: space[16] + bottomInset,
        gap: space[4],
      }}
    >
      {owner ? <OwnerTitleRow /> : null}
      {mode === ProfileModes.Preview ? (
        <Text variant="footnote" tone="secondary">
          {t('profile.previewBanner')}
        </Text>
      ) : null}

      <ProfileHeroPager
        photos={photos}
        name={profile.displayName}
        variant={owner ? 'owner' : 'producer'}
        onOpen={openPhoto}
        onEditPhotos={owner ? go(PROFILE_GALLERY_ROUTE) : undefined}
      />

      <ProfileIdentity
        profile={profile}
        photos={photos}
        onChangeAvailability={owner ? onChangeAvailability : undefined}
        guardianMark={guardianMark}
      />

      {/* B7: the guardian's own view says who manages it and the consent. */}
      {owner && guardianMark ? <GuardianProfileCard profile={profile} /> : null}

      <ProfileStatsCard cells={statCells(input)} />

      {owner ? (
        <>
          <View style={{ flexDirection: 'row', gap: space[2] }}>
            <View style={{ flex: 1 }}>
              <Button
                label={t('profile.editProfile')}
                variant="primary"
                size="lg"
                fullWidth
                leadingIcon={<PencilGlyph size={BUTTON_GLYPH_SIZE} color={theme.accentContrast} />}
                onPress={go(PROFILE_EDIT_ROUTE)}
              />
            </View>
            {onPreview ? (
              <View style={{ flex: 1 }}>
                <Button
                  label={t('profile.previewProfile')}
                  variant="outline"
                  size="lg"
                  fullWidth
                  leadingIcon={<EyeGlyph size={BUTTON_GLYPH_SIZE} color={theme.text.primary} />}
                  accessibilityHint={t('profile.previewHint')}
                  onPress={onPreview}
                />
              </View>
            ) : null}
          </View>
          <ProfileCompletionCard profile={profile} onCompleteProfile={go(PROFILE_HUB_ROUTE)} />
        </>
      ) : null}

      {tabs.length > 1 ? (
        <View style={{ marginTop: space[2] }}>
          <Segment<ProfileScreenTab>
            value={tab}
            onChange={setSelectedTab}
            widths="content"
            options={tabs.map((value) => ({ value, label: t(PROFILE_TAB_LABEL_KEYS[value]) }))}
          />
        </View>
      ) : null}

      <View style={{ marginTop: space[2] }}>{tabContent}</View>
    </ScrollView>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {/* Producer layout: the solid strip behind the status bar, then the
          round top row, FIRST, so screen readers reach Back first. */}
      {producerLayout ? <StatusBarBackdrop /> : null}
      {producerLayout && onBack ? (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            top: chromeTop,
            start: space[4] - TOP_BUTTON_OVERHANG,
            end: space[4] - TOP_BUTTON_OVERHANG,
            flexDirection: 'row',
            justifyContent: 'space-between',
            // Above the scroll content on both platforms (Android orders
            // siblings by elevation first); no fill, so no shadow shows.
            zIndex: FLOATING_CHROME_LAYER,
            elevation: FLOATING_CHROME_LAYER,
          }}
        >
          <RoundButton accessibilityLabel={t('common.back')} mirrored onPress={onBack}>
            {({ color }) => <ChevronGlyph size={ROUND_GLYPH_SIZE} color={color} />}
          </RoundButton>
          {onMore ? (
            <RoundButton accessibilityLabel={t('report.openA11y')} onPress={onMore}>
              {({ color }) => <MoreIcon size={ROUND_GLYPH_SIZE} color={color} />}
            </RoundButton>
          ) : null}
        </View>
      ) : null}

      {owner ? (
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

/** The producer layout has no edit actions; the owner's screen passes its own. */

/** Owner: "My profile" in the large title, Settings as a round button. */
function OwnerTitleRow() {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
      <Text variant="largeTitle" accessibilityRole="header" style={{ flex: 1 }}>
        {t('profile.myProfile')}
      </Text>
      <RoundButton
        accessibilityLabel={t('settings.title')}
        onPress={() => router.push(SETTINGS_ROUTE as never)}
        style={{ marginEnd: -TOP_BUTTON_OVERHANG }}
      >
        {({ color }) => <SettingsGlyph size={ROUND_GLYPH_SIZE} color={color} />}
      </RoundButton>
    </View>
  );
}
