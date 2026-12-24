import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Input, Notice, Section, Stack } from '@/src/design/components';
import type { FieldErrorMap } from '@/src/lib/form-errors';
import { numericInput } from '@/src/lib/numeric-input';
import { SHOE_SIZE_MAX, SHOE_SIZE_MIN, shoeSizeOutOfRange } from '@/src/lib/profile-edit-form';
import { PROFILE_GALLERY_ROUTE } from '@/src/lib/profile-edit-routes';
import { offeredValues, valueLabelKey } from '@/src/lib/value-lists';
import {
  BodyBuildValues,
  ClothingSizeValues,
  EyewearValues,
  HairLengthValues,
  HairTextureValues,
  SkinToneValues,
} from '@/src/shared/enums';
import { LOOK_CHANGE_CHIPS, LOOK_CHANGE_CHIP_LABELS_EN, type LookChangeChip } from '@/src/shared/taxonomy/attributes';

import { EnumChipRow, EnumSegmentRow, MultiChipRow, ToggleRow } from '../ChoiceFields';
import {
  EYEWEAR_LABELS_EN,
  HAIR_LENGTH_LABELS_EN,
  HAIR_TEXTURE_LABELS_EN,
  LOOK_KEY,
  SKIN_TONE_LABELS_EN,
} from '../look-labels';
import { ProfilePageFrame, useProfilePage } from '../useProfilePage';
import { SubEditorRows } from './SubEditorRows';
import { NUMBER_KEYBOARD } from '@/src/design/number-keyboard';

// =============================================================================
// Look & sizes: height and weight, build, skin, hair and eyes, clothing and
// shoe size, tattoo, braces, scars, and whether the talent would change
// their look for a role. Measurements and "Nationality & look" open their
// own editors. One Save for the page; a cleared height, weight or shoe size
// is erased. A look that changed is a reason to update the photos: the note
// at the top opens Manage media.
// =============================================================================

const FIELDS = ['heightCm', 'weightKg', 'shoeSizeEu', 'tattooLocation', 'scars'] as const;
type Field = (typeof FIELDS)[number];

const HEIGHT_MIN = 100;
const HEIGHT_MAX = 230;
const TATTOO_PLACE_MAX = 80;
const SCARS_MAX = 200;

/** A typed height outside the range the profile takes; empty is fine. */
function heightOutOfRange(value: string): boolean {
  if (value.trim() === '') return false;
  const cm = Number.parseInt(value, 10);
  return !Number.isFinite(cm) || cm < HEIGHT_MIN || cm > HEIGHT_MAX;
}

export function LookPage() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const router = useRouter();
  const api = useProfilePage<Field>('look', {
    errorFields: FIELDS,
    valuesOf: (form) => ({
      heightCm: form.heightCm,
      weightKg: form.weightKg,
      shoeSizeEu: form.shoeSizeEu,
      tattooLocation: form.tattooLocation,
      scars: form.scars,
    }),
    check: (form): FieldErrorMap<Field> => {
      const out: FieldErrorMap<Field> = {};
      if (heightOutOfRange(form.heightCm)) out.heightCm = t('wizard.errors.height');
      if (shoeSizeOutOfRange(form.shoeSizeEu)) {
        out.shoeSizeEu = t('hub.errors.shoeRange', { min: SHOE_SIZE_MIN, max: SHOE_SIZE_MAX });
      }
      return out;
    },
  });
  const { formErrors, setForm } = api;

  const opt = (enumName: string, value: string, fallback: string) =>
    t(`hub.opt.${enumName}.${value}`, { defaultValue: fallback });
  const lookLabel = (chip: LookChangeChip) =>
    t(`hub.opt.look.${LOOK_KEY[chip]}`, { defaultValue: lang === 'en' ? LOOK_CHANGE_CHIP_LABELS_EN[chip] : chip });
  const yes = t('hub.answer.yes');
  const no = t('hub.answer.no');

  return (
    <ProfilePageFrame api={api}>
      {(form, profile, server) => (
        <>
          <Notice
            message={t('editProfile.look.photosNotice')}
            action={{ label: t('editProfile.look.updatePhotos'), onPress: () => router.push(PROFILE_GALLERY_ROUTE as never) }}
          />
          <SubEditorRows page="look" profile={profile} server={server} />

          <Section title={t('editProfile.look.body')}>
            <Stack gap={4}>
              <Input
                label={t('wizard.craft.height')}
                value={form.heightCm}
                onChangeText={(v) => setForm((p) => ({ ...p, heightCm: numericInput(v) }))}
                placeholder={t('wizard.craft.heightPlaceholder')}
                keyboardType={NUMBER_KEYBOARD}
                maxLength={3}
                ref={formErrors.inputRef('heightCm')}
                onBlur={() => formErrors.blur('heightCm')}
                error={formErrors.errorFor('heightCm')}
              />
              <Input
                label={t('wizard.basics2.weight')}
                value={form.weightKg}
                onChangeText={(v) => setForm((p) => ({ ...p, weightKg: numericInput(v) }))}
                keyboardType={NUMBER_KEYBOARD}
                maxLength={3}
                ref={formErrors.inputRef('weightKg')}
                onBlur={() => formErrors.blur('weightKg')}
                error={formErrors.errorFor('weightKg')}
              />
              {server.newValueLists ? (
                <EnumChipRow
                  label={t('hub.field.build')}
                  values={BodyBuildValues}
                  value={form.build}
                  onSelect={(v) => setForm((p) => ({ ...p, build: v }))}
                  labelFor={(v) => t(valueLabelKey('build', v))}
                />
              ) : null}
              <EnumChipRow
                label={t('hub.field.clothingSize')}
                values={ClothingSizeValues}
                value={form.clothingSize}
                onSelect={(v) => setForm((p) => ({ ...p, clothingSize: v }))}
                // XS…XXL are universal LTR labels, never localized.
                labelFor={(v) => v}
                ltrLabels
              />
              <Input
                label={t('hub.field.shoeSizeEu')}
                value={form.shoeSizeEu}
                onChangeText={(v) => setForm((p) => ({ ...p, shoeSizeEu: numericInput(v) }))}
                keyboardType={NUMBER_KEYBOARD}
                maxLength={2}
                ref={formErrors.inputRef('shoeSizeEu')}
                onBlur={() => formErrors.blur('shoeSizeEu')}
                error={formErrors.errorFor('shoeSizeEu')}
              />
            </Stack>
          </Section>

          <Section title={t('editProfile.look.faceHair')}>
            <Stack gap={4}>
              <EnumChipRow
                label={t('hub.field.skinTone')}
                values={SkinToneValues}
                value={form.skinTone}
                onSelect={(v) => setForm((p) => ({ ...p, skinTone: v }))}
                labelFor={(v) => opt('skinTone', v, SKIN_TONE_LABELS_EN[v])}
              />
              <EnumChipRow
                label={t('hub.field.hairColor')}
                values={offeredValues('hairColor', server.newValueLists)}
                value={form.hairColor}
                onSelect={(v) => setForm((p) => ({ ...p, hairColor: v }))}
                labelFor={(v) => t(valueLabelKey('hairColor', v))}
              />
              <EnumChipRow
                label={t('hub.field.hairTexture')}
                values={HairTextureValues}
                value={form.hairTexture}
                onSelect={(v) => setForm((p) => ({ ...p, hairTexture: v }))}
                labelFor={(v) => opt('hairTexture', v, HAIR_TEXTURE_LABELS_EN[v])}
              />
              <EnumSegmentRow
                label={t('hub.field.hairLength')}
                values={HairLengthValues}
                value={form.hairLength}
                onChange={(v) => setForm((p) => ({ ...p, hairLength: v }))}
                labelFor={(v) => opt('hairLength', v, HAIR_LENGTH_LABELS_EN[v])}
              />
              <EnumChipRow
                label={t('hub.field.eyeColor')}
                values={offeredValues('eyeColor', server.newValueLists)}
                value={form.eyeColor}
                onSelect={(v) => setForm((p) => ({ ...p, eyeColor: v }))}
                labelFor={(v) => t(valueLabelKey('eyeColor', v))}
              />
              <EnumSegmentRow
                label={t('hub.field.eyewear')}
                values={EyewearValues}
                value={form.eyewear}
                onChange={(v) => setForm((p) => ({ ...p, eyewear: v }))}
                labelFor={(v) => opt('eyewear', v, EYEWEAR_LABELS_EN[v])}
              />
            </Stack>
          </Section>

          <Section title={t('editProfile.look.marks')}>
            <Stack gap={4}>
              <ToggleRow
                label={t('hub.field.tattoo')}
                value={form.hasTattoo}
                onChange={(v) => setForm((p) => ({ ...p, hasTattoo: v }))}
                yesLabel={yes}
                noLabel={no}
              />
              {form.hasTattoo === true ? (
                <Input
                  label={t('hub.field.tattooLocation')}
                  value={form.tattooLocation}
                  onChangeText={(v) => setForm((p) => ({ ...p, tattooLocation: v }))}
                  maxLength={TATTOO_PLACE_MAX}
                  ref={formErrors.inputRef('tattooLocation')}
                  onBlur={() => formErrors.blur('tattooLocation')}
                  error={formErrors.errorFor('tattooLocation')}
                />
              ) : null}
              <ToggleRow
                label={t('hub.field.braces')}
                value={form.hasBraces}
                onChange={(v) => setForm((p) => ({ ...p, hasBraces: v }))}
                yesLabel={yes}
                noLabel={no}
              />
              <Input
                label={t('hub.field.scars')}
                value={form.scars}
                onChangeText={(v) => setForm((p) => ({ ...p, scars: v }))}
                maxLength={SCARS_MAX}
                ref={formErrors.inputRef('scars')}
                onBlur={() => formErrors.blur('scars')}
                error={formErrors.errorFor('scars')}
              />
              <MultiChipRow
                label={t('hub.field.lookChanges')}
                values={LOOK_CHANGE_CHIPS}
                selected={form.lookChanges}
                onToggle={(chip) =>
                  setForm((p) => ({
                    ...p,
                    lookChanges: LOOK_CHANGE_CHIPS.filter((c) =>
                      c === chip ? !p.lookChanges.includes(c) : p.lookChanges.includes(c),
                    ),
                  }))
                }
                labelFor={lookLabel}
              />
            </Stack>
          </Section>
        </>
      )}
    </ProfilePageFrame>
  );
}
