import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Chip, Input, Stack, Text } from '@/src/design/components';
import { numericInput } from '@/src/lib/numeric-input';
import {
  checkMeasurements,
  MEASUREMENT_RANGES,
  measurementFields,
  measurementsDraft,
  type MeasurementField,
  type MeasurementsErrors,
} from '@/src/lib/profile-field-forms';
import { knowsProfileExtras, valueLabelKey, VALUE_LISTS } from '@/src/lib/value-lists';

import { announceFirstError, ProfileFieldEditorFrame, useProfileFieldEditor } from './ProfileFieldEditor';
import { NUMBER_KEYBOARD } from '@/src/design/number-keyboard';

// =============================================================================
// Measurements (Modeling tab): chest, waist and hips (40–200 cm), and once
// the server stores them (UX phase B3b) inseam (30–130 cm), shoulders
// (20–80 cm) and the top size. An empty box erases its value; every shown
// field goes on each Save. Height, clothing and shoe size keep their editors
// (Edit profile, the hub).
// =============================================================================

const CM_DIGITS = 3;

const FIELD_LABEL_KEYS: Readonly<Record<MeasurementField, string>> = {
  chestCm: 'profile.spec.chest',
  waistCm: 'profile.spec.waist',
  hipsCm: 'profile.spec.hips',
  inseamCm: 'profile.spec.inseam',
  shouldersCm: 'profile.spec.shoulders',
};

export function MeasurementsEditor() {
  const { t } = useTranslation();
  const editor = useProfileFieldEditor(measurementsDraft);
  const [errors, setErrors] = useState<MeasurementsErrors>({});
  const knowsExtras = editor.load.status === 'ready' && knowsProfileExtras(editor.load.profile);
  const fields = measurementFields(knowsExtras);
  const rangeError = (field: MeasurementField) =>
    t('profile.editors.measurements.errors.range', MEASUREMENT_RANGES[field]);

  const onSave = () => {
    if (editor.draft === null) return;
    const checked = checkMeasurements(editor.draft, knowsExtras);
    if (!checked.ok) {
      setErrors(checked.errors);
      announceFirstError(fields.map((field) => (checked.errors[field] ? rangeError(field) : undefined)));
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
          {fields.map((field) => (
            <Input
              key={field}
              label={t(FIELD_LABEL_KEYS[field])}
              helper={t('profile.editors.measurements.helper', MEASUREMENT_RANGES[field])}
              value={draft[field]}
              onChangeText={(value) => {
                editor.setDraft((prev) => ({ ...prev, [field]: numericInput(value, CM_DIGITS) }));
                setErrors((prev) => ({ ...prev, [field]: undefined }));
              }}
              keyboardType={NUMBER_KEYBOARD}
              maxLength={CM_DIGITS}
              error={errors[field] ? rangeError(field) : undefined}
            />
          ))}
          {knowsExtras ? (
            <Stack gap={2}>
              <Text variant="subhead" weight="600" accessibilityRole="header">
                {t('profile.spec.topSize')}
              </Text>
              <Stack direction="row" gap={2} wrap>
                {VALUE_LISTS.clothingSize.map((size) => (
                  <Chip
                    key={size}
                    label={t(valueLabelKey('clothingSize', size))}
                    selected={draft.topSize === size}
                    // A second tap on the chosen size clears it.
                    onPress={() =>
                      editor.setDraft((prev) => ({ ...prev, topSize: prev.topSize === size ? null : size }))
                    }
                  />
                ))}
              </Stack>
            </Stack>
          ) : null}
        </Stack>
      )}
    </ProfileFieldEditorFrame>
  );
}
