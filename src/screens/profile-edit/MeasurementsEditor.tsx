import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Input, Stack } from '@/src/design/components';
import { numericInput } from '@/src/lib/numeric-input';
import {
  checkMeasurements,
  MEASUREMENT_FIELDS,
  measurementsDraft,
  type MeasurementField,
  type MeasurementsErrors,
} from '@/src/lib/profile-field-forms';
import { BODY_MEASUREMENT_MAX_CM, BODY_MEASUREMENT_MIN_CM } from '@/src/shared/dto/talent';

import { announceFirstError, ProfileFieldEditorFrame, useProfileFieldEditor } from './ProfileFieldEditor';

// =============================================================================
// Measurements (Modeling tab): chest, waist and hips in cm, 40–200 each. An
// empty box erases its value; all three go on every Save. Height, clothing
// and shoe size keep their editors (Edit profile, the hub).
// =============================================================================

const CM_DIGITS = 3;

const FIELD_LABEL_KEYS: Readonly<Record<MeasurementField, string>> = {
  chestCm: 'profile.spec.chest',
  waistCm: 'profile.spec.waist',
  hipsCm: 'profile.spec.hips',
};

export function MeasurementsEditor() {
  const { t } = useTranslation();
  const editor = useProfileFieldEditor(measurementsDraft);
  const [errors, setErrors] = useState<MeasurementsErrors>({});
  const rangeError = t('profile.editors.measurements.errors.range', {
    min: BODY_MEASUREMENT_MIN_CM,
    max: BODY_MEASUREMENT_MAX_CM,
  });

  const onSave = () => {
    if (editor.draft === null) return;
    const checked = checkMeasurements(editor.draft);
    if (!checked.ok) {
      setErrors(checked.errors);
      announceFirstError(MEASUREMENT_FIELDS.map((field) => (checked.errors[field] ? rangeError : undefined)));
      return;
    }
    void editor.save(checked.patch);
  };

  return (
    <ProfileFieldEditorFrame
      title={t('profile.sections.measurements')}
      editor={editor}
      onSave={onSave}
      intro={t('profile.editors.measurements.intro')}
    >
      {(draft) => (
        <Stack gap={4}>
          {MEASUREMENT_FIELDS.map((field) => (
            <Input
              key={field}
              label={t(FIELD_LABEL_KEYS[field])}
              helper={t('profile.editors.measurements.helper', {
                min: BODY_MEASUREMENT_MIN_CM,
                max: BODY_MEASUREMENT_MAX_CM,
              })}
              value={draft[field]}
              onChangeText={(value) => {
                editor.setDraft((prev) => ({ ...prev, [field]: numericInput(value, CM_DIGITS) }));
                setErrors((prev) => ({ ...prev, [field]: undefined }));
              }}
              keyboardType="number-pad"
              maxLength={CM_DIGITS}
              error={errors[field] ? rangeError : undefined}
            />
          ))}
        </Stack>
      )}
    </ProfileFieldEditorFrame>
  );
}
