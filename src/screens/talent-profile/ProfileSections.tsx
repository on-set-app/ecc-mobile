import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Stack, Surface, Tag, Text, VoiceSamplePlayer } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import type { TalentPublicView } from '@/src/shared/dto/talent';

// =============================================================================
// ProfileSections — the prose/detail body below the gallery: About (bio),
// Craft (categories + skills), Voice (tap-to-play samples per dialect).
// Sections with no content don't render at all — no empty shells.
// =============================================================================

export function ProfileSections({ profile }: { profile: TalentPublicView }) {
  const { t } = useTranslation();

  const hasCraft = profile.categories.length > 0 || profile.skills.length > 0;

  return (
    <Stack gap={5} style={{ paddingHorizontal: space[5] }}>
      {profile.bio ? (
        <Section title={t('profile.sections.about', { defaultValue: 'About' })}>
          <Surface padding={4} radiusKey="lg" variant="solid">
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
                  <Tag key={skill} label={skill} tone="neutral" size="sm" />
                ))}
              </View>
            ) : null}
          </Stack>
        </Section>
      ) : null}

      {profile.voiceSamples.length > 0 ? (
        <Section title={t('profile.sections.voice', { defaultValue: 'Voice' })}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
            {profile.voiceSamples.map((sample) => (
              <VoiceSamplePlayer
                key={sample.dialect}
                url={sample.url}
                label={t(`wizard.skills.dialects.${sample.dialect}`, {
                  defaultValue: sample.dialect,
                })}
                durationMs={sample.durationMs}
              />
            ))}
          </View>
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
