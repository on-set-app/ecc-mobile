import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import {
  Button,
  Chip,
  FieldError,
  Input,
  ListGroup,
  ListRow,
  Stack,
  Text,
  useConfirmSheet,
} from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { toLocaleChoice } from '@/src/i18n/direction';
import {
  canAddRecentBrand,
  checkRecentBrandEntry,
  EMPTY_RECENT_BRAND_DRAFT,
  recentBrandDraftOf,
  recentBrandEntries,
  recentBrandMonths,
  recentBrandsPatch,
  entryFormEdited,
  entryIndexAfterRemove,
  type RecentBrandDraft,
  type RecentBrandErrors,
} from '@/src/lib/profile-field-forms';
import { redactedFields } from '@/src/lib/redaction-notice';
import { RECENT_BRAND_NAME_MAX, RECENT_BRANDS_MAX, type RecentBrandInput } from '@/src/shared/dto/talent';
import { BrandCategoryValues } from '@/src/shared/enums';
import { PrivacySwitchRow } from '@/src/screens/privacy/PrivacySwitchRow';
import { brandCategoryLabel, yearMonthLabel } from '@/src/screens/talent-profile/profile-words';

import { FieldLabel } from './EditSection';
import { EntryFormButtons, EntryList, entryAnchor } from './EntryList';
import { announceFirstError, ProfileFieldEditorFrame, useProfileFieldEditor } from './ProfileFieldEditor';

// =============================================================================
// Brands in the last 12 months (Commercial tab): up to 10 entries
// {category, month, brand?, showBrand?}. The month is this Cairo month or
// one of the 12 before it. Producers see category and month; the brand name
// only when the talent shows it. The server keeps and returns only the last
// 12 months (delta 2), so this editor holds no older entries. Save sends the
// whole list, newest first; [] is the answer "none" and still counts.
// =============================================================================

const SEPARATOR = ' · ';

interface EntryForm {
  readonly index: number | null;
  readonly draft: RecentBrandDraft;
  /** The draft the form opened with: a change from it is unsaved input. */
  readonly start: RecentBrandDraft;
  readonly errors: RecentBrandErrors;
}

/** Each sent brand name against what the server stored, by position. */
function brandsByIndex(entries: readonly { brand?: string | null }[]) {
  return Object.fromEntries(entries.map((entry, index) => [`brand${index}`, entry.brand ?? undefined]));
}

export function RecentBrandsEditor() {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const confirmSheet = useConfirmSheet();
  const [form, setForm] = useState<EntryForm | null>(null);
  const editor = useProfileFieldEditor((profile) => recentBrandEntries(profile.recentBrands), {
    extraDirty: form !== null && entryFormEdited(form.draft, form.start),
  });
  const scrollRef = useRef<ScrollViewInstance>(null);
  const reduceMotion = useReducedMotion();
  const openForm = (index: number | null, draft: RecentBrandDraft) => {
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

  const required = t('profile.editors.recentBrands.errors.required');
  const errorText = (field: keyof RecentBrandErrors, errors: RecentBrandErrors): string | undefined => {
    const error = errors[field];
    if (error === 'tooLong') return t('profile.editors.errors.tooLong', { max: RECENT_BRAND_NAME_MAX });
    if (error === 'required') {
      return field === 'month' ? t('profile.editors.recentBrands.errors.month') : required;
    }
    return undefined;
  };

  const update = (change: Partial<RecentBrandDraft>, cleared: keyof RecentBrandErrors) =>
    setForm((prev) =>
      prev === null ? prev : { ...prev, draft: { ...prev.draft, ...change }, errors: { ...prev.errors, [cleared]: undefined } },
    );

  const pickMonth = (current: string | null) =>
    confirmSheet.show({
      presentation: 'menu',
      title: t('profile.editors.recentBrands.month'),
      cancelLabel: t('common.cancel'),
      actions: recentBrandMonths().map((month) => ({
        label: yearMonthLabel(month, lang),
        selected: month === current,
        onPress: () => update({ month }, 'month'),
      })),
    });

  /** The list with the open entry form applied; null when the form has errors. */
  const withOpenEntry = (entries: readonly RecentBrandInput[]): RecentBrandInput[] | null => {
    if (form === null) return [...entries];
    const checked = checkRecentBrandEntry(form.draft);
    if (!checked.ok) {
      setForm({ ...form, errors: checked.errors });
      announceFirstError([
        errorText('category', checked.errors),
        errorText('month', checked.errors),
        errorText('brand', checked.errors),
      ]);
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
    const entries = withOpenEntry(editor.draft);
    if (entries === null) return;
    const patch = recentBrandsPatch(entries);
    const sent = patch?.recentBrands ?? [];
    void editor.save(patch, {
      redacted: (saved) => redactedFields(brandsByIndex(sent), brandsByIndex(saved.recentBrands ?? [])).length > 0,
    });
  };

  const entryLine = (entry: RecentBrandInput): string =>
    [
      yearMonthLabel(entry.month, lang),
      entry.brand
        ? t(entry.showBrand ? 'profile.editors.recentBrands.brandShown' : 'profile.editors.recentBrands.brandHidden', {
            brand: entry.brand,
          })
        : null,
    ]
      .filter(Boolean)
      .join(SEPARATOR);

  return (
    <ProfileFieldEditorFrame
      title={t('profile.sections.recentBrands')}
      editor={editor}
      onSave={onSave}
      scrollRef={scrollRef}
      intro={t('profile.empty.recentBrands')}
    >
      {(entries) => (
        <Stack gap={4}>
          {entries.length === 0 && form === null ? (
            <Text variant="callout" tone="secondary">
              {t('profile.editors.recentBrands.none')}
            </Text>
          ) : null}
          <EntryList
            rows={entries.map((entry, index) => ({
              key: `${index}-${entry.category}-${entry.month}`,
              title: brandCategoryLabel(entry.category, lang),
              subtitle: entryLine(entry),
            }))}
            onEdit={(index) => editRow(index, recentBrandDraftOf(entries[index]))}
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
            <Stack gap={4}>
              <Text variant="headline" accessibilityRole="header">
                {form.index === null ? t('profile.add.recentBrands') : t('profile.editors.recentBrands.editTitle')}
              </Text>
              <Stack gap={2}>
                <FieldLabel>{t('profile.editors.recentBrands.category')}</FieldLabel>
                <View style={styles.chips}>
                  {BrandCategoryValues.map((category) => (
                    <Chip
                      key={category}
                      label={brandCategoryLabel(category, lang)}
                      selected={form.draft.category === category}
                      size="sm"
                      onPress={() => update({ category }, 'category')}
                    />
                  ))}
                </View>
                {errorText('category', form.errors) ? (
                  <FieldError message={errorText('category', form.errors) as string} />
                ) : null}
              </Stack>
              <Stack gap={2}>
                <ListGroup>
                  <ListRow
                    title={t('profile.editors.recentBrands.month')}
                    value={form.draft.month !== null ? yearMonthLabel(form.draft.month, lang) : t('profile.editors.recentBrands.pickMonth')}
                    onPress={() => pickMonth(form.draft.month)}
                    accessibilityHint={t('profile.editors.recentBrands.monthHint')}
                  />
                </ListGroup>
                {errorText('month', form.errors) ? (
                  <FieldError message={errorText('month', form.errors) as string} />
                ) : null}
              </Stack>
              <Input
                label={t('profile.editors.recentBrands.brand')}
                helper={t('common.optional')}
                value={form.draft.brand}
                onChangeText={(brand) => update({ brand }, 'brand')}
                maxLength={RECENT_BRAND_NAME_MAX}
                error={errorText('brand', form.errors)}
              />
              {form.draft.brand.trim() !== '' ? (
                <PrivacySwitchRow
                  title={t('profile.editors.recentBrands.showBrand')}
                  hint={t('profile.editors.recentBrands.showBrandHint')}
                  value={form.draft.showBrand}
                  onValueChange={(showBrand) => update({ showBrand }, 'brand')}
                />
              ) : null}
              <EntryFormButtons
                doneLabel={form.index === null ? t('profile.editors.entry.add') : t('profile.editors.entry.update')}
                onCancel={() => setForm(null)}
                onDone={commitEntry}
              />
            </Stack>
          ) : canAddRecentBrand(entries) ? (
            <Button
              label={t('profile.add.recentBrands')}
              variant="tinted"
              size="md"
              fullWidth
              onPress={() => openForm(null, EMPTY_RECENT_BRAND_DRAFT)}
            />
          ) : (
            <Text variant="footnote" tone="secondary">
              {t('profile.editors.entry.limit', { max: RECENT_BRANDS_MAX })}
            </Text>
          )}
          <Text variant="footnote" tone="secondary">
            {t('profile.recentBrands.footnoteOwner')}
          </Text>
        </Stack>
      )}
    </ProfileFieldEditorFrame>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});
