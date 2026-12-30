import { Redirect, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Chip, SearchField, Stack, Text } from '@/src/design/components';
import { CheckGlyph } from '@/src/design/icons/glyphs';
import { space } from '@/src/design/tokens';
import { PROFILE_SKILLS_LANGUAGES_ROUTE, PROFILE_SKILLS_PICKER_LINK } from '@/src/lib/profile-edit-routes';
import { safeBack } from '@/src/lib/safe-back';
import { normalizeSkillPicks } from '@/src/lib/skill-picks';
import { SettingsPage } from '@/src/screens/settings/SettingsPage';
import { SkillsAccordion } from '@/src/screens/skills/SkillsAccordion';
import { TALENT_SKILLS_DETAILED_MAX } from '@/src/shared/dto/talent';
import { skillLabelFromIndex } from '@/src/shared/taxonomy/skill-taxonomy';
import { skillsDraft, useSkillsDraft } from '@/src/store/skills-draft';
import { useSkillTaxonomy } from '@/src/store/skill-taxonomy';

// =============================================================================
// SkillsPage — the talent's skills, a page pushed from Skills & languages.
// -----------------------------------------------------------------------------
// Top to bottom, all in the page's one scroll (no box scrolling inside it):
//   1. the shared search field, in the page flow;
//   2. "Your skills": the picks as chips, a tap on one removes it (hidden
//      while a query is typed, so the matches sit right under the field);
//   3. the skill groups (SkillsAccordion), or the matches while searching.
// The keyboard is the shared one (SettingsPage's KeyboardScrollView).
//
// The picks are the draft of Skills & languages (src/lib/skills-draft.ts):
// this page writes nothing to the server. The Save on Skills & languages
// sends them with the languages and dialects and keeps the cap (40) and the
// level checks; the 41st tick is refused here with the same warning as
// before. Opened with no Skills & languages under it (a stale link), it
// opens Skills & languages, which opens this page over it.
// =============================================================================

export function SkillsPage() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const router = useRouter();
  const draft = useSkillsDraft();
  const { index, levels } = useSkillTaxonomy();
  const [query, setQuery] = useState('');

  const picks = useMemo(
    () => (draft === null ? [] : normalizeSkillPicks([...draft], index, levels)),
    [draft, index, levels],
  );

  if (draft === null) return <Redirect href={PROFILE_SKILLS_PICKER_LINK as never} />;

  const onBack = () => safeBack(router, PROFILE_SKILLS_LANGUAGES_ROUTE);

  return (
    <SettingsPage
      title={t('profile.skills.title')}
      backFallback={PROFILE_SKILLS_LANGUAGES_ROUTE}
      scrollProps={{ keyboardShouldPersistTaps: 'handled' }}
      items={[
        {
          type: 'button',
          label: t('common.done'),
          sf: 'checkmark',
          glyph: (color) => <CheckGlyph size={20} color={color} />,
          onPress: onBack,
        },
      ]}
    >
      <SearchField
        value={query}
        onChangeText={setQuery}
        placeholder={t('skillPicker.searchPlaceholder')}
        clearLabel={t('skillPicker.searchClear')}
        returnKeyType="search"
        autoCorrect={false}
      />

      {/* While a query is typed the matches come first (their ticks show
          what is picked), so the list stays in view above the keyboard. */}
      {query.trim().length > 0 ? null : (
        <Stack gap={3}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space[3] }}>
            <Text variant="headline" accessibilityRole="header">
              {t('profile.skills.picked')}
            </Text>
            <Text variant="footnote" tone="secondary" tabular accessibilityLiveRegion="polite">
              {t('profile.skills.pickedCount', { picked: picks.length, max: TALENT_SKILLS_DETAILED_MAX })}
            </Text>
          </View>
          {picks.length === 0 ? (
            <Text variant="callout" tone="secondary">
              {t('profile.skills.none')}
            </Text>
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
              {picks.map((pick) => {
                const label = skillLabelFromIndex(index, pick.skill, lang);
                return (
                  <Chip
                    key={pick.skill}
                    label={label}
                    selected
                    removable
                    accessibilityLabel={t('profile.skills.removeA11y', { skill: label })}
                    onPress={() => skillsDraft.set(picks.filter((p) => p.skill !== pick.skill))}
                  />
                );
              })}
            </View>
          )}
          <Text variant="footnote" tone="secondary">
            {t('profile.skills.saveNote')}
          </Text>
        </Stack>
      )}

      <SkillsAccordion mode="adult" value={picks} onChange={(next) => skillsDraft.set(next)} query={query} />
    </SettingsPage>
  );
}
