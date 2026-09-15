import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Stack, Surface, Tag, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import type { TalentPublicView } from '@/src/shared/dto/talent';
import { skillLabel } from '@/src/shared/taxonomy/skills';

// =============================================================================
// ProfileSections — the prose/detail body below the gallery: About (bio)
// and Craft (categories + skills). Sections with no content don't render
// at all — no empty shells. (Voice samples were dropped from the profile
// by product decision 2026-07-21; the backend still stores/serves them.)
// =============================================================================

export function ProfileSections({ profile }: { profile: TalentPublicView }) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';

  const hasCraft = profile.categories.length > 0 || profile.skills.length > 0;

  return (
    <Stack gap={5} style={{ paddingHorizontal: space[5] }}>
      {profile.bio ? (
        <Section title={t('profile.sections.about', { defaultValue: 'About' })}>
          <Surface padding={4} radiusKey="lg" variant="outlined">
            <Text variant="body" tone="primary">
              {profile.bio}
            </Text>
          </Surface>
        </Section>
      ) : null}

      {hasCraft ? (
        <Section title={t('profile.sections.craft', { defaultValue: 'Craft' })}>
          <Stack gap={3}>
            {profile.categories.length > 0 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                {profile.categories.map((category) => (
                  <Tag
                    key={category}
                    label={t(`projects.role.categoryOptions.${category}`, {
                      defaultValue: category,
                    })}
                    tone="accent"
                    size="md"
                  />
                ))}
              </View>
            ) : null}
            {profile.skills.length > 0 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                {profile.skills.map((skill) => (
                  // T-08: the stored value IS the Arabic label — it is the
                  // canonical form — so an English profile listed 40 raw
                  // Arabic strings. `skillLabel` maps the known vocabulary
                  // and passes legacy free text through as stored.
                  <Tag
                    key={skill}
                    label={skillLabel(skill, lang)}
                    tone="neutral"
                    size="sm"
                  />
                ))}
              </View>
            ) : null}
          </Stack>
        </Section>
      ) : null}

    </Stack>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Stack gap={2}>
      <Text
        variant="caption"
        tone="tertiary"
        weight="600"
        style={{ letterSpacing: 0.8 }}
      >
        {title.toUpperCase()}
      </Text>
      {children}
    </Stack>
  );
}
