import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ScrollViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { Button, Input, Stack, Text, useConfirmSheet } from '@/src/design/components';
import { numericInput } from '@/src/lib/numeric-input';
import {
  canAddTraining,
  checkTrainingEntry,
  EMPTY_TRAINING_DRAFT,
  trainingDraftOf,
  trainingEntries,
  trainingPatch,
  entryFormEdited,
  entryIndexAfterRemove,
  type TrainingDraft,
  type TrainingError,
  type TrainingErrors,
} from '@/src/lib/profile-field-forms';
import { redactedFields } from '@/src/lib/redaction-notice';
import {
  TRAINING_MAX,
  TRAINING_TEXT_MAX,
  TRAINING_YEAR_MAX,
  TRAINING_YEAR_MIN,
  type TrainingInput,
} from '@/src/shared/dto/talent';

import { EntryFormButtons, EntryList, entryAnchor } from './EntryList';
import { announceFirstError, ProfileFieldEditorFrame, useProfileFieldEditor } from './ProfileFieldEditor';
import { NUMBER_KEYBOARD } from '@/src/design/number-keyboard';

// =============================================================================
// Training (Acting tab): up to 10 entries {title, place?, year?}. Entries are
// added, edited and removed here; Save sends the whole list ([] clears it).
// Titles and places go through the server's contact-detail redaction, so a
// changed text after Save is said (like Edit profile's bio).
// =============================================================================

const YEAR_DIGITS = 4;

/** The entry form: a new entry (index null) or the entry at `index`. */
interface EntryForm {
  readonly index: number | null;
  readonly draft: TrainingDraft;
  /** The draft the form opened with: a change from it is unsaved input. */
  readonly start: TrainingDraft;
  readonly errors: TrainingErrors;
}

/** Each sent text against what the server stored, by position. */
function textsByIndex(entries: readonly { title: string; place?: string | null }[]) {
  return Object.fromEntries(
    entries.flatMap((entry, index) => [
      [`title${index}`, entry.title],
      [`place${index}`, entry.place ?? undefined],
    ]),
  );
}

export function TrainingEditor() {
  const { t } = useTranslation();
  const confirmSheet = useConfirmSheet();
  const [form, setForm] = useState<EntryForm | null>(null);
  const editor = useProfileFieldEditor((profile) => trainingEntries(profile.training), {
    extraDirty: form !== null && entryFormEdited(form.draft, form.start),
  });
  const scrollRef = useRef<ScrollViewInstance>(null);
  const reduceMotion = useReducedMotion();
  const openForm = (index: number | null, draft: TrainingDraft) => {
    setForm({ index, draft, start: draft, errors: {} });
    // The form opens under the list: bring it into view once it has laid out.
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: !reduceMotion }));
  };
  /** Open another row; changes in the open form are asked about first. */
  const editRow = (index: number, draft: Parameters<typeof openForm>[1]) => {
    if (form === null || form.index === index || !entryFormEdited(form.draft, form.start)) {
      openForm(index, draft);
      return;
    }
    confirmSheet.show({
      anchor: entryAnchor(index),
      title: t('profile.discard.title'),
      message: t('profile.discard.body'),
      actions: [{ label: t('profile.discard.confirm'), variant: 'destructive', onPress: () => openForm(index, draft) }],
      cancelLabel: t('profile.discard.keepEditing'),
    });
  };

  const errorText = (error: TrainingError | undefined): string | undefined => {
    switch (error) {
      case 'required':
        return t('profile.editors.training.errors.title');
      case 'tooLong':
        return t('profile.editors.errors.tooLong', { max: TRAINING_TEXT_MAX });
      case 'year':
        return t('profile.editors.training.errors.year', { min: TRAINING_YEAR_MIN, max: TRAINING_YEAR_MAX });
      default:
        return undefined;
    }
  };

  const setField = (field: keyof TrainingDraft, value: string) =>
    setForm((prev) =>
      prev === null ? prev : { ...prev, draft: { ...prev.draft, [field]: value }, errors: { ...prev.errors, [field]: undefined } },
    );

  /**
   * The list with the open entry form applied, or null when the form has
   * errors (they show under its fields). An open form is part of what the
   * talent means to save, so Save applies it too.
   */
  const withOpenEntry = (entries: readonly TrainingInput[]): TrainingInput[] | null => {
    if (form === null) return [...entries];
    const checked = checkTrainingEntry(form.draft);
    if (!checked.ok) {
      setForm({ ...form, errors: checked.errors });
      announceFirstError([errorText(checked.errors.title), errorText(checked.errors.place), errorText(checked.errors.year)]);
      return null;
    }
    const entry = checked.patch;
    return form.index === null ? [...entries, entry] : entries.map((old, index) => (index === form.index ? entry : old));
  };

  const commitEntry = () => {
    if (editor.draft === null) return;
    const next = withOpenEntry(editor.draft);
    if (next === null) return;
    editor.setDraft(() => next);
    setForm(null);
  };

  const onSave = () => {
    if (editor.draft === null) return;
    const sent = withOpenEntry(editor.draft);
    if (sent === null) return;
    const patch = trainingPatch(sent);
    void editor.save(patch, {
      redacted: (saved) => redactedFields(textsByIndex(sent), textsByIndex(saved.training ?? [])).length > 0,
    });
  };

  return (
    <ProfileFieldEditorFrame
      title={t('profile.sections.training')}
      editor={editor}
      onSave={onSave}
      scrollRef={scrollRef}
      intro={t('profile.empty.training')}
    >
      {(entries) => (
        <Stack gap={4}>
          {entries.length === 0 && form === null ? (
            <Text variant="callout" tone="secondary">
              {t('profile.editors.training.none')}
            </Text>
          ) : null}
          <EntryList
            rows={entries.map((entry, index) => ({
              key: `${index}-${entry.title}`,
              title: entry.title,
              subtitle: [entry.place, entry.year !== undefined ? String(entry.year) : undefined]
                .filter(Boolean)
                .join(' · ') || undefined,
            }))}
            onEdit={(index) => editRow(index, trainingDraftOf(entries[index]))}
            onRemove={(index) => {
              editor.setDraft((prev) => prev.filter((_, i) => i !== index));
              setForm((prev) => {
                if (prev === null) return prev;
                const next = entryIndexAfterRemove(prev.index, index);
                return next === 'closed' ? null : { ...prev, index: next };
              });
            }}
          />
          {form !== null ? (
            <Stack gap={3}>
              <Text variant="headline" accessibilityRole="header">
                {form.index === null ? t('profile.add.training') : t('profile.editors.training.editTitle')}
              </Text>
              <Input
                label={t('profile.editors.training.title')}
                placeholder={t('profile.editors.training.titlePlaceholder')}
                value={form.draft.title}
                onChangeText={(value) => setField('title', value)}
                maxLength={TRAINING_TEXT_MAX}
                error={errorText(form.errors.title)}
              />
              <Input
                label={t('profile.editors.training.place')}
                helper={t('common.optional')}
                value={form.draft.place}
                onChangeText={(value) => setField('place', value)}
                maxLength={TRAINING_TEXT_MAX}
                error={errorText(form.errors.place)}
              />
              <Input
                label={t('profile.editors.training.year')}
                helper={t('common.optional')}
                value={form.draft.year}
                onChangeText={(value) => setField('year', numericInput(value, YEAR_DIGITS))}
                keyboardType={NUMBER_KEYBOARD}
                maxLength={YEAR_DIGITS}
                error={errorText(form.errors.year)}
              />
              <EntryFormButtons
                doneLabel={form.index === null ? t('profile.editors.entry.add') : t('profile.editors.entry.update')}
                onCancel={() => setForm(null)}
                onDone={commitEntry}
              />
            </Stack>
          ) : canAddTraining(entries) ? (
            <Button
              label={t('profile.add.training')}
              variant="tinted"
              size="md"
              fullWidth
              onPress={() => openForm(null, EMPTY_TRAINING_DRAFT)}
            />
          ) : (
            <Text variant="footnote" tone="secondary">
              {t('profile.editors.entry.limit', { max: TRAINING_MAX })}
            </Text>
          )}
        </Stack>
      )}
    </ProfileFieldEditorFrame>
  );
}
