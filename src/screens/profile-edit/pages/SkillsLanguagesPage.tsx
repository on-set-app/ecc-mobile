import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Chip, ListGroup, ListRow, Section } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { toggleDialect } from '@/src/lib/dialect-sections';
import { PROFILE_SKILLS_ROUTE } from '@/src/lib/profile-edit-routes';
import { DIALECT_LABEL_FAMILIES, DialectChecklist } from '@/src/screens/dialects/DialectChecklist';
import type { Dialect } from '@/src/shared/enums';
import { languageLabel, TALENT_LANGUAGES } from '@/src/shared/taxonomy/languages';

import { ProfilePageFrame, useProfilePage } from '../useProfilePage';

// =============================================================================
// Skills & languages: the skills (picked on the Skills page, which edits
// this page's draft), the languages and the dialects. One Save for the page
// sends the picks with the rest. `?open=skills` (the "Add your skills"
// reminder) opens the Skills page over it once the page is ready.
// =============================================================================

const NO_FIELDS = [] as const;

export function SkillsLanguagesPage() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const router = useRouter();
  const { open } = useLocalSearchParams<{ open?: string }>();
  const api = useProfilePage<never>('skills', {
    errorFields: NO_FIELDS,
    valuesOf: () => ({}) as Record<never, unknown>,
    skillsDraft: true,
  });
  const { setForm } = api;

  const ready = api.status === 'ready';
  const opened = useRef(false);
  useEffect(() => {
    if (!ready || opened.current || open !== 'skills') return;
    opened.current = true;
    router.push(PROFILE_SKILLS_ROUTE as never);
  }, [ready, open, router]);

  return (
    <ProfilePageFrame api={api}>
      {(form) => {
        const dialects: ReadonlySet<Dialect> = new Set(form.dialects);
        return (
          <>
            <ListGroup>
              <ListRow
                title={t('wizard.craft.skillsLabel')}
                value={String(form.skillsDetailed.length)}
                accessibilityLabel={`${t('wizard.craft.skillsLabel')}, ${t('funnel.skills.count', {
                  count: form.skillsDetailed.length,
                })}`}
                onPress={() => router.push(PROFILE_SKILLS_ROUTE as never)}
              />
            </ListGroup>
            <Section title={t('profile.stats.languages')}>
              <View style={styles.chipWrap}>
                {TALENT_LANGUAGES.map((l) => {
                  const selected = form.languages.includes(l);
                  return (
                    <Chip
                      key={l}
                      label={languageLabel(l, lang)}
                      selected={selected}
                      size="sm"
                      onPress={() =>
                        setForm((p) => ({
                          ...p,
                          languages: selected ? p.languages.filter((x) => x !== l) : [...p.languages, l],
                        }))
                      }
                    />
                  );
                })}
              </View>
            </Section>
            {/* Egyptian, Arabic, then Other; no cap on a talent's own list. */}
            <Section title={t('wizard.craft.dialectsLabel')}>
              <DialectChecklist
                labelFamily={DIALECT_LABEL_FAMILIES.TALENT}
                appearance="plain"
                selected={dialects}
                onToggle={(d) => setForm((p) => ({ ...p, dialects: [...toggleDialect(p.dialects, d)] }))}
              />
            </Section>
          </>
        );
      }}
    </ProfilePageFrame>
  );
}

const styles = StyleSheet.create({
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});
