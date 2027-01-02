import { useRouter, type Href } from 'expo-router';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  ListGroup,
  ListRow,
  NativeHeader,
  NavBarInset,
  Section,
  Segment,
  TabRootScroll,
  useShellEdges,
  type ConfirmSheetAction,
} from '@/src/design/components';
import { MoreIcon } from '@/src/design/icons/MoreIcon';
import { EyeGlyph, PencilGlyph, SettingsGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { showsGuardianMark } from '@/src/lib/guardian-minors';
import {
  PROFILE_TAB_LABEL_KEYS,
  resolveProfileTab,
  ProfileTabs,
  type ProfileScreenTab,
} from '@/src/lib/profile-tabs';
import {
  heroPhotos,
  ProfileEditTargets,
  ProfileModes,
  showreelOf,
  NO_PROFILE_EDITOR,
  statCells,
  tabSections,
  visibleTabs,
  type HeroPhoto,
  type ProfileBookInput,
  type ProfileEditHandler,
  type ProfileMode,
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
import { SETTINGS_ROUTE } from './profile-routes';

// =============================================================================
// TalentProfileView — the ONE talent profile layout, shared by:
//   - owner     the talent's own Profile tab: the large title "My profile"
//               with the Settings bar item, then "Edit profile" and "Producer preview"
//               side by side; the "Complete your profile" card sits under
//               the tabs and opens Edit profile;
//   - producer  a producer's pushed screen: the native bar, "Talent
//               profile" with Back and "…" (Profile options); the route
//               draws the floating dock; the book ends with Trust & safety;
//   - preview   the owner's "Producer preview": the producer layout with no
//               actions;
//   - applicant the producer layout on the applicant page (`applicant`):
//               the page's own bar ("3 of 24"), the application's photos
//               with the Showreel pill, its card in place of the stats and
//               Team notes after the book.
// Then the sticky tabs (Overview, Acting, Commercial, Modeling: those with
// something to show) and the tab's book. The sections have no edit links:
// the talent edits from Edit profile (the button above, or Settings ›
// Profile / account), and the status pill opens the availability editor. Which sections show is decided, the same for
// every mode, in src/lib/profile-view-model.ts.
// =============================================================================

const ROUND_GLYPH_SIZE = 22;
const TOP_EDGE = ['top'] as const;
const BUTTON_GLYPH_SIZE = 18;

export interface TalentProfileViewProps {
  readonly profile: TalentPublicView;
  readonly mode: ProfileMode;
  /** ON-SET work history (completed bookings), when loaded. */
  readonly credits?: { items: CreditView[]; total: number };
  /** Owner: opens the producer-style preview of this profile. */
  readonly onPreview?: () => void;
  /** Owner: the editors the profile opens (the availability pill). */
  readonly onEdit?: ProfileEditHandler;
  /** Owner only: opens Edit profile (the button beside Producer preview, and the completion card). */
  readonly onEditProfile?: () => void;
  /** Producer layout: where Back goes when the screen opened with nothing under it. */
  readonly backFallback?: Href;
  /** Producer: the "…" bar item's menu (Profile options), grown from the item. Absent in the preview. */
  readonly more?: { readonly title: string; readonly actions: readonly ConfirmSheetAction[] };
  /** Producer: Trust & safety's "Report profile". Absent in the preview. */
  readonly onReport?: () => void;
  /** Bottom padding for the floating action bar over the scroll. */
  readonly bottomInset?: number;
  /** Keeps the scroll indicator clear of a bar that floats over the scroll. */
  readonly scrollIndicatorInsets?: { bottom: number };
  readonly refreshing?: boolean;
  readonly onRefresh?: () => void;
  /**
   * The applicant page: its own header in place of "Talent profile", its
   * photos (the application's picks first), the Showreel pill on the photo,
   * its card under the identity in place of the stats, and Team notes after
   * the book. Everything else is the profile's own.
   */
  readonly applicant?: ApplicantSlots;
}

export interface ApplicantSlots {
  /** The page's NativeHeader. */
  readonly header: ReactElement;
  /** The photos to page through, indexes into `media`. */
  readonly photos: readonly HeroPhoto[];
  /** Profile media plus the application's own files, for the full-screen viewer. */
  readonly media: TalentPublicView['media'];
  readonly afterIdentity: ReactElement;
  readonly afterBook?: ReactElement;
}

export function TalentProfileView({
  profile,
  mode,
  credits,
  onPreview,
  onEdit = NO_PROFILE_EDITOR,
  onEditProfile,
  backFallback,
  more,
  onReport,
  bottomInset = 0,
  scrollIndicatorInsets,
  refreshing = false,
  onRefresh,
  applicant,
}: TalentProfileViewProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  // B7: a guardian-managed child's profile, while the guardian switch is on.
  const guardianMark = showsGuardianMark(profile, useGuardianMinors());
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [showreelOpen, setShowreelOpen] = useState(false);
  const [selectedTab, setSelectedTab] = useState<ProfileScreenTab>(ProfileTabs.Overview);
  const owner = mode === ProfileModes.Owner;

  const input: ProfileBookInput = { ...profile, onSetCreditCount: credits?.total };
  const photos = applicant?.photos ?? heroPhotos(profile);
  const viewerMedia = applicant?.media ?? profile.media;
  const tabs = visibleTabs(input);
  const tab = resolveProfileTab(selectedTab, tabs);
  const sections = tabSections(tab, input);
  // At most one active showreel; it plays in the vertical ReelViewer.
  const showreel = showreelOf(profile);
  const openPhoto = (photo: HeroPhoto) => {
    if (photo.mediaIndex !== null) setViewerIndex(photo.mediaIndex);
  };
  const openSettings = () => router.push(SETTINGS_ROUTE as never);

  const tabContent = (() => {
    switch (tab) {
      case ProfileTabs.Overview:
        return <OverviewTab profile={profile} input={input} sections={sections} onOpenMedia={setViewerIndex} />;
      case ProfileTabs.Acting:
        return (
          <ActingTab
            profile={profile}
            input={input}
            sections={sections}
            credits={credits}
            onOpenMedia={setViewerIndex}
            onOpenShowreel={() => setShowreelOpen(true)}
          />
        );
      case ProfileTabs.Commercial:
        return <CommercialTab input={input} sections={sections} onOpenPhoto={openPhoto} />;
      case ProfileTabs.Modeling:
        return <ModelingTab profile={profile} input={input} sections={sections} onOpenPhoto={openPhoto} />;
    }
  })();

  // The scroll's children, in order; the tabs band sticks to the top.
  const header = applicant ? (
    applicant.header
  ) : owner ? (
    <NativeHeader
      title={t('profile.myProfile')}
      items={[
        {
          type: 'button',
          label: t('settings.title'),
          sf: 'gearshape',
          glyph: (color) => <SettingsGlyph size={ROUND_GLYPH_SIZE} color={color} />,
          onPress: openSettings,
        },
      ]}
    />
  ) : (
    <NativeHeader
      title={t('profile.talentProfileTitle')}
      backFallback={backFallback}
      items={[
        more && {
          type: 'menu',
          label: t('profile.options.openA11y'),
          sf: 'ellipsis',
          glyph: (color) => <MoreIcon size={ROUND_GLYPH_SIZE} color={color} />,
          title: more.title,
          actions: more.actions,
        },
      ]}
    />
  );
  const blocks: { key: string; node: ReactElement; sticky?: boolean }[] = [];
  blocks.push({
    key: 'hero',
    node: (
      <ProfileHeroPager
        photos={photos}
        name={profile.displayName}
        onOpen={openPhoto}
        // The applicant page: the reel one tap from the photo.
        showreel={applicant && showreel ? { durationMs: showreel.durationMs, onPlay: () => setShowreelOpen(true) } : undefined}
      />
    ),
  });
  blocks.push({
    key: 'identity',
    node: (
      <ProfileIdentity
        profile={profile}
        onEditAvailability={onEdit(ProfileEditTargets.Availability)}
        guardianMark={guardianMark}
      />
    ),
  });
  // B7: the guardian's own view says who manages it and the consent.
  if (owner && guardianMark) blocks.push({ key: 'guardian', node: <GuardianProfileCard profile={profile} /> });
  if (applicant) blocks.push({ key: 'application', node: applicant.afterIdentity });
  else blocks.push({ key: 'stats', node: <ProfileStatsCard cells={statCells(input)} /> });
  if (owner && (onPreview || onEditProfile)) {
    // Edit profile opens straight from here; Producer preview beside it.
    blocks.push({
      key: 'preview',
      node: (
        <View style={{ flexDirection: 'row', gap: space[3] }}>
          {onEditProfile ? (
            <View style={{ flex: 1 }}>
              <Button
                label={t('profile.editTitle')}
                variant="secondary"
                size="lg"
                fullWidth
                leadingIcon={<PencilGlyph size={BUTTON_GLYPH_SIZE} color={theme.text.primary} />}
                onPress={onEditProfile}
                testID="profile-edit-open"
              />
            </View>
          ) : null}
          {onPreview ? (
            <View style={{ flex: 1 }}>
              <Button
                label={t('profile.previewProfile')}
                variant="secondary"
                size="lg"
                fullWidth
                leadingIcon={<EyeGlyph size={BUTTON_GLYPH_SIZE} color={theme.text.primary} />}
                accessibilityHint={t('profile.previewHint')}
                onPress={onPreview}
              />
            </View>
          ) : null}
        </View>
      ),
    });
  }
  if (tabs.length > 1) {
    blocks.push({
      key: 'tabs',
      sticky: true,
      node: (
        // A solid band behind the sticky tabs, so the book never shows through.
        <View style={{ backgroundColor: theme.bg, paddingVertical: space[2], marginVertical: -space[2] }}>
          <Segment<ProfileScreenTab>
            value={tab}
            onChange={setSelectedTab}
            fullWidth
            widths="content"
            options={tabs.map((value) => ({ value, label: t(PROFILE_TAB_LABEL_KEYS[value]) }))}
          />
        </View>
      ),
    });
  }
  if (owner) {
    blocks.push({
      key: 'completion',
      node: <ProfileCompletionCard profile={profile} onManage={onEditProfile ?? openSettings} />,
    });
  }
  blocks.push({ key: `book-${tab}`, node: <View style={{ marginTop: space[2] }}>{tabContent}</View> });
  if (applicant?.afterBook) blocks.push({ key: 'after-book', node: applicant.afterBook });
  if (onReport) {
    blocks.push({
      key: 'safety',
      node: (
        <Section title={t('profile.safety.title')}>
          <ListGroup>
            <ListRow
              icon="flag"
              title={t('profile.safety.report')}
              subtitle={t('profile.safety.reportHint')}
              onPress={onReport}
            />
          </ListGroup>
        </Section>
      ),
    });
  }
  const stickyIndex = blocks.findIndex((block) => block.sticky);
  const edges = useShellEdges(TOP_EDGE);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {header}
      <SafeAreaView style={{ flex: 1 }} edges={edges}>
        {/* Under the clear bar of iOS 26+ the page starts below the bar and
            does not run beneath it: the sticky tabs would pin under the bar. */}
        <NavBarInset>
          {/* On the owner's tab root the bar follows this list (the large
              title); elsewhere it renders as it is. */}
          <TabRootScroll>
          <ScrollView
            // The owner's tab root: the list runs beneath the large title.
            contentInsetAdjustmentBehavior={owner ? 'automatic' : undefined}
            scrollIndicatorInsets={scrollIndicatorInsets}
            stickyHeaderIndices={stickyIndex >= 0 ? [stickyIndex] : undefined}
            refreshControl={
              onRefresh ? (
                <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.text.secondary} />
              ) : undefined
            }
            contentContainerStyle={{
              paddingHorizontal: space[4],
              paddingTop: space[2],
              paddingBottom: space[16] + bottomInset,
              gap: space[4],
            }}
          >
            {blocks.map((block) => (
              <View key={block.key}>{block.node}</View>
            ))}
          </ScrollView>
          </TabRootScroll>
        </NavBarInset>
      </SafeAreaView>

      <MediaViewerModal
        media={viewerMedia}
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
