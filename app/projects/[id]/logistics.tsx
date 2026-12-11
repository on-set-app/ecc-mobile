import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  ActivityIndicator,
  ScrollView,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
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
import {
  DEADLINE_ISSUE_COPY,
  SCHEDULE_FIELDS,
  calendarDayToLocalDate,
  isDeadlineUnsettable,
  scheduleFieldError,
  validateScheduleForm,
  type ScheduleField,
  type ScheduleFieldError,
} from '@/src/lib/apply-deadline';
import { todayCalendarDay } from '@/src/lib/calendar-days';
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
import { ApplyDeadlineField } from '@/src/screens/projects/ApplyDeadlineField';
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
// Round 4 (G): shoot dates and the application deadline are both required,
// checked when Save & continue is pressed (the button stays enabled) and said
// under the field — never in a toast. The rules are the server's, by Cairo
// day (apply-deadline.ts); its three PROJECT_APPLY_DEADLINE_* refusals land
// under the deadline field the same way. Editing a live call (`?mode=edit`)
// requires a deadline too — a legacy call without one is asked for it here —
// but day-checks it only when the deadline or the shoot start moved, as the
// server does, so a call whose deadline has passed can still save its pin.
// The one edit that asks for none: a legacy call without a deadline whose
// shoot has already started (isDeadlineUnsettable) — no date could pass, so
// the field is not shown and the deadline is left out of the patch.
// A first shoot day that has gone by (a stale draft) is said under the shoot
// dates, not as a deadline error.
//
// Cross-state validation against the DB shootStart/shootEnd is enforced by
// the backend (409 PROJECT_NOT_EDITABLE) and surfaced as a toast.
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
  // When applications stop being accepted. Required since round 4; null
  // only until the producer picks one (or on a legacy call without one).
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
  // Schedule errors appear once Save has been pressed and then follow the
  // form, so each one goes away as it is fixed. A server refusal about a
  // schedule field is held until the producer changes the schedule.
  const [scheduleChecked, setScheduleChecked] = useState(false);
  const [refusal, setRefusal] = useState<ScheduleFieldError | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const sectionY = useRef<Record<ScheduleField, number>>({
    [SCHEDULE_FIELDS.SHOOT_DATES]: 0,
    [SCHEDULE_FIELDS.APPLY_DEADLINE]: 0,
  });
  const reduceMotion = useReducedMotion();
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
    // Round 4 (G): both dates are required, and the deadline has to pass the
    // server's day rules. Shown under the fields, which are brought into
    // view — the button sits below them.
    setScheduleChecked(true);
    setRefusal(null);
    const scheduleErrors = scheduleErrorsOf(project);
    // Decision 6: the wizard asks for the place before roles — submit
    // refuses a project without one. Said under the row and in a toast,
    // because the row can be scrolled out of view.
    const locationMessage =
      !isEditMode && !isLocationComplete(form.location)
        ? t('projects.logistics.errors.location')
        : null;
    if (locationMessage) setLocationError(locationMessage);
    const firstScheduleError = SCHEDULE_FIELD_ORDER.find((field) => scheduleErrors[field]);
    if (firstScheduleError) {
      revealFieldError(firstScheduleError, t(scheduleErrors[firstScheduleError] as string));
      return;
    }
    if (locationMessage) {
      toast.showError(locationMessage);
      return;
    }
    // Editing a saved call sends only the schedule fields that moved:
    // re-sending an unchanged shootStart fails "cannot be in the past" once
    // the shoot has started, which would block saving just the pin, and an
    // unchanged deadline is not re-judged (SET1-CONTRACT §G "On update").
    // A deadline that is sent was day-checked by scheduleErrorsOf above; the
    // schema has no deadline rule of its own.
    // With no deadline left to pick, the stored one (none) is kept as it is.
    const editDeadline = isDeadlineUnsettable({ schedule: form.schedule, loaded: project })
      ? project.applyDeadline
      : (form.applyDeadline ?? null);
    const schedulePatch = isEditMode
      ? buildScheduleEditPatch(form.schedule, editDeadline, project)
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
      // A refusal about a schedule field goes under that field, not in a
      // toast (round 4, G): the deadline codes, and missing shoot dates.
      const fieldError = err instanceof ApiError ? scheduleFieldError(err) : null;
      if (fieldError) {
        setRefusal(fieldError);
        revealFieldError(fieldError.field, t(fieldError.copyKey));
        return;
      }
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

  // Copy keys per schedule field. On an edit only what moved is day-checked
  // (validateScheduleForm says why); the wizard step checks everything.
  const scheduleErrorsOf = (project: ProjectView): Record<ScheduleField, string | null> => {
    const issues = validateScheduleForm({
      schedule: form.schedule,
      applyDeadline: form.applyDeadline,
      loaded: isEditMode ? project : null,
    });
    return {
      [SCHEDULE_FIELDS.SHOOT_DATES]: issues.shootDates,
      [SCHEDULE_FIELDS.APPLY_DEADLINE]: issues.applyDeadline
        ? DEADLINE_ISSUE_COPY[issues.applyDeadline]
        : null,
    };
  };

  const revealFieldError = (field: ScheduleField, message: string) => {
    scrollRef.current?.scrollTo({ y: sectionY.current[field], animated: !reduceMotion });
    AccessibilityInfo.announceForAccessibility(message);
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

  const { place, pin, addressLine } = form.location;
  const checkedErrors = scheduleChecked ? scheduleErrorsOf(load.project) : null;
  const fieldErrorText = (field: ScheduleField): string | undefined => {
    const key = (refusal?.field === field ? refusal.copyKey : null) ?? checkedErrors?.[field];
    return key ? t(key) : undefined;
  };
  const shootDatesError = fieldErrorText(SCHEDULE_FIELDS.SHOOT_DATES);
  // Cairo days, not the phone's: the same "today" the server judges by.
  const earliestPickable = calendarDayToLocalDate(todayCalendarDay());
  const showDeadline = !(
    isEditMode && isDeadlineUnsettable({ schedule: form.schedule, loaded: load.project })
  );

  const setSchedule = (change: (schedule: ShootScheduleForm) => ShootScheduleForm) => {
    setRefusal(null);
    setForm((p) => ({ ...p, schedule: change(p.schedule) }));
  };

  const onModeChange = (mode: ShootMode) =>
    setSchedule((schedule) => switchShootMode(schedule, mode));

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
          ref={scrollRef}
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
          <Stack
            gap={3}
            onLayout={(e) => {
              sectionY.current[SCHEDULE_FIELDS.SHOOT_DATES] = e.nativeEvent.layout.y;
            }}
          >
            <WithPageIllustration kind="call-sheet">
              <SectionTitle label={t('projects.logistics.datesHeader')} required />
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
                onChange={(days) => setSchedule((schedule) => ({ ...schedule, shootDays: days }))}
                minDate={earliestPickable}
                helper={t('projects.logistics.shootDaysHint')}
                error={shootDatesError}
              />
            ) : (
              <DateRangeField
                accessibilityLabel={t('projects.logistics.shootRangeLabel')}
                start={form.schedule.shootStart}
                end={form.schedule.shootEnd}
                onChange={({ start, end }) =>
                  setSchedule((schedule) => ({ ...schedule, shootStart: start, shootEnd: end }))
                }
                placeholder={t('common.pickRange')}
                helper={t('projects.logistics.datesHint')}
                error={shootDatesError}
                // Past days used to be pickable and then failed at Save.
                minDate={earliestPickable}
              />
            )}
          </Stack>

          {/* Required since round 4 (G): quick picks counted back from the
              first shoot day — in DAYS mode the earliest chosen day — then
              the date itself, bounded by today and that day. Not shown on a
              legacy call that has no deadline left to pick. */}
          {showDeadline ? (
            <Stack
              gap={3}
              onLayout={(e) => {
                sectionY.current[SCHEDULE_FIELDS.APPLY_DEADLINE] = e.nativeEvent.layout.y;
              }}
            >
              <SectionTitle label={t('projects.logistics.applyDeadlineLabel')} required />
              <ApplyDeadlineField
                value={form.applyDeadline}
                onChange={(iso) => {
                  setRefusal(null);
                  setForm((p) => ({ ...p, applyDeadline: iso }));
                }}
                shootStart={earliestShootIso(form.schedule)}
                error={fieldErrorText(SCHEDULE_FIELDS.APPLY_DEADLINE)}
              />
            </Stack>
          ) : null}

          {/* Location (round 2, decision 1). The row opens the LocationSheet
              right here — governorate, then city. The pin under it is the
              private half: only the owner and an accepted booking see it and
              the street line it brings (decision 7), shown as its caption. */}
          <Stack gap={3}>
            <SectionTitle label={t('projects.logistics.locationHeader')} required={!isEditMode} />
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

/** The schedule fields in screen order — the first one in error is revealed. */
const SCHEDULE_FIELD_ORDER = [SCHEDULE_FIELDS.SHOOT_DATES, SCHEDULE_FIELDS.APPLY_DEADLINE] as const;

/**
 * A section heading: headline, sentence case, no eyebrow (DESIGN.md). A
 * required section says so in words beside the title, not with a colour or
 * a bare asterisk, and the heading is read as one phrase.
 */
function SectionTitle({ label, required = false }: { label: string; required?: boolean }) {
  const { t } = useTranslation();
  if (!required) {
    return (
      <Text variant="headline" accessibilityRole="header">
        {label}
      </Text>
    );
  }
  const tag = t('projects.logistics.requiredTag');
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={`${label}, ${tag}`}
      style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: space[2] }}
    >
      <Text variant="headline">{label}</Text>
      <Text variant="footnote" tone="secondary">
        {tag}
      </Text>
    </View>
  );
}

export default withProducerRoute(LogisticsScreen);
