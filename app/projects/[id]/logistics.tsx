import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
} from 'react-native';

import {
  Button,
  GlassBackdrop,
  Input,
  ProgressBar,
  Stack,
  Surface,
  Text,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { getProject, updateProject } from '@/src/lib/project-client';
import type { ProjectView } from '@/src/shared/dto/project';
import { UpdateProjectInput } from '@/src/shared/dto/project';

// =============================================================================
// Wizard step 2 — Logistics. Captures shootStart + shootEnd as YYYY-MM-DD text
// (matches the wizard.basics.dob pattern, zero new dependencies). City and
// governorate stay on step 1 — this screen surfaces them read-only with a
// route-back link to step 1's identity edit.
//
// Soft-warning UX: an out-of-order date pair shows a warning caption inline
// during entry; the field borders only flip to error on submit (Zod fail).
// Cross-state validation against the DB shootStart/shootEnd is enforced by
// the backend (409 PROJECT_NOT_EDITABLE) and surfaced in the bottom band.
// =============================================================================

const STEPS_TOTAL = 3;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; project: ProjectView };

interface FormState {
  shootStart: string; // YYYY-MM-DD or ''
  shootEnd: string;
}

function isoToDateInput(iso: string | null): string {
  if (!iso) return '';
  // Backend returns full ISO datetime; we display YYYY-MM-DD only.
  return iso.slice(0, 10);
}

function dateInputToIso(value: string): string | null {
  if (!value.trim()) return null;
  if (!ISO_DATE.test(value)) return null;
  // Anchor at midnight UTC so we don't drift across timezones.
  return `${value}T00:00:00.000Z`;
}

export default function LogisticsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [form, setForm] = useState<FormState>({ shootStart: '', shootEnd: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showInlineErrors, setShowInlineErrors] = useState(false);
  const hasLoadedRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      const project = await getProject(id);
      setLoad({ status: 'ready', project });
      // Only seed the form once on first load — don't clobber the producer's
      // mid-edit state on a stale-while-revalidate refetch.
      if (!hasLoadedRef.current) {
        setForm({
          shootStart: isoToDateInput(project.shootStart),
          shootEnd: isoToDateInput(project.shootEnd),
        });
        hasLoadedRef.current = true;
      }
    } catch (err) {
      if (!hasLoadedRef.current) {
        const message = err instanceof ApiError ? err.message : t('projects.errors.load');
        setLoad({ status: 'error', message });
      }
    }
  }, [id, t]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const onSubmit = async () => {
    if (!id) return;
    setError(null);
    setShowInlineErrors(false);

    // Per-field date format check first — keeps Zod's "datetime" rule happy.
    if (form.shootStart && !ISO_DATE.test(form.shootStart)) {
      setShowInlineErrors(true);
      setError(t('projects.logistics.errors.dateFormat'));
      return;
    }
    if (form.shootEnd && !ISO_DATE.test(form.shootEnd)) {
      setShowInlineErrors(true);
      setError(t('projects.logistics.errors.dateFormat'));
      return;
    }

    const patch = {
      shootStart: dateInputToIso(form.shootStart) ?? null,
      shootEnd: dateInputToIso(form.shootEnd) ?? null,
    };
    const parsed = UpdateProjectInput.safeParse(patch);
    if (!parsed.success) {
      setShowInlineErrors(true);
      setError(parsed.error.issues[0]?.message ?? t('projects.logistics.errors.shootDates'));
      return;
    }

    setSubmitting(true);
    try {
      await updateProject(id, parsed.data);
      router.push({ pathname: '/projects/[id]/roles', params: { id } } as never);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(t('projects.logistics.errors.save'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (load.status === 'loading') {
    return (
      <GlassBackdrop intensity="none">
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </GlassBackdrop>
    );
  }
  if (load.status === 'error') {
    return (
      <GlassBackdrop intensity="none">
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: space[5],
          }}
        >
          <Stack gap={4} style={{ alignItems: 'center' }}>
            <Text variant="h3" tone="primary">
              {t('projects.errors.title')}
            </Text>
            <Text variant="body" tone="secondary" align="center">
              {load.message}
            </Text>
            <Button
              label={t('common.back')}
              variant="secondary"
              size="md"
              onPress={() => router.back()}
            />
          </Stack>
        </View>
      </GlassBackdrop>
    );
  }

  const { project } = load;
  const locationLabel = project.city
    ? `${project.city}, ${project.governorate}`
    : project.governorate;

  // Soft warning: both dates entered, valid format, but end < start.
  const startDate =
    form.shootStart && ISO_DATE.test(form.shootStart) ? new Date(`${form.shootStart}T00:00:00Z`) : null;
  const endDate =
    form.shootEnd && ISO_DATE.test(form.shootEnd) ? new Date(`${form.shootEnd}T00:00:00Z`) : null;
  const dateRangeWarning =
    startDate && endDate && endDate.getTime() < startDate.getTime();

  return (
    <GlassBackdrop>
      <View style={{ paddingHorizontal: space[5], paddingTop: space[3], gap: space[3] }}>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <Pressable onPress={() => router.back()} hitSlop={12}>
            <Text variant="label" tone="secondary">
              {t('common.cancel')}
            </Text>
          </Pressable>
          <Text variant="caption" tone="tertiary">
            {t('projects.new.stepLabel', { current: 2, total: STEPS_TOTAL })}
          </Text>
        </View>
        <ProgressBar value={2} max={STEPS_TOTAL} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: space[5],
            paddingTop: space[6],
            paddingBottom: space[8],
          }}
          keyboardShouldPersistTaps="handled"
        >
          <Stack gap={6}>
            <Stack gap={2}>
              <Text variant="display" tone="primary">
                {t('projects.logistics.title')}
              </Text>
              <Text variant="body" tone="secondary">
                {t('projects.logistics.subtitle')}
              </Text>
            </Stack>

            {/* Dates section */}
            <Stack gap={3}>
              <Text
                variant="caption"
                tone="tertiary"
                weight="600"
                style={{ letterSpacing: 0.6 }}
              >
                {t('projects.logistics.datesHeader').toUpperCase()}
              </Text>
              <Stack direction="row" gap={3}>
                <View style={{ flex: 1 }}>
                  <Input
                    label={t('projects.logistics.shootStartLabel')}
                    placeholder="YYYY-MM-DD"
                    value={form.shootStart}
                    onChangeText={(v) =>
                      setForm((p) => ({ ...p, shootStart: v.replace(/[^\d-]/g, '').slice(0, 10) }))
                    }
                    keyboardType="numbers-and-punctuation"
                    autoCorrect={false}
                    autoCapitalize="none"
                    error={
                      showInlineErrors && form.shootStart && !ISO_DATE.test(form.shootStart)
                        ? t('projects.logistics.errors.dateFormat')
                        : undefined
                    }
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Input
                    label={t('projects.logistics.shootEndLabel')}
                    placeholder="YYYY-MM-DD"
                    value={form.shootEnd}
                    onChangeText={(v) =>
                      setForm((p) => ({ ...p, shootEnd: v.replace(/[^\d-]/g, '').slice(0, 10) }))
                    }
                    keyboardType="numbers-and-punctuation"
                    autoCorrect={false}
                    autoCapitalize="none"
                    error={
                      showInlineErrors &&
                      ((form.shootEnd && !ISO_DATE.test(form.shootEnd)) || dateRangeWarning)
                        ? t('projects.logistics.errors.shootDates')
                        : undefined
                    }
                  />
                </View>
              </Stack>
              {dateRangeWarning && !showInlineErrors ? (
                <Text variant="caption" style={{ color: theme.warning }}>
                  ⚠ {t('projects.logistics.endBeforeStart')}
                </Text>
              ) : (
                <Text variant="caption" tone="tertiary">
                  {t('projects.logistics.datesHint')}
                </Text>
              )}
            </Stack>

            {/* Location section — read-only, route back to step 1 to edit */}
            <Stack gap={3}>
              <Text
                variant="caption"
                tone="tertiary"
                weight="600"
                style={{ letterSpacing: 0.6 }}
              >
                {t('projects.logistics.locationHeader').toUpperCase()}
              </Text>
              <Surface padding={4} radiusKey="md">
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <Text variant="body" tone="primary" weight="500">
                    {locationLabel}
                  </Text>
                  <Pressable
                    onPress={() => router.push('/projects/new' as never)}
                    hitSlop={12}
                  >
                    <Text variant="label" tone="accent" weight="700">
                      {t('projects.logistics.changeLocation')}
                    </Text>
                  </Pressable>
                </View>
              </Surface>
            </Stack>

            {error ? (
              <Text variant="caption" tone="danger">
                {error}
              </Text>
            ) : null}
          </Stack>
        </ScrollView>
      </KeyboardAvoidingView>

      <View
        style={{
          paddingHorizontal: space[5],
          paddingBottom: space[6],
          paddingTop: space[3],
        }}
      >
        <Button
          label={t('projects.logistics.saveAndContinue')}
          variant="primary"
          size="lg"
          fullWidth
          loading={submitting}
          onPress={onSubmit}
        />
      </View>
    </GlassBackdrop>
  );
}
