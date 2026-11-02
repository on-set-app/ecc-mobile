import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Button, Input, Stack, Text, useConfirmSheet, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { addExternalCredit, deleteExternalCredit } from '@/src/lib/talent-client';
import { formatZodIssue } from '@/src/lib/zod-i18n';
import type { ExternalCreditView } from '@/src/shared/dto/talent';
import { EXTERNAL_CREDITS_MAX, ExternalCreditInput } from '@/src/shared/dto/talent';

// =============================================================================
// ExternalCreditsEditor — Phase 4 "External work" section of profile-edit.
// -----------------------------------------------------------------------------
// Self-added credits (title/year/client/link/note), disclaimered on the
// public profile as "links you add yourself" vs the platform-verified Work
// history. List + delete-with-confirm + inline add form validated with the
// shared ExternalCreditInput schema. Cap EXTERNAL_CREDITS_MAX (10) — the
// add CTA past the cap toasts instead of opening the form. Mutations call
// the talent client directly (like GalleryManager does for /media) and
// report the fresh list upward via onChanged.
// =============================================================================

export interface ExternalCreditsEditorProps {
  readonly credits: ExternalCreditView[];
  readonly onChanged: (next: ExternalCreditView[]) => void;
}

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

export function ExternalCreditsEditor({ credits, onChanged }: ExternalCreditsEditorProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();

  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<DraftState>(EMPTY_DRAFT);
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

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
    const parsed = ExternalCreditInput.safeParse(toInput(draft));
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
      setFormOpen(false);
      // T-36: this section writes straight through, like the gallery and
      // unlike every field above it — so Cancel will not take it back. Say
      // so rather than leaving the producer to find out later.
      toast.showSuccess(t('profile.external.added'));
    } catch (err) {
      toast.showServerError(
        apiErrorCopy(err, t, { fallbackKey: 'profile.external.addFailed' }),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const onDeletePress = (credit: ExternalCreditView) => {
    confirmSheet.show({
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
      <Text variant="caption" tone="tertiary">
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
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: theme.border,
              paddingVertical: space[3],
              paddingHorizontal: space[4],
            }}
          >
            <View style={{ flex: 1 }}>
              <Text variant="body" tone="primary" weight="600">
                {credit.title}
              </Text>
              {meta.length > 0 ? (
                <Text variant="caption" tone="secondary" style={{ marginTop: 2 }}>
                  {meta}
                </Text>
              ) : null}
            </View>
            <Pressable
              onPress={() => onDeletePress(credit)}
              hitSlop={8}
              disabled={deletingId !== null}
              accessibilityRole="button"
              accessibilityLabel={t('profile.external.delete')}
            >
              <Text
                variant="caption"
                weight="600"
                style={{ color: theme.danger, opacity: deletingId === credit.id ? 0.5 : 1 }}
              >
                {t('profile.external.delete')}
              </Text>
            </Pressable>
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
            onChangeText={(v) => setField('year', v.replace(/[^0-9]/g, ''))}
            keyboardType="number-pad"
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
        <Pressable
          onPress={onAddPress}
          accessibilityRole="button"
          accessibilityLabel={t('profile.external.add')}
          style={{
            borderRadius: radius.md,
            borderWidth: 1,
            borderStyle: 'dashed',
            borderColor: theme.border,
            paddingVertical: space[3],
            alignItems: 'center',
          }}
        >
          <Text variant="label" weight="600" style={{ color: theme.accent }}>
            {t('profile.external.add')}
          </Text>
        </Pressable>
      )}
    </Stack>
  );
}
