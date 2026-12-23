import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ListGroup, ListRow, Section } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { toLocaleChoice } from '@/src/i18n/direction';
import { numberRange } from '@/src/lib/bidi';
import {
  actingPreferences,
  otherVideos,
  playingAgeRange,
  ProfileSections,
  showreelOf,
  trainingParts,
  type ProfileBookInput,
  type ProfileSection as SectionId,
} from '@/src/lib/profile-view-model';
import { CREDITS_PREVIEW_LIMIT, CreditRow } from '@/src/screens/CreditRow';
import type { CreditView } from '@/src/shared/dto/credits';
import type { TalentPublicView } from '@/src/shared/dto/talent';

import { ExternalCreditRow } from './ExternalCreditRow';
import { TwoAcross, VideoTile } from './ProfileBlocks';
import { TALENT_CREDITS_ROUTE } from './profile-routes';
import { designValueLabel, designValuesLabel } from './profile-words';

// =============================================================================
// Acting tab, in the design's panels, with what the API has:
//   Film & TV      the showreel as a 16:9 tile (plays in the reel viewer);
//   a facts panel  Specialization, Playing age, Experience, Genres,
//                  Training and Role preferences (the answered ones);
//   Performance samples  the talent's other videos, two across;
//   Acting credits the ON-SET work (tagged), then the self-reported work,
//                  each with its format and billing when given (B9).
// =============================================================================

const TRAINING_SEPARATOR = ' · ';

interface Props {
  readonly profile: TalentPublicView;
  readonly input: ProfileBookInput;
  readonly sections: readonly SectionId[];
  readonly credits?: { readonly items: readonly CreditView[]; readonly total: number };
  /** Plays a video in the full-screen media viewer (index into `media`). */
  readonly onOpenMedia: (mediaIndex: number) => void;
  readonly onOpenShowreel: () => void;
}

export function ActingTab({ profile, input, sections, credits, onOpenMedia, onOpenShowreel }: Props) {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const router = useRouter();

  const render = (section: SectionId) => {
    switch (section) {
      case ProfileSections.Showreel: {
        const showreel = showreelOf(input);
        if (!showreel) return null;
        return (
          <Section key={section} title={t('profile.book.filmTv')}>
            <VideoTile
              posterUrl={showreel.thumbUrl}
              title={t('profile.book.actingShowreel')}
              durationMs={showreel.durationMs}
              onOpen={onOpenShowreel}
            />
          </Section>
        );
      }
      case ProfileSections.ActingFacts: {
        const range = playingAgeRange(input);
        const training = (input.training ?? []).map((entry) => trainingParts(entry).join(TRAINING_SEPARATOR));
        const acting = actingPreferences(input);
        return (
          <ListGroup key={section}>
            {acting.specializations.length > 0 ? (
              <ListRow
                key="specialization"
                kind="fact"
                title={t('profileFields.rows.specialization')}
                value={designValuesLabel(t, 'specialization', acting.specializations, lang)}
              />
            ) : null}
            {range ? (
              <ListRow
                key="playingAge"
                kind="fact"
                title={t('profile.stats.playingAge')}
                value={numberRange(range.min, range.max)}
                accessibilityLabel={t('profile.stats.playingAgeA11y', { min: range.min, max: range.max })}
              />
            ) : null}
            {acting.experience !== null ? (
              <ListRow
                key="experience"
                kind="fact"
                title={t('profileFields.rows.experience')}
                value={designValueLabel(t, 'experienceLevel', acting.experience)}
              />
            ) : null}
            {acting.genres.length > 0 ? (
              <ListRow
                key="genres"
                kind="fact"
                title={t('profileFields.rows.genres')}
                value={designValuesLabel(t, 'actingGenre', acting.genres, lang)}
              />
            ) : null}
            {training.length > 0 ? (
              // One row, one line per course.
              <ListRow key="training" kind="fact" title={t('profile.book.training')} value={training.join('\n')} />
            ) : null}
            {acting.rolePreferences.length > 0 ? (
              <ListRow
                key="rolePreferences"
                kind="fact"
                title={t('profileFields.rows.rolePreferences')}
                value={designValuesLabel(t, 'rolePreference', acting.rolePreferences, lang)}
              />
            ) : null}
          </ListGroup>
        );
      }
      case ProfileSections.PerformanceSamples:
        return (
          <Section key={section} title={t('profile.book.performanceSamples')}>
            <TwoAcross>
              {otherVideos(input).map((video, index) => (
                <VideoTile
                  key={video.id}
                  compact
                  posterUrl={video.posterUrl}
                  title={t('profile.book.sampleN', { n: index + 1 })}
                  durationMs={video.durationMs}
                  onOpen={() => onOpenMedia(video.mediaIndex)}
                />
              ))}
            </TwoAcross>
          </Section>
        );
      case ProfileSections.Credits: {
        const onSet = credits?.items ?? [];
        const total = credits?.total ?? 0;
        return (
          <ListGroup
            key={section}
            title={t('profile.book.actingCredits')}
            footer={profile.externalCredits.length > 0 ? t('profile.external.footer') : undefined}
          >
            {onSet.slice(0, CREDITS_PREVIEW_LIMIT).map((credit) => (
              <CreditRow key={credit.bookingId} credit={credit} tagged />
            ))}
            {total > CREDITS_PREVIEW_LIMIT ? (
              <ListRow
                key="all"
                title={t('profile.credits.showAll', { count: total })}
                tone="accent"
                accessibilityLabel={t('profile.credits.showAllA11y', { count: total })}
                onPress={() => router.push({ pathname: TALENT_CREDITS_ROUTE, params: { id: profile.id } } as never)}
              />
            ) : null}
            {profile.externalCredits.map((credit) => (
              <ExternalCreditRow key={credit.id} credit={credit} />
            ))}
          </ListGroup>
        );
      }
      default:
        return null;
    }
  };

  return <View style={{ gap: space[6] }}>{sections.map(render)}</View>;
}
