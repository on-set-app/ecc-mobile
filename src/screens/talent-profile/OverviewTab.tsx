import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ListGroup, ListRow, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { toLocaleChoice } from '@/src/i18n/direction';
import { isolate } from '@/src/lib/bidi';
import { formatMonthYear, joinList } from '@/src/lib/date-format';
import { sortDialects } from '@/src/lib/dialect-sections';
import {
  availabilityRows,
  introVideoOf,
  lookRows,
  otherVideos,
  ProfileEditTargets,
  ProfileSections,
  typeLineCategories,
  voiceSampleOf,
  type ProfileEditHandler,
  type ProfileMode,
  type ProfileSection as SectionId,
  type ProfileViewInput,
} from '@/src/lib/profile-view-model';
import { displaySkill, skillLevelLabel } from '@/src/lib/skill-labels';
import { knowsProfileExtras, valueLabelKey } from '@/src/lib/value-lists';
import { TRUST_LADDER_MAX } from '@/src/shared/constants/trust';
import type { TalentPublicView } from '@/src/shared/dto/talent';
import { languageLabel } from '@/src/shared/taxonomy/languages';
import type { CreditView } from '@/src/shared/dto/credits';
import { useSkillTaxonomy } from '@/src/store/skill-taxonomy';

import { ActingSection } from './ActingTab';
import { FeaturedVideoCard } from './FeaturedVideoCard';
import { VoiceSampleCard } from './VoiceSampleCard';
import { EmptyPrompt, InfoPills, ProfileCard, ProfileSection } from './ProfileBlocks';
import {
  PROFILE_AVAILABILITY_ROUTE,
  PROFILE_EDIT_ROUTE,
  PROFILE_GALLERY_ROUTE,
  PROFILE_HUB_ROUTE,
  PROFILE_WORK_TYPES_ROUTE,
  TALENT_CREDITS_ROUTE,
  TRUST_CHECKS_ROUTE,
} from './profile-routes';
import { ProfileVideos } from './ProfileVideos';
import { availabilityRowWords, categoryLabel, lookPartLabel } from './profile-words';
import { SocialLinksRow } from './SocialLinksRow';

// =============================================================================
// Overview tab (ProfileOverview and ProducerOverview boards).
//   owner     About, Skills (each with its empty state), "Manage your
//             profile" rows into the existing editors, links, then the
//             owner's account rows (visibility, invite friends).
//   producer  About, Skills, Videos, Languages & dialects, Look & sizes,
//             Availability & travel, Reviews & credits, links: filled facts
//             only.
// Both modes: "Videos" after Skills when the talent has videos other than
// the showreel (they play in the full-screen media viewer).
// Both modes: Reviews & credits (the owner's trust row opens their own
// checks). A talent without an Acting tab also gets the showreel (after
// Skills) and the credits (before Reviews) here.
// First, the introduction video (the isIntro video, never the showreel):
// the owner's "Introduction video" with Edit (or a way to add one), the
// producer's "Meet <first name>".
// =============================================================================

const PART_SEPARATOR = ' · ';
const LOOK_PART_SEPARATOR = ', ';

interface Props {
  readonly profile: TalentPublicView;
  readonly input: ProfileViewInput;
  readonly mode: ProfileMode;
  readonly sections: readonly SectionId[];
  /** Owner: account rows at the end of the tab. */
  readonly ownerSlot?: ReactNode;
  /** Plays a video in the full-screen media viewer (index into `media`). */
  readonly onOpenMedia: (mediaIndex: number) => void;
  /** ON-SET work, for the credits that sit here when there is no Acting tab. */
  readonly credits?: { readonly items: readonly CreditView[]; readonly total: number };
  readonly onOpenShowreel: () => void;
  readonly onEdit: ProfileEditHandler;
  /** Owner: reloads the profile after a change made in place (voice sample removed). */
  readonly onChanged?: () => void;
}

/** "Omar" of "Omar Hassan", for "Meet Omar". */
function firstName(displayName: string): string {
  return displayName.trim().split(/\s+/)[0] ?? displayName;
}

export function OverviewTab({
  profile,
  input,
  mode,
  sections,
  ownerSlot,
  onOpenMedia,
  credits,
  onOpenShowreel,
  onEdit,
  onChanged,
}: Props) {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const router = useRouter();
  const skillTaxonomy = useSkillTaxonomy();
  const owner = mode === 'owner';
  const go = (route: string | typeof PROFILE_GALLERY_ROUTE) => () => router.push(route as never);
  const editAction = (section: string, route: string | typeof PROFILE_GALLERY_ROUTE) =>
    owner ? { onPress: go(route), accessibilityLabel: t('profile.editSectionA11y', { section }) } : undefined;

  // Structured picks carry levels; legacy rows only have bare `skills`.
  const skillLabels =
    profile.skillsDetailed.length > 0
      ? profile.skillsDetailed.map((pick) =>
          [displaySkill(skillTaxonomy, pick.skill, lang), skillLevelLabel(skillTaxonomy, pick.skill, pick.level, lang)]
            .filter(Boolean)
            .join(PART_SEPARATOR),
        )
      : profile.skills.map((skill) => displaySkill(skillTaxonomy, skill, lang));
  const languages = profile.languages.map((language) => languageLabel(language, lang));
  // Picker order (Egyptian, Arabic, Other), not tap order.
  const dialects = sortDialects(profile.dialects).map((d) => t(`wizard.skills.dialects.${d}`));

  const render = (section: SectionId): ReactNode => {
    switch (section) {
      case ProfileSections.IntroVideo: {
        const intro = introVideoOf(input);
        const meet = t('profile.intro.meet', { name: isolate(firstName(profile.displayName)) });
        const title = owner ? t('profile.intro.title') : meet;
        const editIntro = onEdit(ProfileEditTargets.IntroVideo);
        return (
          <ProfileSection
            key={section}
            title={title}
            edit={
              owner && intro && editIntro
                ? { onPress: editIntro, accessibilityLabel: t('profile.editSectionA11y', { section: title }) }
                : undefined
            }
          >
            {intro ? (
              <FeaturedVideoCard
                asset={intro}
                title={owner ? meet : t('profile.intro.title')}
                dateLine={formatMonthYear(intro.createdAt, lang)}
                playHint={t('profile.intro.playHint')}
                onOpen={() => {
                  const index = profile.media.findIndex((m) => m.id === intro.id);
                  if (index >= 0) onOpenMedia(index);
                }}
              />
            ) : (
              <EmptyPrompt
                message={t('profile.empty.introVideo')}
                actionLabel={t('profile.add.introVideo')}
                onPress={editIntro}
              />
            )}
          </ProfileSection>
        );
      }
      case ProfileSections.About: {
        const title = t('profile.sections.about');
        return (
          <ProfileSection
            key={section}
            title={title}
            edit={profile.bio ? editAction(title, PROFILE_EDIT_ROUTE) : undefined}
          >
            {profile.bio ? (
              <ProfileCard>
                {/* A bio typed in English inside the Arabic UI keeps its own direction. */}
                <Text variant="callout" tone="secondary" align={startsLatin(profile.bio) ? 'left' : undefined}>
                  {profile.bio}
                </Text>
              </ProfileCard>
            ) : (
              <EmptyPrompt
                message={t('profile.empty.about')}
                actionLabel={t('profile.next.bio')}
                onPress={go(PROFILE_EDIT_ROUTE)}
              />
            )}
          </ProfileSection>
        );
      }
      case ProfileSections.Skills: {
        const title = t('profile.sections.skills');
        return (
          <ProfileSection
            key={section}
            title={title}
            edit={skillLabels.length > 0 ? editAction(title, PROFILE_EDIT_ROUTE) : undefined}
          >
            {skillLabels.length > 0 ? (
              <ProfileCard>
                <InfoPills labels={skillLabels} />
              </ProfileCard>
            ) : (
              <EmptyPrompt
                message={t('profile.empty.skills')}
                actionLabel={t('profile.next.skills')}
                onPress={go(PROFILE_EDIT_ROUTE)}
              />
            )}
          </ProfileSection>
        );
      }
      case ProfileSections.VoiceSample: {
        return (
          <ProfileSection key={section} title={t('profile.sections.voiceSample')}>
            <VoiceSampleCard
              asset={voiceSampleOf(input)}
              canManage={owner && knowsProfileExtras(input)}
              onChanged={onChanged}
            />
          </ProfileSection>
        );
      }
      case ProfileSections.Videos: {
        const title = t('profile.sections.videos');
        return (
          <ProfileSection key={section} title={title} edit={editAction(title, PROFILE_GALLERY_ROUTE)}>
            <ProfileVideos videos={otherVideos(input)} onOpen={onOpenMedia} />
          </ProfileSection>
        );
      }
      case ProfileSections.Manage:
        return (
          <ProfileSection key={section} title={t('profile.sections.manage')}>
            <ManageRows profile={profile} input={input} languages={[...languages, ...dialects]} />
          </ProfileSection>
        );
      case ProfileSections.Languages:
        return (
          <ProfileSection key={section} title={t('profile.manage.languages')}>
            <ListGroup>
              {languages.map((language) => (
                <ListRow key={language} kind="fact" title={language} />
              ))}
              {dialects.length > 0 ? (
                <ListRow
                  key="dialects"
                  kind="fact"
                  title={t('profile.stats.dialects')}
                  value={joinList(dialects, lang)}
                />
              ) : null}
            </ListGroup>
          </ProfileSection>
        );
      case ProfileSections.Look:
        return (
          <ProfileSection key={section} title={t('profile.manage.look')}>
            <ListGroup>
              {lookRows(input).map((row) => (
                <ListRow
                  key={row.key}
                  kind="fact"
                  title={t(`profile.look.${row.key}`)}
                  value={row.parts.map((part) => lookPartLabel(t, part)).join(LOOK_PART_SEPARATOR)}
                />
              ))}
            </ListGroup>
          </ProfileSection>
        );
      case ProfileSections.Availability:
        return (
          <ProfileSection key={section} title={t('profile.manage.availability')}>
            <ListGroup>
              {availabilityRows(input).map((row) => {
                const words = availabilityRowWords(t, row, lang);
                return <ListRow key={row.key} kind="fact" title={words.title} value={words.value} />;
              })}
            </ListGroup>
          </ProfileSection>
        );
      case ProfileSections.Reviews:
        return (
          <ProfileSection key={section} title={t('profile.sections.reviews')}>
            <ReviewRows
              profile={profile}
              input={input}
              owner={owner}
              // The credits list is on this tab already: no count row too.
              showCreditCount={!sections.includes(ProfileSections.Credits)}
            />
          </ProfileSection>
        );
      case ProfileSections.Links:
        return (
          <ProfileSection key={section} title={t('profile.sections.links')}>
            <SocialLinksRow links={profile.socialLinks} showHeader={false} />
          </ProfileSection>
        );
      // No Acting tab: its showreel and credits sections render here.
      case ProfileSections.Showreel:
      case ProfileSections.Credits:
        return (
          <ActingSection
            key={section}
            section={section}
            profile={profile}
            input={input}
            mode={mode}
            credits={credits}
            onOpenShowreel={onOpenShowreel}
            onEdit={onEdit}
          />
        );
      default:
        return null;
    }
  };

  return (
    <View style={{ gap: space[6] }}>
      {sections.map(render)}
      {owner ? ownerSlot : null}
    </View>
  );
}

/** Owner: one row per editor, with what it holds now (or what to add). */
function ManageRows({
  profile,
  input,
  languages,
}: {
  readonly profile: TalentPublicView;
  readonly input: ProfileViewInput;
  readonly languages: readonly string[];
}) {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const router = useRouter();
  const go = (route: string) => () => router.push(route as never);

  const look = [
    profile.heightCm !== null ? t('profile.spec.cm', { n: profile.heightCm }) : null,
    profile.weightKg !== null ? t('profile.spec.kg', { n: profile.weightKg }) : null,
    profile.clothingSize !== null ? t(valueLabelKey('clothingSize', profile.clothingSize), { defaultValue: profile.clothingSize }) : null,
    profile.topSize != null
      ? t('profile.look.topShort', {
          size: t(valueLabelKey('clothingSize', profile.topSize), { defaultValue: profile.topSize }),
        })
      : null,
    profile.shoeSizeEu !== null ? t('profile.look.shoeShort', { n: profile.shoeSizeEu }) : null,
  ].filter((part): part is string => part !== null);
  // Status and travel, as the availability editor sets them.
  const travel = availabilityRows(input)
    .filter((row) => row.key !== 'passport')
    .map((row) => availabilityRowWords(t, row, lang).value);
  const types = typeLineCategories(profile.categories).map((category) => categoryLabel(t, category));

  return (
    <ListGroup>
      <ListRow
        title={t('profile.manage.languages')}
        subtitle={languages.length > 0 ? joinList(languages, lang) : t('profile.next.languages')}
        onPress={go(PROFILE_EDIT_ROUTE)}
      />
      <ListRow
        title={t('profile.manage.look')}
        subtitle={look.length > 0 ? look.join(PART_SEPARATOR) : t('profile.next.attributes')}
        onPress={go(PROFILE_HUB_ROUTE)}
      />
      <ListRow
        title={t('profile.manage.availability')}
        subtitle={travel.length > 0 ? travel.join(PART_SEPARATOR) : t('profile.manage.availabilityEmpty')}
        onPress={go(PROFILE_AVAILABILITY_ROUTE)}
      />
      <ListRow
        title={t('profile.manage.workTypes')}
        subtitle={types.length > 0 ? joinList(types, lang) : t('profile.next.categories')}
        onPress={go(PROFILE_WORK_TYPES_ROUTE)}
      />
    </ListGroup>
  );
}

/**
 * Rating (with the recommend share), the trust checks and the ON-SET credits
 * count. The owner's trust row opens their own checks (no id).
 */
function ReviewRows({
  profile,
  input,
  owner,
  showCreditCount,
}: {
  readonly profile: TalentPublicView;
  readonly input: ProfileViewInput;
  readonly owner: boolean;
  readonly showCreditCount: boolean;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const credits = showCreditCount ? (input.onSetCreditCount ?? 0) : 0;
  const checks = t('profile.checksDone', { n: profile.verifiedCount, max: TRUST_LADDER_MAX });
  return (
    <ListGroup>
      {profile.ratingCount > 0 && profile.ratingAvg !== null ? (
        <ListRow
          title={t('profile.reviews.rating', {
            avg: profile.ratingAvg.toFixed(1),
            count: profile.ratingCount,
          })}
          subtitle={
            profile.recommendPct !== null
              ? t('profile.header.recommended', { n: profile.recommendPct })
              : undefined
          }
        />
      ) : null}
      <ListRow
        title={t('profile.trustChecks.title')}
        value={checks}
        accessibilityLabel={t('profile.trustChecks.openA11y', {
          summary: `${t('profile.trustChecks.title')}, ${checks}`,
        })}
        onPress={() =>
          router.push(
            (owner ? TRUST_CHECKS_ROUTE : { pathname: TRUST_CHECKS_ROUTE, params: { id: profile.id } }) as never,
          )
        }
      />
      {credits > 0 ? (
        <ListRow
          title={t('profile.reviews.onSetCredits', { count: credits })}
          onPress={() =>
            router.push({ pathname: TALENT_CREDITS_ROUTE, params: { id: profile.id } } as never)
          }
        />
      ) : null}
    </ListGroup>
  );
}

/** P-04: a bio written in English inside the Arabic UI stays left-aligned. */
function startsLatin(text: string): boolean {
  return /^[^\p{L}]*\p{Script=Latin}/u.test(text);
}
