import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ListGroup, ListRow, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { toLocaleChoice } from '@/src/i18n/direction';
import { numberRange } from '@/src/lib/bidi';
import { formatMonthYear } from '@/src/lib/date-format';
import {
  playingAgeRange,
  ProfileEditTargets,
  ProfileSections,
  readinessCard,
  showreelOf,
  trainingParts,
  type ProfileEditHandler,
  type ProfileEditTarget,
  type ProfileMode,
  type ProfileSection as SectionId,
  type ProfileViewInput,
} from '@/src/lib/profile-view-model';
import { CREDITS_PREVIEW_LIMIT, CreditRow } from '@/src/screens/CreditRow';
import type { CreditView } from '@/src/shared/dto/credits';
import type { TalentPublicView } from '@/src/shared/dto/talent';

import { ExternalCreditRow } from './ExternalCreditRow';
import { FeaturedVideoCard } from './FeaturedVideoCard';
import { EmptyPrompt, ProfileCard, ProfileSection } from './ProfileBlocks';
import { ProfileReadinessCard } from './ProfileReadinessCard';
import { TALENT_CREDITS_ROUTE } from './profile-routes';

// =============================================================================
// Acting tab (ProfileActing board): the owner's ready card (n of 4), Playing
// age (the big range; the owner also gets the line on how roles match it),
// the Showreel row, Training (title · place · year) and the credits (ON-SET
// work tagged, then self-reported work). The owner gets an empty state for
// each, a producer only what is filled in.
// The sections are exported as ActingSection: a talent without an Acting
// tab gets the showreel and the credits on Overview instead.
// =============================================================================

const TRAINING_SEPARATOR = ' · ';

interface Props {
  readonly profile: TalentPublicView;
  readonly input: ProfileViewInput;
  readonly mode: ProfileMode;
  readonly sections: readonly SectionId[];
  readonly credits?: { readonly items: readonly CreditView[]; readonly total: number };
  readonly onOpenShowreel: () => void;
  /** Owner: opens where a section is edited (the screen maps it to a route). */
  readonly onEdit: ProfileEditHandler;
}

export function ActingTab({ sections, ...rest }: Props) {
  return (
    <View style={{ gap: space[6] }}>
      {sections.map((section) => (
        <ActingSection key={section} section={section} {...rest} />
      ))}
    </View>
  );
}

type ActingSectionProps = Omit<Props, 'sections'> & { readonly section: SectionId };

/** One section of the Acting tab (null for any other id). */
export function ActingSection({ section, profile, input, mode, credits, onOpenShowreel, onEdit }: ActingSectionProps) {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const router = useRouter();
  const owner = mode === 'owner';
  const editAction = (title: string, target: ProfileEditTarget) => {
    const onPress = owner ? onEdit(target) : undefined;
    return onPress ? { onPress, accessibilityLabel: t('profile.editSectionA11y', { section: title }) } : undefined;
  };

  switch (section) {
    case ProfileSections.Readiness: {
      const card = readinessCard(input, 'ACTING', mode);
      return card ? <ProfileReadinessCard card={card} onEdit={onEdit} /> : null;
    }
    case ProfileSections.PlayingAge: {
      const title = t('profile.sections.playingAge');
      const range = playingAgeRange(input);
      return (
        <ProfileSection title={title} edit={range ? editAction(title, ProfileEditTargets.PlayingAge) : undefined}>
          {range ? (
            <ProfileCard>
              <View
                accessible
                accessibilityLabel={t('profile.stats.playingAgeA11y', { min: range.min, max: range.max })}
                style={{ flexDirection: 'row', alignItems: 'baseline', gap: space[2] }}
              >
                <Text variant="largeTitle" tabular>
                  {numberRange(range.min, range.max)}
                </Text>
                <Text variant="subhead" tone="secondary">
                  {t('profile.playingAge.years')}
                </Text>
              </View>
              {/* The owner's own age is theirs to read, even when hidden from producers. */}
              {owner ? (
                <Text variant="subhead" tone="secondary">
                  {input.age !== null
                    ? t('profile.playingAge.ownerLine', { age: input.age, max: range.max })
                    : t('profile.playingAge.ownerLineNoAge', { max: range.max })}
                </Text>
              ) : null}
            </ProfileCard>
          ) : (
            <EmptyPrompt
              message={t('profile.empty.playingAge')}
              actionLabel={t('profile.add.playingAge')}
              onPress={onEdit(ProfileEditTargets.PlayingAge)}
            />
          )}
        </ProfileSection>
      );
    }
    case ProfileSections.Showreel: {
      const title = t('profile.showreel.label');
      const showreel = showreelOf(input);
      return (
        <ProfileSection title={title} edit={showreel ? editAction(title, ProfileEditTargets.Showreel) : undefined}>
          {showreel ? (
            <FeaturedVideoCard
              asset={showreel}
              title={title}
              dateLine={t('profile.showreel.uploaded', { month: formatMonthYear(showreel.createdAt, lang) })}
              playHint={t('profile.showreel.playHint')}
              onOpen={onOpenShowreel}
            />
          ) : (
            <EmptyPrompt
              message={t('profile.empty.showreel')}
              actionLabel={t('profile.next.showreel')}
              onPress={onEdit(ProfileEditTargets.Showreel)}
            />
          )}
        </ProfileSection>
      );
    }
    case ProfileSections.Training: {
      const title = t('profile.sections.training');
      const training = input.training ?? [];
      return (
        <ProfileSection
          title={title}
          edit={training.length > 0 ? editAction(title, ProfileEditTargets.Training) : undefined}
        >
          {training.length > 0 ? (
            <ListGroup>
              {training.map((entry, index) => {
                const [first, ...rest] = trainingParts(entry);
                return (
                  <ListRow
                    key={`${entry.title}-${index}`}
                    kind="fact"
                    title={first ?? entry.title}
                    subtitle={rest.length > 0 ? rest.join(TRAINING_SEPARATOR) : undefined}
                  />
                );
              })}
            </ListGroup>
          ) : (
            <EmptyPrompt
              message={t('profile.empty.training')}
              actionLabel={t('profile.add.training')}
              onPress={onEdit(ProfileEditTargets.Training)}
            />
          )}
        </ProfileSection>
      );
    }
    case ProfileSections.Credits: {
      const title = t('profile.credits.title');
      const onSet = credits?.items ?? [];
      const total = credits?.total ?? 0;
      const external = profile.externalCredits;
      const empty = onSet.length === 0 && external.length === 0;
      // Still loading the ON-SET work (the owner's quiet fetch): no
      // "nothing yet" prompt that flips to a list a moment later.
      if (empty && credits === undefined) return null;
      return (
        <ProfileSection title={title} edit={!empty ? editAction(title, ProfileEditTargets.Credits) : undefined}>
          {empty ? (
            <EmptyPrompt
              message={t('profile.empty.credits')}
              actionLabel={t('profile.external.add')}
              onPress={onEdit(ProfileEditTargets.Credits)}
            />
          ) : (
            <ListGroup footer={external.length > 0 ? t('profile.external.footer') : undefined}>
              {onSet.slice(0, CREDITS_PREVIEW_LIMIT).map((credit) => (
                <CreditRow key={credit.bookingId} credit={credit} tagged />
              ))}
              {total > CREDITS_PREVIEW_LIMIT ? (
                <ListRow
                  key="all"
                  title={t('profile.credits.showAll', { count: total })}
                  tone="accent"
                  accessibilityLabel={t('profile.credits.showAllA11y', { count: total })}
                  onPress={() =>
                    router.push({ pathname: TALENT_CREDITS_ROUTE, params: { id: profile.id } } as never)
                  }
                />
              ) : null}
              {external.map((credit) => (
                <ExternalCreditRow key={credit.id} credit={credit} />
              ))}
            </ListGroup>
          )}
        </ProfileSection>
      );
    }
    default:
      return null;
  }
}
