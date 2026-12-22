import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type ScrollViewInstance } from 'react-native';

import {
  Chip,
  FieldError,
  FormMessage,
  FormSheet,
  ListGroup,
  ListRow,
  SearchField,
  Stack,
  Text,
} from '@/src/design/components';
import { CheckGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { useFormErrors } from '@/src/design/use-form-errors';
import { toLocaleChoice } from '@/src/i18n/direction';
import { ApiError } from '@/src/lib/api';
import { countryLabel, countryOptions } from '@/src/lib/country-labels';
import {
  ACTOR_SPECIALIZATIONS,
  COMMERCIAL_SPECIALIZATIONS,
  DESIGN_EDITOR_FIELDS,
  DESIGN_VALUE_LISTS,
  designFieldsDraft,
  designFieldsPatch,
  pickOrClear,
  toggleValue,
  type DesignEditorGroup,
  type DesignField,
  type DesignFieldsDraft,
  type DesignValueList,
} from '@/src/lib/design-fields';
import type { FieldErrorMap } from '@/src/lib/form-errors';
import { serverErrorToFormErrors } from '@/src/lib/form-errors';
import { updateTalentProfile } from '@/src/lib/talent-client';
import { designValueLabel } from '@/src/screens/talent-profile/profile-words';

import { FieldLabel } from './EditSection';
import { ProfileFieldEditorFrame, useProfileFieldEditor } from './ProfileFieldEditor';

// =============================================================================
// The design profile fields' editors (UX phase B9), under Settings ›
// Profile / account › More profile details:
//   look         Nationality (a searchable country list) and Facial hair;
//   work         Remote work and Schedule;
//   specialties  per profile tab: Acting (specialization, experience,
//                genres, role preferences), Commercial (specialization,
//                experience, on-camera speaking, industries), Modeling
//                (experience, preferences) and Content creator (content
//                types).
// Chips throughout: a list toggles each value; a single answer is picked,
// and tapping it again clears it. Save sends only the keys the talent
// changed (src/lib/design-fields.ts); with nothing changed it just closes.
// A refusal at a key shows under that field (useFormErrors).
// =============================================================================

const CHECK_SIZE = 18;
const NO_CLIENT_ERRORS: FieldErrorMap<DesignField> = {};

type ListField = Extract<
  DesignField,
  'specializations' | 'actingGenres' | 'rolePreferences' | 'modelingPreferences' | 'preferredIndustries' | 'contentTypes'
>;
type SingleField = Extract<
  DesignField,
  'facialHair' | 'workSchedule' | 'actingExperience' | 'commercialExperience' | 'modelingExperience'
>;
type BooleanField = Extract<DesignField, 'remoteWork' | 'onCameraSpeaking'>;

const TITLE_KEYS: Readonly<Record<DesignEditorGroup, string>> = {
  look: 'profileFields.editors.look.title',
  work: 'profileFields.editors.work.title',
  specialties: 'profileFields.editors.specialties.title',
};

const INTRO_KEYS: Readonly<Record<DesignEditorGroup, string>> = {
  look: 'profileFields.editors.look.intro',
  work: 'profileFields.editors.work.intro',
  specialties: 'profileFields.editors.specialties.intro',
};

function DesignFieldsEditor({ group }: { readonly group: DesignEditorGroup }) {
  const { t } = useTranslation();
  const editor = useProfileFieldEditor((profile) => designFieldsDraft(profile));
  const scrollRef = useRef<ScrollViewInstance>(null);
  const fields = DESIGN_EDITOR_FIELDS[group];
  const initial = useMemo(
    () => (editor.load.status === 'ready' ? (JSON.parse(editor.load.initial) as DesignFieldsDraft) : null),
    [editor.load],
  );
  const values = useMemo(() => {
    const out: Partial<Record<DesignField, unknown>> = {};
    if (editor.draft) for (const field of fields) out[field] = editor.draft[field];
    return out;
  }, [editor.draft, fields]);
  const form = useFormErrors<DesignField>({ order: fields, errors: NO_CLIENT_ERRORS, values, scrollRef });

  const onSave = () => {
    if (editor.draft === null || initial === null) return;
    const result = designFieldsPatch(editor.draft, initial);
    if (result.status === 'unchanged') {
      editor.cancel();
      return;
    }
    if (result.status === 'invalid') {
      void editor.save(null);
      return;
    }
    void editor.submit(() => updateTalentProfile(result.patch), {
      onRefused: (err) => {
        if (!(err instanceof ApiError)) return false;
        const mapped = serverErrorToFormErrors(err, t, { fields });
        if (!mapped) return false;
        form.showServerErrors(mapped);
        return true;
      },
    });
  };

  const set = (update: (prev: DesignFieldsDraft) => DesignFieldsDraft) => editor.setDraft(update);
  const fieldError = (field: DesignField) => {
    const message = form.errorFor(field);
    return message ? <FieldError ref={form.errorRef(field)} message={message} /> : null;
  };

  return (
    <ProfileFieldEditorFrame
      title={t(TITLE_KEYS[group])}
      editor={editor}
      onSave={onSave}
      intro={t(INTRO_KEYS[group])}
      scrollRef={scrollRef}
      underSave={<FormMessage ref={form.messageRef()} message={form.message} />}
    >
      {(draft) => {
        const singleChips = <F extends SingleField>(field: F, list: DesignValueList, label: string) => (
          <View key={field} ref={form.fieldRef(field)} collapsable={false}>
            <Stack gap={2}>
              <FieldLabel>{label}</FieldLabel>
              <ChipRow>
                {(DESIGN_VALUE_LISTS[list] as readonly string[]).map((value) => (
                  <Chip
                    key={value}
                    label={designValueLabel(t, list, value)}
                    selected={draft[field] === value}
                    onPress={() =>
                      set((prev) => ({ ...prev, [field]: pickOrClear(prev[field] as string | null, value) }))
                    }
                  />
                ))}
              </ChipRow>
              {fieldError(field)}
            </Stack>
          </View>
        );
        const listChips = (
          field: ListField,
          list: DesignValueList,
          label: string,
          only?: readonly string[],
        ) => (
          <View key={`${field}-${label}`} ref={form.fieldRef(field)} collapsable={false}>
            <Stack gap={2}>
              <FieldLabel>{label}</FieldLabel>
              <ChipRow>
                {(only ?? (DESIGN_VALUE_LISTS[list] as readonly string[])).map((value) => (
                  <Chip
                    key={value}
                    label={designValueLabel(t, list, value)}
                    selected={(draft[field] as readonly string[]).includes(value)}
                    onPress={() =>
                      set((prev) => ({ ...prev, [field]: toggleValue(prev[field] as readonly string[], value) }))
                    }
                  />
                ))}
              </ChipRow>
              {fieldError(field)}
            </Stack>
          </View>
        );
        const booleanChips = (field: BooleanField, label: string, yes: string, no: string) => (
          <View key={field} ref={form.fieldRef(field)} collapsable={false}>
            <Stack gap={2}>
              <FieldLabel>{label}</FieldLabel>
              <ChipRow>
                {[true, false].map((answer) => (
                  <Chip
                    key={String(answer)}
                    label={answer ? yes : no}
                    selected={draft[field] === answer}
                    onPress={() => set((prev) => ({ ...prev, [field]: pickOrClear(prev[field], answer) }))}
                  />
                ))}
              </ChipRow>
              {fieldError(field)}
            </Stack>
          </View>
        );
        const heading = (key: string) => (
          <Text key={key} variant="headline" accessibilityRole="header">
            {t(key)}
          </Text>
        );
        const sp = 'profileFields.editors.specialties';

        return (
          <Stack gap={5}>
            {group === 'look' ? (
              <>
                <View ref={form.fieldRef('nationality')} collapsable={false}>
                  <Stack gap={2}>
                    <NationalityField
                      value={draft.nationality}
                      onChange={(code) => set((prev) => ({ ...prev, nationality: code }))}
                    />
                    {fieldError('nationality')}
                  </Stack>
                </View>
                {singleChips('facialHair', 'facialHair', t('profileFields.editors.look.facialHair'))}
              </>
            ) : null}

            {group === 'work' ? (
              <>
                {booleanChips(
                  'remoteWork',
                  t('profileFields.editors.work.remoteWork'),
                  t('profileFields.editors.work.remoteYes'),
                  t('profileFields.editors.work.remoteNo'),
                )}
                {singleChips('workSchedule', 'workSchedule', t('profileFields.editors.work.schedule'))}
              </>
            ) : null}

            {group === 'specialties' ? (
              <>
                {heading(`${sp}.acting`)}
                {listChips('specializations', 'specialization', t(`${sp}.specialization`), ACTOR_SPECIALIZATIONS)}
                {singleChips('actingExperience', 'experienceLevel', t(`${sp}.experience`))}
                {listChips('actingGenres', 'actingGenre', t(`${sp}.genres`))}
                {listChips('rolePreferences', 'rolePreference', t(`${sp}.rolePreferences`))}

                {heading(`${sp}.commercial`)}
                {listChips('specializations', 'specialization', t(`${sp}.specialization`), COMMERCIAL_SPECIALIZATIONS)}
                {singleChips('commercialExperience', 'experienceLevel', t(`${sp}.experience`))}
                {booleanChips('onCameraSpeaking', t(`${sp}.onCameraSpeaking`), t('profile.book.yes'), t('profile.book.no'))}
                {listChips('preferredIndustries', 'industry', t(`${sp}.industries`))}

                {heading(`${sp}.modeling`)}
                {singleChips('modelingExperience', 'experienceLevel', t(`${sp}.experience`))}
                {listChips('modelingPreferences', 'modelingPreference', t(`${sp}.modelingPreferences`))}

                {heading(`${sp}.content`)}
                {listChips('contentTypes', 'contentType', t(`${sp}.contentTypes`))}
              </>
            ) : null}

            <Text variant="footnote" tone="secondary">
              {t('profileFields.editors.clearHint')}
            </Text>
          </Stack>
        );
      }}
    </ProfileFieldEditorFrame>
  );
}

function ChipRow({ children }: { readonly children: React.ReactNode }) {
  return (
    <View style={styles.chips} accessibilityRole="list">
      {children}
    </View>
  );
}

/** Nationality: a row that opens the searchable country list; the list can also clear it. */
function NationalityField({
  value,
  onChange,
}: {
  readonly value: string | null;
  readonly onChange: (code: string | null) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const theme = useTheme(lang);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const shown = value !== null ? countryLabel(value, lang) : t('profileFields.editors.look.nationalityNone');
  const options = countryOptions(lang, query, value ?? '');

  return (
    <>
      <ListGroup>
        <ListRow
          title={t('profileFields.editors.look.nationality')}
          value={shown}
          onPress={() => setOpen(true)}
          accessibilityLabel={t('profileFields.editors.look.nationalityA11y', { country: shown })}
        />
      </ListGroup>
      <FormSheet
        visible={open}
        title={t('profileFields.editors.look.nationality')}
        onCancel={close}
        fill
        header={
          <SearchField
            value={query}
            onChangeText={setQuery}
            placeholder={t('profileFields.editors.look.nationalitySearch')}
            clearLabel={t('search.clearSearch')}
            autoCorrect={false}
          />
        }
      >
        <Stack gap={4}>
          {value !== null && query.trim() === '' ? (
            <ListGroup>
              <ListRow
                title={t('profileFields.editors.look.nationalityClear')}
                tone="danger"
                chevron={false}
                onPress={() => {
                  onChange(null);
                  close();
                }}
              />
            </ListGroup>
          ) : null}
          {options.length > 0 ? (
            <ListGroup>
              {options.map((code) => (
                <ListRow
                  key={code}
                  title={countryLabel(code, lang)}
                  chevron={false}
                  selected={code === value}
                  trailing={code === value ? <CheckGlyph size={CHECK_SIZE} color={theme.text.primary} /> : undefined}
                  onPress={() => {
                    onChange(code);
                    close();
                  }}
                />
              ))}
            </ListGroup>
          ) : (
            <Text variant="callout" tone="secondary" align="center">
              {t('profileFields.editors.look.nationalityNoMatch')}
            </Text>
          )}
        </Stack>
      </FormSheet>
    </>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});

/** Nationality and facial hair. */
export function LookDetailsEditor() {
  return <DesignFieldsEditor group="look" />;
}

/** Remote work and schedule. */
export function WorkPreferencesEditor() {
  return <DesignFieldsEditor group="work" />;
}

/** Experience levels, specializations and preferences, per profile tab. */
export function SpecialtiesEditor() {
  return <DesignFieldsEditor group="specialties" />;
}
