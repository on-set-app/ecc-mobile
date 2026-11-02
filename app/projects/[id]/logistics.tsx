import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  DateField,
  DateRangeField,
  Input,
  KeyboardAvoider,
  ProgressBar,
  Segment,
  Stack,
  Surface,
  Text,
  useToast,
} from '@/src/design/components';
import { MultiDateField } from '@/src/design/components/MultiDateField';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { type LatLng } from '@/src/lib/geo-egypt';
import { addressLineFromGeocode, matchGeocodedAddress } from '@/src/lib/geo-match';
import { locationLabel } from '@/src/lib/location-labels';
import { getProject, updateProject } from '@/src/lib/project-client';
import { projectSaveErrorMessages } from '@/src/lib/project-save-error';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import {
  buildScheduleEditPatch,
  buildSchedulePatch,
  earliestShootIso,
  scheduleFormFromProject,
  switchShootMode,
  type ShootScheduleForm,
} from '@/src/lib/shoot-days';
import { formatZodIssues } from '@/src/lib/zod-i18n';
import {
  LocationPickerModal,
  type PickedLocation,
} from '@/src/screens/location/LocationPickerModal';
import { LocationPreview } from '@/src/screens/location/LocationPreview';
import { PROJECT_WIZARD_STEPS_TOTAL } from '@/src/shared/constants/wizard';
import type { ProjectView } from '@/src/shared/dto/project';
import { UpdateProjectInput } from '@/src/shared/dto/project';
import { ShootModes, type ShootMode } from '@/src/shared/enums';
import type { EgyptGovernorate } from '@/src/shared/taxonomy/egypt';

// =============================================================================
// Wizard step 2 — Logistics. The shoot schedule (a continuous range or
// separate days), the application deadline, and the private half of the
// location: map pin + street address. Governorate and city are picked on
// step 1; this screen links back there, and a dropped pin can auto-fill them
// (saved with this screen's PATCH).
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
  // Production round 1 (decision 3): RANGE keeps ISO shootStart/shootEnd
  // (the DateRangeField shape); DAYS keeps YYYY-MM-DD shootDays. Both halves
  // stay in state so flipping the toggle back and forth never loses work.
  schedule: ShootScheduleForm;
  // ON-SET Phase 7 — when applications stop being accepted. Optional; null
  // means the casting call stays open until the producer closes it.
  applyDeadline: string | null;
  // The street address of the shoot. Empty string = not set; the patch maps
  // it to null. Never public — revealed only to an accepted booking.
  addressLine: string;
  // Production round 1 (decision 2): the map pin, private like addressLine.
  pin: LatLng | null;
  // A governorate + city the pin's reverse-geocode filled in, pending save.
  // Null = keep what step 1 stored.
  place: { governorate: EgyptGovernorate; city: string } | null;
}

const EMPTY_SCHEDULE: ShootScheduleForm = {
  mode: ShootModes.Range,
  shootStart: null,
  shootEnd: null,
  shootDays: [],
};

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
    schedule: EMPTY_SCHEDULE,
    applyDeadline: null,
    addressLine: '',
    pin: null,
    place: null,
  });
  const [pickerOpen, setPickerOpen] = useState(false);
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
          schedule: scheduleFormFromProject(project),
          applyDeadline: project.applyDeadline,
          addressLine: project.addressLine ?? '',
          pin:
            project.lat !== null && project.lng !== null
              ? { lat: project.lat, lng: project.lng }
              : null,
          place: null,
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
    // The pickers emit valid dates already (range: start <= end; days:
    // unique, capped). The one cross-field rule worth naming in plain words
    // before Zod: applications must close by the FIRST shoot day — in DAYS
    // mode that is the earliest chosen day, not whatever range was there.
    const earliest = earliestShootIso(form.schedule);
    if (form.applyDeadline && earliest && form.applyDeadline > earliest) {
      toast.showError(t('projects.logistics.errors.deadlineAfterShoot'));
      return;
    }
    // Editing a saved call sends only the schedule fields that moved:
    // re-sending an unchanged shootStart / deadline fails "cannot be in the
    // past" once the shoot has started or applications have closed, which
    // would block saving just the address or pin.
    const schedulePatch =
      isEditMode && load.status === 'ready'
        ? buildScheduleEditPatch(form.schedule, form.applyDeadline ?? null, load.project)
        : { ...buildSchedulePatch(form.schedule), applyDeadline: form.applyDeadline ?? null };
    const patch = {
      ...schedulePatch,
      // Pin and its auto-filled place travel with the schedule. lat/lng are
      // always sent as a pair; null clears a removed pin.
      lat: form.pin?.lat ?? null,
      lng: form.pin?.lng ?? null,
      ...(form.place ?? {}),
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
      // Server refusals in the producer's language — never the raw
      // "shootStart cannot be in the past" (QA 2026-11-02).
      const lines = err instanceof ApiError ? projectSaveErrorMessages(err, t) : null;
      if (lines && lines.length > 0) {
        toast.showErrors(lines);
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
  const shownPlace = form.place ?? { governorate: project.governorate, city: project.city };
  const locationText = locationLabel(shownPlace.city, shownPlace.governorate, lang);
  const deadlineMax = earliestShootIso(form.schedule);

  const onModeChange = (mode: ShootMode) =>
    setForm((p) => ({ ...p, schedule: switchShootMode(p.schedule, mode) }));

  // Decision 2 "Pin + auto-fill": the pin's reverse-geocode fills governorate
  // + city when it names a taxonomy place, and the street line when the
  // address field is still empty. A pin that names nothing we know keeps the
  // producer's own choice — and says so, rather than guessing.
  const onPinPicked = (picked: PickedLocation) => {
    setPickerOpen(false);
    const match = matchGeocodedAddress(picked.address, { city: shownPlace.city });
    const prefill = addressLineFromGeocode(picked.address);
    setForm((p) => ({
      ...p,
      pin: { lat: picked.lat, lng: picked.lng },
      place: match.status === 'none' ? p.place : { governorate: match.governorate, city: match.city },
      addressLine: p.addressLine.trim() === '' && prefill ? prefill : p.addressLine,
    }));
    if (match.status === 'none') {
      toast.showInfo(t('location.noMatch'));
    } else if (
      match.governorate !== shownPlace.governorate ||
      match.city !== shownPlace.city
    ) {
      toast.showInfo(
        t('location.autoFilled', { place: locationLabel(match.city, match.governorate, lang) }),
      );
    }
  };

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

      <KeyboardAvoider>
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
              {/* Decision 3: Continuous (every day start..end) or Separate
                  days (an explicit list). Flipping carries the selection
                  over — see switchShootMode. */}
              <Segment<ShootMode>
                value={form.schedule.mode}
                onChange={onModeChange}
                options={[
                  { value: ShootModes.Range, label: t('projects.logistics.modeContinuous') },
                  { value: ShootModes.Days, label: t('projects.logistics.modeSeparate') },
                ]}
              />
              {form.schedule.mode === ShootModes.Days ? (
                <MultiDateField
                  label={t('projects.logistics.shootDaysLabel')}
                  days={form.schedule.shootDays}
                  onChange={(days) =>
                    setForm((p) => ({ ...p, schedule: { ...p.schedule, shootDays: days } }))
                  }
                  minDate={new Date()}
                  helper={t('projects.logistics.shootDaysHint')}
                />
              ) : (
                <DateRangeField
                  label={t('projects.logistics.shootRangeLabel', {
                    defaultValue: 'Shoot dates',
                  })}
                  start={form.schedule.shootStart}
                  end={form.schedule.shootEnd}
                  onChange={({ start, end }) =>
                    setForm((p) => ({
                      ...p,
                      schedule: { ...p.schedule, shootStart: start, shootEnd: end },
                    }))
                  }
                  placeholder={t('common.pickRange')}
                  helper={t('projects.logistics.datesHint')}
                  // Past days used to be pickable and then failed at Save.
                  minDate={new Date()}
                />
              )}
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
                maxDate={deadlineMax ? new Date(deadlineMax) : undefined}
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
              {/* Decision 2: the map pin lives here, beside the address,
                  because both are the private half of the location — only
                  the owner and an accepted booking ever see them, and both
                  save through this screen's PATCH. */}
              {form.pin ? (
                <LocationPreview
                  pin={form.pin}
                  onChange={() => setPickerOpen(true)}
                  onRemove={() => setForm((p) => ({ ...p, pin: null }))}
                />
              ) : (
                <Button
                  label={t('location.pickOnMap')}
                  variant="secondary"
                  size="md"
                  fullWidth
                  onPress={() => setPickerOpen(true)}
                />
              )}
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
      </KeyboardAvoider>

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
      <LocationPickerModal
        visible={pickerOpen}
        initialPin={form.pin}
        governorate={shownPlace.governorate}
        onCancel={() => setPickerOpen(false)}
        onConfirm={onPinPicked}
      />
    </View>
  );
}

export default withProducerRoute(LogisticsScreen);
