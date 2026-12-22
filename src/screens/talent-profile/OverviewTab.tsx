import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import { Disclosure, ListGroup, ListRow, Section, Text } from '@/src/design/components';
import { SocialIcon } from '@/src/design/icons/social-icons';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { toLocaleChoice } from '@/src/i18n/direction';
import { isolate } from '@/src/lib/bidi';
import { sortDialects } from '@/src/lib/dialect-sections';
import {
  appearanceRows,
  availabilityRows,
  experienceRows,
  introVideoOf,
  ProfileSections,
  stageNameOf,
  trustRows,
  voiceSampleOf,
  type ProfileBookInput,
  type ProfileSection as SectionId,
} from '@/src/lib/profile-view-model';
import { displaySkill, skillLevelLabel } from '@/src/lib/skill-labels';
import { socialUrlToHandle } from '@/src/lib/social-links';
import type { TalentPublicView } from '@/src/shared/dto/talent';
import { languageLabel } from '@/src/shared/taxonomy/languages';
import { useSkillTaxonomy } from '@/src/store/skill-taxonomy';

import { TagList, VideoTile } from './ProfileBlocks';
import { appearanceRowWords, availabilityRowWords, experienceRowWords, trustRowWords } from './profile-words';
import { VoiceSamplePlayer } from './VoiceSampleCard';

// =============================================================================
// Overview tab — the same for the owner, a producer and the preview:
//   "Meet <first name>." with the introduction video (16:9), About me as a
//   paragraph, the Languages & dialects panel (the voice sample inside it),
//   Skills as outlined tags, then the accordions: Appearance, Availability &
//   travel, Professional experience, Reviews & trust, Portfolio & links.
// The B9 rows (nationality, facial hair, remote work, schedule, experience
// per field) join their accordions only when answered.
// Each block shows only with something in it, and an accordion only its
// rows with data (tabSections and the row helpers decide). Selected work
// has no data in the API yet, so it never shows.
// =============================================================================

const PART_SEPARATOR = ' · ';

interface Props {
  readonly profile: TalentPublicView;
  readonly input: ProfileBookInput;
  readonly sections: readonly SectionId[];
  /** Plays a video in the full-screen media viewer (index into `media`). */
  readonly onOpenMedia: (mediaIndex: number) => void;
}

/** "Omar" of "Omar Hassan", for "Meet Omar." */
function firstName(displayName: string): string {
  return displayName.trim().split(/\s+/)[0] ?? displayName;
}

/** P-04: a bio written in English inside the Arabic UI stays left-aligned. */
function startsLatin(text: string): boolean {
  return /^[^\p{L}]*\p{Script=Latin}/u.test(text);
}

export function OverviewTab({ profile, input, sections, onOpenMedia }: Props) {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const theme = useTheme(lang);
  const skillTaxonomy = useSkillTaxonomy();

  const render = (section: SectionId) => {
    switch (section) {
      case ProfileSections.IntroVideo: {
        const intro = introVideoOf(input);
        if (!intro) return null;
        return (
          <Section key={section} title={t('profile.book.meet', { name: isolate(firstName(profile.displayName)) })}>
            <VideoTile
              posterUrl={intro.thumbUrl}
              title={t('profile.book.introVideo')}
              durationMs={intro.durationMs}
              onOpen={() => {
                const index = profile.media.findIndex((m) => m.id === intro.id);
                if (index >= 0) onOpenMedia(index);
              }}
            />
          </Section>
        );
      }
      case ProfileSections.About:
        return (
          <Section key={section} title={t('profile.book.about')}>
            {/* A bio typed in English inside the Arabic UI keeps its own direction. */}
            <Text variant="body" tone="secondary" align={startsLatin(profile.bio ?? '') ? 'left' : undefined}>
              {profile.bio}
            </Text>
          </Section>
        );
      case ProfileSections.Languages: {
        const sample = voiceSampleOf(input);
        // Picker order (Egyptian, Arabic, Other), not tap order.
        const dialects = sortDialects(profile.dialects);
        return (
          <ListGroup key={section} title={t('profile.book.languages')}>
            {profile.languages.map((language) => (
              <ListRow
                key={`l-${language}`}
                kind="fact"
                title={t('profile.book.language')}
                value={languageLabel(language, lang)}
              />
            ))}
            {dialects.map((dialect) => (
              <ListRow
                key={`d-${dialect}`}
                kind="fact"
                title={t('profile.book.dialect')}
                value={t(`wizard.skills.dialects.${dialect}`)}
              />
            ))}
            {sample ? (
              <View key="voice" style={{ paddingHorizontal: space[3] + 2, paddingVertical: space[3] }}>
                <VoiceSamplePlayer key={sample.id} asset={sample} />
              </View>
            ) : null}
          </ListGroup>
        );
      }
      case ProfileSections.Skills: {
        // Structured picks carry levels; legacy rows only have bare `skills`.
        const labels =
          profile.skillsDetailed.length > 0
            ? profile.skillsDetailed.map((pick) =>
                [
                  displaySkill(skillTaxonomy, pick.skill, lang),
                  skillLevelLabel(skillTaxonomy, pick.skill, pick.level, lang),
                ]
                  .filter(Boolean)
                  .join(PART_SEPARATOR),
              )
            : profile.skills.map((skill) => displaySkill(skillTaxonomy, skill, lang));
        return (
          <Section key={section} title={t('profile.book.skills')}>
            <TagList labels={labels} />
          </Section>
        );
      }
      case ProfileSections.Appearance:
        return (
          <Disclosure key={section} title={t('profile.book.appearance')}>
            {appearanceRows(input).map((row) => {
              const words = appearanceRowWords(t, row, lang);
              return <ListRow key={row.key} kind="fact" title={words.title} value={words.value} />;
            })}
          </Disclosure>
        );
      case ProfileSections.Availability:
        return (
          <Disclosure key={section} title={t('profile.book.availability')}>
            {availabilityRows(input).map((row) => {
              const words = availabilityRowWords(t, row, lang);
              return <ListRow key={row.key} kind="fact" title={words.title} value={words.value} />;
            })}
          </Disclosure>
        );
      case ProfileSections.Experience:
        return (
          <Disclosure key={section} title={t('profile.book.experience')}>
            {experienceRows(input).map((row) => {
              const words = experienceRowWords(t, row);
              return <ListRow key={row.key} kind="fact" title={words.title} value={words.value} />;
            })}
          </Disclosure>
        );
      case ProfileSections.Reviews:
        return (
          <Disclosure key={section} title={t('profile.book.reviews')}>
            {trustRows(input).map((row) => {
              const words = trustRowWords(t, row, lang);
              return <ListRow key={row.key} kind="fact" title={words.title} value={words.value} />;
            })}
          </Disclosure>
        );
      case ProfileSections.Links: {
        const stage = stageNameOf(profile);
        return (
          <Disclosure key={section} title={t('profile.book.links')}>
            {[
              ...(stage !== null
                ? [<ListRow key="stage" kind="fact" title={t('profile.book.stageName')} value={stage} />]
                : []),
              ...profile.socialLinks.map((link) => {
                const platform = t(`profile.social.platform.${link.platform}`, { defaultValue: link.platform });
                return (
                  <ListRow
                    key={link.platform}
                    leading={<SocialIcon platform={link.platform} size={20} color={theme.text.secondary} />}
                    title={platform}
                    value={socialUrlToHandle(link)}
                    accessibilityLabel={t('profile.social.openA11y', { platform })}
                    onPress={() => {
                      void Linking.openURL(link.url).catch(() => undefined);
                    }}
                  />
                );
              }),
            ]}
          </Disclosure>
        );
      }
      default:
        return null;
    }
  };

  return <View style={{ gap: space[6] }}>{sections.map(render)}</View>;
}
