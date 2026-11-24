import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ListGroup, ListRow, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import type { TalentPublicView } from '@/src/shared/dto/talent';
import { joinList } from '@/src/lib/date-format';
import { sortDialects } from '@/src/lib/dialect-sections';
import { languageLabel } from '@/src/shared/taxonomy/languages';

import { displaySkill, skillLevelLabel } from './profile-lines';

// =============================================================================
// ProfileSections — the reading body of the comp card: About (bio as plain
// reading text, no box), then Skills and Languages as inset list rows —
// "Horse riding · Advanced" with the level trailing. DESIGN.md: fact rows
// and skills are text; chips only where they are tappable filters.
// Sections with no content don't render at all.
// =============================================================================

export function ProfileSections({ profile }: { profile: TalentPublicView }) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';

  // Structured picks carry levels; legacy rows only have bare `skills`.
  const skills =
    profile.skillsDetailed.length > 0
      ? profile.skillsDetailed.map((pick) => ({ skill: pick.skill, level: pick.level }))
      : profile.skills.map((skill) => ({ skill, level: undefined as string | undefined }));

  return (
    <View style={{ gap: space[8] }}>
      {profile.bio ? (
        <Section title={t('profile.sections.about')} prose>
          {/* A bio typed in English inside the Arabic UI keeps its own
              direction; the reading face is `body`. */}
          <Text variant="body" align={startsLatin(profile.bio) ? 'left' : undefined}>
            {profile.bio}
          </Text>
        </Section>
      ) : null}

      {skills.length > 0 ? (
        <ListGroup header={t('profile.sections.skills')}>
          {skills.map(({ skill, level }) => (
            // T-08: the stored value IS the Arabic label; `skillLabel` maps
            // the known vocabulary and passes legacy free text through.
            <ListRow
              key={skill}
              kind="fact"
              title={displaySkill(skill, lang)}
              value={skillLevelLabel(skill, level, lang)}
            />
          ))}
        </ListGroup>
      ) : null}

      {profile.languages.length > 0 || profile.dialects.length > 0 ? (
        <ListGroup header={t('profile.sections.languages')}>
          {profile.languages.map((language) => (
            <ListRow key={language} kind="fact" title={languageLabel(language, lang)} />
          ))}
          {profile.dialects.length > 0 ? (
            <ListRow
              key="dialects"
              kind="fact"
              title={t('profile.stats.dialects')}
              value={joinList(
                // Picker order (Egyptian, Arabic, Other), not tap order.
                sortDialects(profile.dialects).map((d) => t(`wizard.skills.dialects.${d}`)),
                lang,
              )}
            />
          ) : null}
        </ListGroup>
      ) : null}
    </View>
  );
}

/** P-04: a bio written in English inside the Arabic UI stays left-aligned. */
function startsLatin(text: string): boolean {
  return /^[^\p{L}]*\p{Script=Latin}/u.test(text);
}

/**
 * A content section. `prose` (About) gets a headline title; every other
 * section sits beside inset grouped lists, so it uses the same header as
 * ListGroup (footnote, secondary, 16 inset) — never both styles for
 * sibling sections (HIG audit #7).
 */
export function Section({
  title,
  trailing,
  prose = false,
  children,
}: {
  title: string;
  trailing?: ReactNode;
  prose?: boolean;
  children: ReactNode;
}) {
  return (
    <View style={{ gap: prose ? space[3] : space[2] }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[3],
          paddingHorizontal: prose ? 0 : space[4],
        }}
      >
        <Text
          variant={prose ? 'headline' : 'footnote'}
          tone={prose ? 'primary' : 'secondary'}
          accessibilityRole="header"
          style={{ flex: 1 }}
        >
          {title}
        </Text>
        {trailing}
      </View>
      {children}
    </View>
  );
}
