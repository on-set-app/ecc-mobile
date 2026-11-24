import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  DateField,
  DateRangeField,
  KeyboardAvoider,
  NativeHeader,
  Segment,
  Stack,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { MultiDateField } from '@/src/design/components/MultiDateField';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { projectLocationNeedsReview } from '@/src/lib/live-edit-review';
import { locationLabel } from '@/src/lib/location-labels';
import { LOCATION_PICK_MODES, type LocationValue } from '@/src/lib/location-search';
import { getProject, updateProject } from '@/src/lib/project-client';
import {
  PIN_PLACE_NOTICES,
  dropPin,
  isLocationComplete,
  locationFormFromProject,
  locationPatch,
  pickPlace,
  removePin,
  type ProjectLocationForm,
} from '@/src/lib/project-location-form';
import { projectSaveErrorMessages } from '@/src/lib/project-save-error';
import { firstPublishedAtOf } from '@/src/lib/role-removal';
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
import { LOCATION_FIELD_APPEARANCES, LocationField } from '@/src/screens/location/LocationField';
import {
  LocationPickerModal,
  type PickedLocation,
} from '@/src/screens/location/LocationPickerModal';
import { LocationPreview } from '@/src/screens/location/LocationPreview';
import { useWizardLeaveGuard } from '@/src/screens/projects/useWizardLeaveGuard';
import { WizardSteps } from '@/src/screens/projects/WizardSteps';
import { PROJECT_WIZARD_STEPS } from '@/src/shared/constants/wizard';
import type { ProjectView } from '@/src/shared/dto/project';
import { UpdateProjectInput } from '@/src/shared/dto/project';
import { ShootModes, type ShootMode } from '@/src/shared/enums';

// =============================================================================
// Wizard step 2 — Dates & location. The shoot schedule (a continuous range or
// separate days), the application deadline, and the location.
//
// Production round 2 (decisions 1, 6, 7): the governorate + city moved here
// from step 1 — a row that opens the LocationSheet in place — and is required
// before Save & continue (submit refuses a project without it). Under it the
// optional map pin; the pin's reverse geocode fills the place and the shoot
// address, which is no longer typed (see project-location-form.ts for the pin
// vs sheet rule). Leaving the wizard from here asks first (decision 9).
//
// Soft-warning UX: an out-of-order date pair shows a warning caption inline
// during entry; the field borders only flip to error on submit (Zod fail).
// Cross-state validation against the DB shootStart/shootEnd is enforced by
// the backend (409 PROJECT_NOT_EDITABLE) and surfaced in the bottom band.
// =============================================================================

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
  // Governorate + city (public), the map pin and its street line (private —
  // revealed only to an accepted booking).
  location: ProjectLocationForm;
}

const EMPTY_LOCATION: ProjectLocationForm = { place: null, pin: null, addressLine: null };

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
  // deadline and pin apply at once on a PUBLISHED project; moving its
  // governorate or city sends it back to review, so that asks first.
  const { id, mode } = useLocalSearchParams<{ id: string; mode?: string }>();
  const isEditMode = mode === 'edit';

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [form, setForm] = useState<FormState>({
    schedule: EMPTY_SCHEDULE,
    applyDeadline: null,
    location: EMPTY_LOCATION,
  });
  // Shown under the location row after a Save & continue without one;
  // cleared by the next pick.
  const [locationError, setLocationError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const hasLoadedRef = useRef(false);
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  // Decision 9: Back from here leaves the wizard (step 1 replaced itself
  // with this step). Delete is offered only for a never-published draft.
  const loaded = load.status === 'ready' ? load.project : null;
  // Save & continue pushes Roles on top, so this step is never removed by a
  // save — nothing to lift.
  useWizardLeaveGuard({
    step: PROJECT_WIZARD_STEPS.LOGISTICS,
    isEditing: isEditMode,
    enabled: loaded !== null,
    deletableProjectId:
      loaded && loaded.status === 'DRAFT' && !firstPublishedAtOf(loaded) ? loaded.id : null,
  });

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
          location: locationFormFromProject(project),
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
    if (!id || load.status !== 'ready') return;
    const { project } = load;
    // Decision 6: the wizard asks for the place before roles — submit
    // refuses a project without one. Said under the row and in a toast,
    // because the row can be scrolled out of view.
    if (!isEditMode && !isLocationComplete(form.location)) {
      const message = t('projects.logistics.errors.location');
      setLocationError(message);
      toast.showError(message);
      return;
    }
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
    // would block saving just the pin.
    const schedulePatch = isEditMode
      ? buildScheduleEditPatch(form.schedule, form.applyDeadline ?? null, project)
      : { ...buildSchedulePatch(form.schedule), applyDeadline: form.applyDeadline ?? null };
    const patch = {
      ...schedulePatch,
      // The pin pair always (null clears it); the place and the pin's street
      // line only when they changed (locationPatch says why).
      ...locationPatch(form.location, project),
    };
    const parsed = UpdateProjectInput.safeParse(patch);
    if (!parsed.success) {
      toast.showErrors(formatZodIssues(parsed.error.issues, t));
      return;
    }
    const data = parsed.data;
    // A live call whose governorate or city moves is hidden from talent
    // until a moderator approves it again — warned before saving, like the
    // details form, in words about the place alone.
    if (
      isEditMode &&
      project.status === 'PUBLISHED' &&
      projectLocationNeedsReview(project, data)
    ) {
      confirmSheet.show({
        title: t('projects.new.liveEditConfirmTitle'),
        message: t('projects.logistics.locationReviewBody'),
        actions: [
          {
            label: t('projects.new.liveEditConfirmCta'),
            variant: 'primary',
            onPress: () => void save(data, project),
          },
        ],
        cancelLabel: t('common.cancel'),
      });
      return;
    }
    await save(data, project);
  };

  const save = async (data: UpdateProjectInput, before: ProjectView) => {
    if (!id) return;
    setSubmitting(true);
    try {
      const updated = await updateProject(id, data);
      if (isEditMode) {
        if (before.status === 'PUBLISHED' && updated.status === 'PENDING_REVIEW') {
          toast.showInfo(t('projects.new.backToReview'));
        } else {
          toast.showSuccess(t('projects.logistics.savedChanges'));
        }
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

  const navTitle = isEditMode
    ? t('projects.overview.editSchedule')
    : t('projects.navTitles.logistics');

  if (load.status !== 'ready') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <NativeHeader title={navTitle} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[6] }}>
          {load.status === 'loading' ? (
            <ActivityIndicator color={theme.text.secondary} />
          ) : (
            <Stack gap={3} style={{ alignItems: 'center' }}>
              <Text variant="title3" align="center">
                {t('projects.errors.title')}
              </Text>
              <Text variant="callout" tone="secondary" align="center">
                {load.message}
              </Text>
              <Button
                label={t('common.back')}
                variant="secondary"
                size="md"
                onPress={() => safeBack(router, '/(tabs)/projects')}
              />
            </Stack>
          )}
        </View>
      </View>
    );
  }

  const deadlineMax = earliestShootIso(form.schedule);
  const { place, pin, addressLine } = form.location;

  const onModeChange = (mode: ShootMode) =>
    setForm((p) => ({ ...p, schedule: switchShootMode(p.schedule, mode) }));

  const setLocation = (location: ProjectLocationForm) => {
    setForm((p) => ({ ...p, location }));
    if (isLocationComplete(location)) setLocationError(null);
  };

  // A sheet pick replaces the place and leaves the pin alone.
  const onPlacePicked = (value: LocationValue) => setLocation(pickPlace(form.location, value));

  // Decision 2 "Pin + auto-fill" + decision 7: the pin's reverse geocode
  // fills governorate + city when it names a taxonomy place, and always
  // rewrites the street line. A pin that names nothing we know keeps the
  // producer's own choice — and says so, rather than guessing.
  const onPinPicked = (picked: PickedLocation) => {
    setPickerOpen(false);
    const { form: next, notice } = dropPin(form.location, picked);
    setLocation(next);
    if (notice?.kind === PIN_PLACE_NOTICES.NO_MATCH) {
      toast.showInfo(t('location.noMatch'));
    } else if (notice?.kind === PIN_PLACE_NOTICES.NO_MATCH_PICK_PLACE) {
      toast.showInfo(t('location.noMatchPickPlace'));
    } else if (notice?.kind === PIN_PLACE_NOTICES.AUTO_FILLED) {
      toast.showInfo(
        t('location.autoFilled', {
          place: locationLabel(notice.place.city, notice.place.governorate, lang),
        }),
      );
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {/* Step 2 of the composer, or the live call's schedule editor. Either
          way the producer came forward from somewhere: native Back leading,
          never Back and Cancel together. */}
      <NativeHeader title={navTitle} />

      <KeyboardAvoider>
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: space[4],
            paddingTop: space[2],
            paddingBottom: space[8],
            gap: space[8],
          }}
          keyboardShouldPersistTaps="handled"
        >
          {isEditMode ? null : <WizardSteps current={PROJECT_WIZARD_STEPS.LOGISTICS} />}

          {/* Shoot days — Continuous (every day start..end) or Separate days
              (an explicit list). Flipping carries the selection over — see
              switchShootMode. The pickers enforce valid dates. */}
          <Stack gap={3}>
            <WithPageIllustration kind="call-sheet">
              <SectionTitle label={t('projects.logistics.datesHeader')} />
            </WithPageIllustration>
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
                accessibilityLabel={t('projects.logistics.shootDaysLabel')}
                days={form.schedule.shootDays}
                onChange={(days) =>
                  setForm((p) => ({ ...p, schedule: { ...p.schedule, shootDays: days } }))
                }
                minDate={new Date()}
                helper={t('projects.logistics.shootDaysHint')}
              />
            ) : (
              <DateRangeField
                accessibilityLabel={t('projects.logistics.shootRangeLabel')}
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
          </Stack>

          {/* ON-SET Phase 7. Optional on purpose: a producer who does not
              know when they will stop reading applications should not be
              forced to invent a date. Bounded above by the first shoot day.
              The past-date check runs at submit, so a draft can sit for weeks
              without the form fighting the producer over a stale date. */}
          <Stack gap={3}>
            <SectionTitle label={t('projects.logistics.applyDeadlineLabel')} />
            <DateField
              accessibilityLabel={t('projects.logistics.applyDeadlineLabel')}
              helper={t('projects.logistics.applyDeadlineHint')}
              value={form.applyDeadline}
              onChange={(iso) => setForm((p) => ({ ...p, applyDeadline: iso }))}
              minDate={new Date()}
              maxDate={deadlineMax ? new Date(deadlineMax) : undefined}
              placeholder={t('common.pickDate')}
            />
          </Stack>

          {/* Location (round 2, decision 1). The row opens the LocationSheet
              right here — governorate, then city. The pin under it is the
              private half: only the owner and an accepted booking see it and
              the street line it brings (decision 7), shown as its caption. */}
          <Stack gap={3}>
            <SectionTitle label={t('projects.logistics.locationHeader')} />
            <LocationField
              mode={LOCATION_PICK_MODES.CITY}
              appearance={LOCATION_FIELD_APPEARANCES.ROW}
              label={t('projects.logistics.placeLabel')}
              placeholder={t('projects.logistics.placePlaceholder')}
              sheetTitle={t('location.pickerTitle')}
              value={place}
              onChange={onPlacePicked}
              error={locationError ?? undefined}
            />
            {pin ? (
              <LocationPreview
                pin={pin}
                address={addressLine}
                onChange={() => setPickerOpen(true)}
                onRemove={() => setLocation(removePin(form.location))}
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
          </Stack>
        </ScrollView>
      </KeyboardAvoider>

      <SafeAreaView
        edges={['bottom']}
        style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[3] }}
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
      </SafeAreaView>
      <LocationPickerModal
        visible={pickerOpen}
        initialPin={pin}
        governorate={place?.governorate ?? null}
        onCancel={() => setPickerOpen(false)}
        onConfirm={onPinPicked}
      />
    </View>
  );
}

/** A section heading: headline, sentence case, no eyebrow (DESIGN.md). */
function SectionTitle({ label }: { label: string }) {
  return (
    <Text variant="headline" accessibilityRole="header">
      {label}
    </Text>
  );
}

export default withProducerRoute(LogisticsScreen);
