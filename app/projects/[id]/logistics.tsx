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
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  DateField,
  DateRangeField,
  Input,
  ProgressBar,
  Stack,
  Surface,
  Text,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { locationLabel } from '@/src/lib/location-labels';
import { getProject, PROJECT_ERROR_CODES, updateProject } from '@/src/lib/project-client';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { formatZodIssues } from '@/src/lib/zod-i18n';
import { PROJECT_WIZARD_STEPS_TOTAL } from '@/src/shared/constants/wizard';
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

const STEPS_TOTAL = PROJECT_WIZARD_STEPS_TOTAL;

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; project: ProjectView };

interface FormState {
  // ISO datetime strings ("2027-04-15T00:00:00.000Z") or null. The
  // DateRangeField emits this shape, the backend returns this shape, and
  // Zod's .datetime() accepts this shape — no conversion needed.
  shootStart: string | null;
  shootEnd: string | null;
  // ON-SET Phase 7 — when applications stop being accepted. Optional; null
  // means the casting call stays open until the producer closes it.
  applyDeadline: string | null;
  // The street address of the shoot. Empty string = not set; the patch maps
  // it to null. Never public — revealed only to an accepted booking.
  addressLine: string;
}

function LogisticsScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme();
  const router = useRouter();
  // P-44 / decision G: this screen is wizard step 2 AND the edit form for a
  // live call's schedule. `?mode=edit` is the second: no wizard chrome, and
  // Save returns to the project rather than pushing on to Roles. The dates,
  // deadline and address all apply at once on a PUBLISHED project — only a
  // title or description change sends it back to review.
  const { id, mode } = useLocalSearchParams<{ id: string; mode?: string }>();
  const isEditMode = mode === 'edit';

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [form, setForm] = useState<FormState>({
    shootStart: null,
    shootEnd: null,
    applyDeadline: null,
    addressLine: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const hasLoadedRef = useRef(false);
  const toast = useToast();

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      const project = await getProject(id);
      setLoad({ status: 'ready', project });
      // Only seed the form once on first load — don't clobber the producer's
      // mid-edit state on a stale-while-revalidate refetch.
      if (!hasLoadedRef.current) {
        setForm({
          shootStart: project.shootStart,
          shootEnd: project.shootEnd,
          applyDeadline: project.applyDeadline,
          addressLine: project.addressLine ?? '',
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
    // The DateRangeField emits valid ISO datetimes already, and enforces
    // start <= end before confirm. The format/order checks the old text
    // inputs needed are gone — Zod is the only line of defence we need now.
    const patch = {
      shootStart: form.shootStart ?? null,
      shootEnd: form.shootEnd ?? null,
      applyDeadline: form.applyDeadline ?? null,
      // The one project field that is never public: it is where a named
      // person will physically be on a known date. Cleared as null, not '',
      // so "I removed it" and "I never set it" are the same state.
      addressLine: form.addressLine.trim() === '' ? null : form.addressLine.trim(),
    };
    const parsed = UpdateProjectInput.safeParse(patch);
    if (!parsed.success) {
      toast.showErrors(formatZodIssues(parsed.error.issues, t));
      return;
    }

    setSubmitting(true);
    try {
      await updateProject(id, parsed.data);
      if (isEditMode) {
        toast.showSuccess(t('projects.logistics.savedChanges'));
        safeBack(router, `/projects/${id}`);
        return;
      }
      router.push({ pathname: '/projects/[id]/roles', params: { id } } as never);
    } catch (err) {
      // P-44: the call may have moved into moderation (or been closed)
      // between this screen loading and Save.
      if (err instanceof ApiError && err.code === PROJECT_ERROR_CODES.NotEditable) {
        toast.showError(t('projects.logistics.errors.notEditable'));
      } else if (err instanceof ApiError) {
        toast.showServerError(err.message);
      } else {
        toast.showError(t('projects.logistics.errors.save'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (load.status === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </View>
    );
  }
  if (load.status === 'error') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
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
              onPress={() => safeBack(router, '/(tabs)/projects')}
            />
          </Stack>
        </View>
      </View>
    );
  }

  const { project } = load;
  const locationText = locationLabel(project.city, project.governorate, lang);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: space[5], paddingTop: space[3], gap: space[3] }}>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          {/* Cancel (not back) — abandons this wizard step, so the visible
              label and the a11y label both say Cancel. */}
          <Pressable
            onPress={() =>
              safeBack(router, isEditMode ? `/projects/${id}` : '/(tabs)/projects')
            }
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('common.cancel')}
          >
            <Text variant="label" tone="secondary">
              {t('common.cancel')}
            </Text>
          </Pressable>
          {isEditMode ? null : (
            <Text variant="caption" tone="tertiary">
              {t('projects.new.stepLabel', { current: 2, total: STEPS_TOTAL })}
            </Text>
          )}
        </View>
        {isEditMode ? null : <ProgressBar value={2} max={STEPS_TOTAL} />}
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

            {/* Dates section — single DateRangeField replaces the old pair of
                free-text YYYY-MM-DD inputs. The picker enforces valid format,
                start <= end, and emits ISO datetime directly. */}
            <Stack gap={3}>
              <Text
                variant="caption"
                tone="tertiary"
                weight="600"
                style={{ letterSpacing: 0.6 }}
              >
                {t('projects.logistics.datesHeader').toUpperCase()}
              </Text>
              <DateRangeField
                label={t('projects.logistics.shootRangeLabel', {
                  defaultValue: 'Shoot dates',
                })}
                start={form.shootStart}
                end={form.shootEnd}
                onChange={({ start, end }) =>
                  setForm((p) => ({ ...p, shootStart: start, shootEnd: end }))
                }
                placeholder={t('common.pickRange')}
                helper={t('projects.logistics.datesHint')}
              />
              {/* ON-SET Phase 7. Optional on purpose: a producer who does
                  not know when they will stop reading applications should
                  not be forced to invent a date. Bounded above by
                  shootStart — applications closing after the shoot has
                  begun is not a state anyone wants. The past-date check
                  runs at submit, not here, so a draft can sit for weeks
                  without the form fighting the producer over a stale date. */}
              <DateField
                label={t('projects.logistics.applyDeadlineLabel')}
                helper={t('projects.logistics.applyDeadlineHint')}
                value={form.applyDeadline}
                onChange={(iso) => setForm((p) => ({ ...p, applyDeadline: iso }))}
                minDate={new Date()}
                maxDate={form.shootStart ? new Date(form.shootStart) : undefined}
                placeholder={t('common.pickDate')}
              />
            </Stack>

            {/* Q2.7 (P-03): the location row is a way back to step 1, not a
                dead end. It used to be read-only under "discard this draft
                and start a new project" — the only instruction the app could
                not carry out. /projects/new now takes an `id` and edits in
                place, so the row is simply tappable. */}
            <Stack gap={3}>
              <Text
                variant="caption"
                tone="tertiary"
                weight="600"
                style={{ letterSpacing: 0.6 }}
              >
                {t('projects.logistics.locationHeader').toUpperCase()}
              </Text>
              <Pressable
                onPress={() =>
                  router.push({ pathname: '/projects/new', params: { id } } as never)
                }
                accessibilityRole="button"
                accessibilityLabel={`${t('projects.logistics.locationHeader')}: ${locationText}. ${t('projects.logistics.changeLocation')}`}
              >
                <Surface padding={4} radiusKey="md" variant="outlined">
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: space[3],
                    }}
                  >
                    <Text variant="body" tone="primary" weight="500" style={{ flexShrink: 1 }}>
                      {locationText}
                    </Text>
                    <Text variant="label" tone="accent" weight="600">
                      {t('projects.logistics.changeLocation')}
                    </Text>
                  </View>
                </Surface>
              </Pressable>
              <Text variant="caption" tone="tertiary">
                {t('projects.logistics.locationEditHint')}
              </Text>
              {/* P-44: the shoot address had no editor anywhere in the app.
                  It applies immediately, on a live call too — it is not part
                  of what an admin approved. */}
              <Input
                label={t('projects.logistics.addressLabel')}
                helper={t('projects.logistics.addressHint')}
                placeholder={t('projects.logistics.addressPlaceholder')}
                value={form.addressLine}
                onChangeText={(v) => setForm((p) => ({ ...p, addressLine: v }))}
                maxLength={300}
              />
            </Stack>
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
          label={
            isEditMode
              ? t('projects.logistics.saveChanges')
              : t('projects.logistics.saveAndContinue')
          }
          variant="primary"
          size="lg"
          fullWidth
          loading={submitting}
          onPress={onSubmit}
        />
      </View>
      </SafeAreaView>
    </View>
  );
}

export default withProducerRoute(LogisticsScreen);
