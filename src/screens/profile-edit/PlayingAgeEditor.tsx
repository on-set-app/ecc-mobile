import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button, Input, Stack } from '@/src/design/components';
import { numericInput } from '@/src/lib/numeric-input';
import {
  checkPlayingAge,
  playingAgeDraft,
  type PlayingAgeDraft,
  type PlayingAgeError,
  type PlayingAgeErrors,
} from '@/src/lib/profile-field-forms';
import { PLAYING_AGE_MAX, PLAYING_AGE_MIN } from '@/src/shared/dto/talent';

import { announceFirstError, ProfileFieldEditorFrame, useProfileFieldEditor } from './ProfileFieldEditor';
import { NUMBER_KEYBOARD } from '@/src/design/number-keyboard';

// =============================================================================
// Playing age (Acting tab): the youngest and oldest age the talent can play,
// 13–99, both or neither (src/lib/profile-field-forms.ts). Clearing both
// erases the pair (both null).
// =============================================================================

const AGE_DIGITS = 2;

export function PlayingAgeEditor() {
  const { t } = useTranslation();
  const editor = useProfileFieldEditor(playingAgeDraft);
  const [errors, setErrors] = useState<PlayingAgeErrors>({});

  const errorText = (error: PlayingAgeError | undefined): string | undefined => {
    switch (error) {
      case 'pair':
        return t('profile.editors.playingAge.errors.pair');
      case 'order':
        return t('profile.editors.playingAge.errors.order');
      case 'range':
        return t('profile.editors.playingAge.errors.range', { min: PLAYING_AGE_MIN, max: PLAYING_AGE_MAX });
      default:
        return undefined;
    }
  };

  const setField = (field: keyof PlayingAgeDraft, value: string) => {
    editor.setDraft((prev) => ({ ...prev, [field]: numericInput(value, AGE_DIGITS) }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const onSave = () => {
    if (editor.draft === null) return;
    const checked = checkPlayingAge(editor.draft);
    if (!checked.ok) {
      setErrors(checked.errors);
      announceFirstError([errorText(checked.errors.min), errorText(checked.errors.max)]);
      return;
    }
    void editor.save(checked.patch);
  };

  return (
    <ProfileFieldEditorFrame
      title={t('profile.sections.playingAge')}
      editor={editor}
      onSave={onSave}
      intro={t('profile.editors.playingAge.intro')}
    >
      {(draft) => (
        <Stack gap={4}>
          <Input
            label={t('profile.editors.playingAge.min')}
            helper={t('profile.editors.playingAge.helper', { min: PLAYING_AGE_MIN, max: PLAYING_AGE_MAX })}
            value={draft.min}
            onChangeText={(value) => setField('min', value)}
            keyboardType={NUMBER_KEYBOARD}
            maxLength={AGE_DIGITS}
            error={errorText(errors.min)}
          />
          <Input
            label={t('profile.editors.playingAge.max')}
            value={draft.max}
            onChangeText={(value) => setField('max', value)}
            keyboardType={NUMBER_KEYBOARD}
            maxLength={AGE_DIGITS}
            error={errorText(errors.max)}
          />
          {draft.min !== '' || draft.max !== '' ? (
            <Button
              label={t('profile.editors.playingAge.clear')}
              variant="ghost"
              size="md"
              onPress={() => {
                editor.setDraft(() => ({ min: '', max: '' }));
                setErrors({});
              }}
            />
          ) : null}
        </Stack>
      )}
    </ProfileFieldEditorFrame>
  );
}
