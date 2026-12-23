import { useTranslation } from 'react-i18next';

import { Input, Stack } from '@/src/design/components';
import type { FieldErrorMap } from '@/src/lib/form-errors';
import { LOCATION_PICK_MODES, toLocationValue } from '@/src/lib/location-search';
import { offeredValues, valueLabelKey } from '@/src/lib/value-lists';
import { LocationField } from '@/src/screens/location/LocationField';

import { EnumChipRow } from '../ChoiceFields';
import { ProfilePageFrame, useProfilePage } from '../useProfilePage';
import { SubEditorRows } from './SubEditorRows';

// =============================================================================
// Basics: the name producers see, gender and governorate; the playing age
// opens its own editor. One Save for the page.
// =============================================================================

const FIELDS = ['displayName'] as const;
type Field = (typeof FIELDS)[number];

const DISPLAY_NAME_MIN = 2;

export function BasicsPage() {
  const { t } = useTranslation();
  const api = useProfilePage<Field>('basics', {
    errorFields: FIELDS,
    valuesOf: (form) => ({ displayName: form.displayName }),
    check: (form): FieldErrorMap<Field> =>
      form.displayName.trim().length < DISPLAY_NAME_MIN
        ? { displayName: t('validation.displayName.tooShort', { min: DISPLAY_NAME_MIN }) }
        : {},
  });
  const { formErrors, setForm } = api;

  return (
    <ProfilePageFrame api={api}>
      {(form, profile, server) => (
        <>
          <SubEditorRows page="basics" profile={profile} server={server} />
          <Stack gap={5}>
            <Input
              label={t('wizard.basics.displayName')}
              value={form.displayName}
              onChangeText={(v) => setForm((p) => ({ ...p, displayName: v }))}
              ref={formErrors.inputRef('displayName')}
              onBlur={() => formErrors.blur('displayName')}
              error={formErrors.errorFor('displayName')}
              placeholder={t('wizard.basics.displayNamePlaceholder')}
              autoCapitalize="words"
              returnKeyType="done"
            />
            <EnumChipRow
              label={t('wizard.basics.gender')}
              values={offeredValues('gender', server.newValueLists)}
              value={form.gender}
              onSelect={(g) => setForm((p) => ({ ...p, gender: g }))}
              labelFor={(g) => t(valueLabelKey('gender', g))}
            />
            {/* The searchable sheet, not 27 chips. */}
            <LocationField
              mode={LOCATION_PICK_MODES.GOVERNORATE}
              label={t('wizard.location.governorate')}
              value={toLocationValue(form.governorate, null)}
              onChange={(picked) => setForm((p) => ({ ...p, governorate: picked.governorate }))}
            />
          </Stack>
        </>
      )}
    </ProfilePageFrame>
  );
}
