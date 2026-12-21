import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Chip, Stack, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { toLocaleChoice } from '@/src/i18n/direction';
import { notOpenToDraft, notOpenToPatch, toggleNotOpenTo } from '@/src/lib/profile-field-forms';
import { isNotOpenToChip, NOT_OPEN_TO_CHIPS } from '@/src/shared/taxonomy/profile';
import { notOpenToLabel } from '@/src/screens/talent-profile/profile-words';

import { ProfileFieldEditorFrame, useProfileFieldEditor } from './ProfileFieldEditor';

// =============================================================================
// Not open to (Commercial tab): the six canonical chips (shared taxonomy,
// stored in Arabic, shown in English in English). Saving with none picked is
// the answer "open to all of it" ([]), and still counts for readiness.
// =============================================================================

export function NotOpenToEditor() {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const editor = useProfileFieldEditor((profile) => notOpenToDraft(profile.notOpenTo));

  const onSave = () => {
    if (editor.draft === null) return;
    void editor.save(notOpenToPatch(editor.draft));
  };

  return (
    <ProfileFieldEditorFrame
      title={t('profile.sections.notOpenTo')}
      editor={editor}
      onSave={onSave}
      intro={t('profile.editors.notOpenTo.intro')}
    >
      {(picked) => (
        <Stack gap={3}>
          <View style={styles.chips} accessibilityRole="list">
            {NOT_OPEN_TO_CHIPS.map((chip) => (
              <Chip
                key={chip}
                label={notOpenToLabel(chip, lang)}
                selected={picked.includes(chip)}
                onPress={() => editor.setDraft((prev) => toggleNotOpenTo(prev, chip))}
              />
            ))}
          </View>
          <Text variant="footnote" tone="secondary" accessibilityLiveRegion="polite">
            {/* Only the chips shown count; values from a newer server ride along unseen. */}
            {knownCount(picked) === 0
              ? t('profile.notOpenTo.none')
              : t('profile.editors.notOpenTo.count', { n: knownCount(picked) })}
          </Text>
        </Stack>
      )}
    </ProfileFieldEditorFrame>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});

function knownCount(picked: readonly string[]): number {
  return picked.filter(isNotOpenToChip).length;
}
