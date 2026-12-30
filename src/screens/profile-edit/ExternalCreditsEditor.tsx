import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, ConfirmAnchor, Input, Stack, Text, useConfirmSheet, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, size, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { creditFormatBody, isProjectTypeRefusal } from '@/src/lib/credit-format';
import { numericInput } from '@/src/lib/numeric-input';
import { addExternalCredit, deleteExternalCredit } from '@/src/lib/talent-client';
import { formatZodIssue } from '@/src/lib/zod-i18n';
import type { ExternalCreditView } from '@/src/shared/dto/talent';
import { EXTERNAL_CREDITS_MAX, ExternalCreditInput } from '@/src/shared/dto/talent';

import { CreditFormatFields, type CreditFormatValue } from './CreditFormatFields';
import { NUMBER_KEYBOARD } from '@/src/design/number-keyboard';

// =============================================================================
// ExternalCreditsEditor — Phase 4 "External work" section of profile-edit.
// -----------------------------------------------------------------------------
// Self-added credits (title/year/client/link/note), disclaimered on the
// public profile as "links you add yourself" vs the platform-verified Work
// history. List + delete-with-confirm + inline add form validated with the
// shared ExternalCreditInput schema. Cap EXTERNAL_CREDITS_MAX (10) — the
// add CTA past the cap toasts instead of opening the form. Mutations call
// the talent client directly (like ManageMedia does for /media) and
// report the fresh list upward via onChanged.
// =============================================================================

export interface ExternalCreditsEditorProps {
  readonly credits: ExternalCreditView[];
  readonly onChanged: (next: ExternalCreditView[]) => void;
  /** B9: the server takes a credit's format and billing (knowsDesignFields). */
  readonly designFields?: boolean;
}

const NO_FORMAT: CreditFormatValue = { projectTypeKey: null, billing: null };

type FieldKey = 'title' | 'year' | 'client' | 'url' | 'note';

interface DraftState {
  title: string;
  year: string;
  client: string;
  url: string;
  note: string;
}

const EMPTY_DRAFT: DraftState = { title: '', year: '', client: '', url: '', note: '' };

/** Empty strings → undefined so optional fields stay absent on the wire. */
function toInput(draft: DraftState): unknown {
  const year = draft.year.trim();
  return {
    title: draft.title.trim(),
    year: year === '' ? undefined : Number.parseInt(year, 10),
    client: draft.client.trim() === '' ? undefined : draft.client.trim(),
    url: draft.url.trim() === '' ? undefined : draft.url.trim(),
    note: draft.note.trim() === '' ? undefined : draft.note.trim(),
  };
}

export function ExternalCreditsEditor({ credits, onChanged, designFields = false }: ExternalCreditsEditorProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();

  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<DraftState>(EMPTY_DRAFT);
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  // B9: format and billing, sent only when chosen (and only to a server that takes them).
  const [format, setFormat] = useState<CreditFormatValue>(NO_FORMAT);
  const [formatError, setFormatError] = useState<string | undefined>(undefined);
  const [refusedTypes, setRefusedTypes] = useState<ReadonlySet<string>>(new Set());

  const setField = (key: FieldKey, value: string) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  };

  const onAddPress = () => {
    if (credits.length >= EXTERNAL_CREDITS_MAX) {
      toast.showError(t('profile.external.limit'));
      return;
    }
    setFormOpen(true);
  };

  const onSubmit = async () => {
    if (submitting) return;
    // Q2.11 (T-36): a credit for work that has not happened yet is not a
    // credit. The shared schema bounds the year loosely (it has to accept
    // the whole of a career), so "this year, at the latest" is a client
    // rule and belongs next to the field it marks.
    const year = draft.year.trim();
    if (year !== '' && Number.parseInt(year, 10) > new Date().getFullYear()) {
      setErrors({ year: t('profile.external.futureYear') });
      return;
    }
    const parsed = ExternalCreditInput.safeParse({
      ...(toInput(draft) as Record<string, unknown>),
      ...(designFields ? creditFormatBody(format) : {}),
    });
    if (!parsed.success) {
      const next: Partial<Record<FieldKey, string>> = {};
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0] ?? '') as FieldKey;
        if (!next[field]) next[field] = formatZodIssue(issue, t);
      }
      setErrors(next);
      return;
    }
    setSubmitting(true);
    try {
      const created = await addExternalCredit(parsed.data);
      // Backend emits externalCredits newest-first (createdAt desc) — keep
      // the local list in the same order.
      onChanged([created, ...credits]);
      setDraft(EMPTY_DRAFT);
      setErrors({});
      setFormat(NO_FORMAT);
      setFormatError(undefined);
      setFormOpen(false);
      // T-36: this section writes straight through, like the gallery and
      // unlike every field above it — so Cancel will not take it back. Say
      // so rather than leaving the producer to find out later.
      toast.showSuccess(t('profile.external.added'));
    } catch (err) {
      if (err instanceof ApiError && isProjectTypeRefusal(err) && format.projectTypeKey !== null) {
        // The format was archived since the list was read: no longer offered.
        const refused = format.projectTypeKey;
        setRefusedTypes((prev) => new Set([...prev, refused]));
        setFormat((prev) => ({ ...prev, projectTypeKey: null }));
        setFormatError(t('profileFields.credit.formatInvalid'));
        return;
      }
      toast.showServerError(
        apiErrorCopy(err, t, { fallbackKey: 'profile.external.addFailed' }),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const onDeletePress = (credit: ExternalCreditView) => {
    confirmSheet.show({
      anchor: `credit-delete-${credit.id}`,
      title: t('profile.external.deleteTitle'),
      message: t('profile.external.deleteBody'),
      cancelLabel: t('common.cancel'),
      actions: [
        {
          label: t('profile.external.delete'),
          variant: 'destructive',
          onPress: () => void onDeleteConfirmed(credit.id),
        },
      ],
    });
  };

  const onDeleteConfirmed = async (id: string) => {
    if (deletingId !== null) return;
    setDeletingId(id);
    try {
      await deleteExternalCredit(id);
      onChanged(credits.filter((c) => c.id !== id));
    } catch (err) {
      toast.showServerError(
        apiErrorCopy(err, t, { fallbackKey: 'profile.external.deleteFailed' }),
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Stack gap={4}>
      <Text variant="footnote" tone="secondary">
        {t('profile.external.subEdit')}
      </Text>

      {credits.map((credit) => {
        const meta = [
          credit.year !== null ? String(credit.year) : null,
          credit.client !== null
            ? `${t('profile.external.client')}: ${credit.client}`
            : null,
        ]
          .filter(Boolean)
          .join(' · ');
        return (
          <View
            key={credit.id}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: space[3],
              minHeight: size.row,
              borderBottomWidth: StyleSheet.hairlineWidth,
              borderBottomColor: theme.border,
            }}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="rowTitle">{credit.title}</Text>
              {meta.length > 0 ? (
                <Text variant="subhead" tone="secondary">
                  {meta}
                </Text>
              ) : null}
            </View>
            <ConfirmAnchor id={`credit-delete-${credit.id}`}>
              <Pressable
                onPress={() => onDeletePress(credit)}
                disabled={deletingId !== null}
                accessibilityRole="button"
                accessibilityLabel={t('profile.external.delete')}
                style={({ pressed }) => ({
                  minHeight: MIN_TOUCH_TARGET,
                  justifyContent: 'center',
                  opacity: pressed || deletingId === credit.id ? 0.5 : 1,
                })}
              >
                <Text variant="label" tone="danger">
                  {t('profile.external.delete')}
                </Text>
              </Pressable>
            </ConfirmAnchor>
          </View>
        );
      })}

      {formOpen ? (
        <Stack gap={3}>
          <Input
            label={t('profile.external.field.title')}
            value={draft.title}
            onChangeText={(v) => setField('title', v)}
            error={errors.title}
            maxLength={120}
          />
          <Input
            label={t('profile.external.field.year')}
            value={draft.year}
            onChangeText={(v) => setField('year', numericInput(v))}
            keyboardType={NUMBER_KEYBOARD}
            maxLength={4}
            error={errors.year}
          />
          <Input
            label={t('profile.external.client')}
            value={draft.client}
            onChangeText={(v) => setField('client', v)}
            error={errors.client}
            maxLength={80}
          />
          <Input
            label={t('profile.external.field.link')}
            value={draft.url}
            onChangeText={(v) => setField('url', v)}
            autoCapitalize="none"
            keyboardType="url"
            placeholder="https://"
            error={errors.url}
            maxLength={300}
          />
          <Input
            label={t('profile.external.field.note')}
            value={draft.note}
            onChangeText={(v) => setField('note', v)}
            error={errors.note}
            maxLength={200}
          />
          {designFields ? (
            <CreditFormatFields
              value={format}
              onChange={(next) => {
                setFormat(next);
                setFormatError(undefined);
              }}
              exclude={refusedTypes}
              formatError={formatError}
            />
          ) : null}
          <View style={{ flexDirection: 'row', gap: space[3] }}>
            <View style={{ flex: 1 }}>
              <Button
                label={t('common.cancel')}
                variant="secondary"
                size="md"
                fullWidth
                disabled={submitting}
                onPress={() => {
                  setFormOpen(false);
                  setDraft(EMPTY_DRAFT);
                  setErrors({});
                  setFormat(NO_FORMAT);
                  setFormatError(undefined);
                }}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                label={t('profile.external.saveCta')}
                variant="primary"
                size="md"
                fullWidth
                loading={submitting}
                disabled={submitting}
                onPress={() => void onSubmit()}
              />
            </View>
          </View>
        </Stack>
      ) : (
        <Button
          label={t('profile.external.add')}
          variant="tinted"
          size="md"
          fullWidth
          onPress={onAddPress}
        />
      )}
    </Stack>
  );
}
