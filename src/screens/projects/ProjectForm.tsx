import { useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View, type ScrollViewInstance } from 'react-native';

import {
  BottomBar,
  Button,
  ConfirmAnchor,
  DateRangeField,
  FormMessage,
  Input,
  KeyboardScrollView,
  Segment,
  Stack,
  Text,
  useConfirmSheet,
  useToast,
  useScrollUnderNavBar,
} from '@/src/design/components';
import { MultiDateField } from '@/src/design/components/MultiDateField';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { useDiscardGuard } from '@/src/design/use-discard-guard';
import { useFormErrors } from '@/src/design/use-form-errors';
import { ApiError } from '@/src/lib/api';
import { calendarDayToLocalDate, SCHEDULE_FIELDS, scheduleFieldError } from '@/src/lib/apply-deadline';
import { todayCalendarDay } from '@/src/lib/calendar-days';
import { issuesToFieldErrors, orphanMessage } from '@/src/lib/form-errors';
import { locationLabel } from '@/src/lib/location-labels';
import { LOCATION_PICK_MODES, type LocationValue } from '@/src/lib/location-search';
import { createProject, getProject, PROJECT_ERROR_CODES, updateProject } from '@/src/lib/project-client';
import {
  EMPTY_PROJECT_EDIT_VALUES,
  PROJECT_EDIT_FIELDS,
  PROJECT_EDIT_ISSUE_ALIASES,
  projectEditErrors,
  projectEditValuesFromProject,
  projectSaveBody,
  projectSaveNeedsReview,
  scheduleIsRequired,
  showsDeadline,
  type ProjectEditValues,
  type ProjectSaveBody,
} from '@/src/lib/project-edit-form';
import { mayEditProject } from '@/src/lib/project-lifecycle';
import {
  PIN_PLACE_NOTICES,
  dropPin,
  pickPlace,
  removePin,
  type ProjectLocationForm,
} from '@/src/lib/project-location-form';
import { PROJECT_TYPE_ERROR_COPY, projectSaveFormErrors, refusedProjectTypeKey } from '@/src/lib/project-save-error';
import { choiceAfterRefusal, choiceOfProject, type ProjectTypeChoice } from '@/src/lib/project-types';
import { hasUnsavedIdentityInput } from '@/src/lib/project-wizard-leave';
import { safeBack } from '@/src/lib/safe-back';
import { isFormDirty } from '@/src/lib/unsaved-changes';
import { earliestShootIso, switchShootMode, type ShootScheduleForm } from '@/src/lib/shoot-days';
import { LOCATION_FIELD_APPEARANCES, LocationField } from '@/src/screens/location/LocationField';
import { LocationPickerModal, type PickedLocation } from '@/src/screens/location/LocationPickerModal';
import { LocationPreview } from '@/src/screens/location/LocationPreview';
import { ApplyDeadlineField } from '@/src/screens/projects/ApplyDeadlineField';
import { ProjectPage } from '@/src/screens/projects/ProjectPage';
import { ProjectTypePicker } from '@/src/screens/projects/ProjectTypePicker';
import { useWizardLeaveGuard } from '@/src/screens/projects/useWizardLeaveGuard';
import { PROJECT_WIZARD_STEPS } from '@/src/shared/constants/wizard';
import type { ProjectView } from '@/src/shared/dto/project';
import { ProjectStatuses, ShootModes, type ShootMode } from '@/src/shared/enums';
import { ensureProjectTypesFresh, getProjectTypes, refreshProjectTypes } from '@/src/store/project-types';

// =============================================================================
// ProjectForm — Edit project and New project: ONE form with the project's
// name, type, location, shoot dates, application deadline and brief
// (src/lib/project-edit-form.ts holds the rules and the body).
// -----------------------------------------------------------------------------
// Edit (/projects/[id]/edit): Back leading, "Save changes" in the bottom bar.
// It replaces the details form (/projects/new?id=), Dates & location
// (/projects/[id]/logistics) and Project settings, which now redirect.
// Saving a live call's name, type, brief or place asks first: the call goes
// back to review. Dates, the deadline and the pin apply at once.
//
// New (/projects/new): Cancel leading, "Next: create role" (creates the
// draft, opens its page and the role form on top) and "Save as draft"
// (creates it and opens its page). Leaving with something typed asks
// "Discard this project?" (useWizardLeaveGuard).
//
// Each field says what is wrong under it — when it is left, and all of them
// on Save (useFormErrors) — and a server refusal about a field lands under
// that field. Only a failure (no reply, a server error) is a toast.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'ready'; project: ProjectView | null };

/** Where a new project goes once saved: the role form, or its page. */
type AfterSave = 'role' | 'draft';

export interface ProjectFormProps {
  /** The project to edit; null for a new project. */
  projectId: string | null;
}

export function ProjectForm({ projectId }: ProjectFormProps) {
  const underNavBar = useScrollUnderNavBar();
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const isNew = projectId === null;

  const [load, setLoad] = useState<Load>(isNew ? { status: 'ready', project: null } : { status: 'loading' });
  const [form, setForm] = useState<ProjectEditValues>(EMPTY_PROJECT_EDIT_VALUES);
  // Edit: the form as the project loaded, what "unsaved" is measured against.
  const [loadedForm, setLoadedForm] = useState<ProjectEditValues | null>(null);
  // Which button's request is in flight: that one spins, the other waits.
  const [submitting, setSubmitting] = useState<AfterSave | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  // The project's type when the form opened: kept in the picker even if
  // archived, and the baseline for "did the type change".
  const [initialType, setInitialType] = useState<ProjectTypeChoice | null>(null);
  // Keys the server refused (PROJECT_TYPE_INVALID); no longer offered.
  const [refusedTypeKeys, setRefusedTypeKeys] = useState<ReadonlySet<string>>(() => new Set());
  // How many times the producer picked a type: a server error under the type
  // stays until they pick again.
  const [typePicks, setTypePicks] = useState(0);

  const project = load.status === 'ready' ? load.project : null;
  const formErrors = useFormErrors({
    order: PROJECT_EDIT_FIELDS,
    errors: load.status === 'ready' ? projectEditErrors(form, project, t, refusedTypeKeys) : {},
    values: {
      title: form.title,
      description: form.description,
      type: typePicks,
      location: form.location,
      [SCHEDULE_FIELDS.SHOOT_DATES]: form.schedule,
      [SCHEDULE_FIELDS.APPLY_DEADLINE]: form.applyDeadline,
    },
    scrollRef,
  });
  const { allowLeave } = useWizardLeaveGuard({
    step: PROJECT_WIZARD_STEPS.IDENTITY,
    isEditing: !isNew,
    hasUnsavedInput:
      hasUnsavedIdentityInput({ ...form, type: form.type?.key ?? null }) ||
      earliestShootIso(form.schedule) !== null ||
      form.applyDeadline !== null ||
      form.location.place !== null ||
      form.location.pin !== null,
  });
  // Edit project: leaving with unsaved changes asks "Discard your changes?"
  // (Back, the edge swipe, Android's back); held while a save is in flight.
  const { allowLeave: allowEditLeave } = useDiscardGuard({
    dirty: isFormDirty(loadedForm, form),
    busy: submitting !== null,
    enabled: !isNew && load.status === 'ready',
  });

  const backHref: Href = projectId ? `/projects/${projectId}` : '/(tabs)/projects';
  const onBack = () => safeBack(router, backHref);

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    (async () => {
      try {
        const loaded = await getProject(projectId);
        if (cancelled) return;
        // In review or finished, or a teammate without edit rights: nothing
        // here can be saved. Say so and go back to the project.
        if (!mayEditProject(loaded)) {
          toast.showError(t('projects.new.errors.notEditable'));
          safeBack(router, `/projects/${projectId}`);
          return;
        }
        const types = getProjectTypes();
        const type = choiceOfProject(loaded, types.index, types.support);
        setInitialType(type);
        const values = projectEditValuesFromProject(loaded, type);
        setForm(values);
        setLoadedForm(values);
        setLoad({ status: 'ready', project: loaded });
      } catch (err) {
        if (cancelled) return;
        toast.showServerError(err instanceof ApiError ? err.message : t('projects.errors.load'));
        safeBack(router, '/(tabs)/projects');
      }
    })();
    return () => {
      cancelled = true;
    };
    // Load once per project id: `toast`, `router` and `t` re-running this
    // would refetch and clobber a form mid-edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const onSubmit = async (after: AfterSave) => {
    if (load.status !== 'ready' || !formErrors.validate() || !form.type) return;
    // The body depends on the server (§3.7): wait for a recent check.
    setSubmitting(after);
    const { support } = await ensureProjectTypesFresh();
    setSubmitting(null);
    const result = projectSaveBody(form, { support, project, initialType });
    if (!result.ok) {
      if (result.reason === 'type') {
        // A type this server cannot be told (a new key, and no list there).
        formErrors.showServerErrors({ fields: { type: t(PROJECT_TYPE_ERROR_COPY.INVALID) }, message: null });
        return;
      }
      const { fields, orphans } = issuesToFieldErrors([...result.issues], t, {
        fields: PROJECT_EDIT_FIELDS,
        aliases: PROJECT_EDIT_ISSUE_ALIASES,
      });
      formErrors.showServerErrors({ fields, message: orphanMessage(orphans) });
      return;
    }
    const { body } = result;
    // A live call whose name, type, brief or place changes is hidden from
    // talent until a moderator approves it again. Say so first.
    if (projectSaveNeedsReview(project, form, body, initialType?.key ?? null)) {
      confirmSheet.show({
        anchor: `project-save-${after}`,
        title: t('projects.new.liveEditConfirmTitle'),
        message: t('projects.new.liveEditConfirmBody'),
        actions: [
          {
            label: t('projects.new.liveEditConfirmCta'),
            variant: 'primary',
            onPress: () => void save(body, after),
          },
        ],
        cancelLabel: t('common.cancel'),
      });
      return;
    }
    await save(body, after);
  };

  const save = async (body: ProjectSaveBody, after: AfterSave) => {
    setSubmitting(after);
    try {
      if (body.kind === 'update' && projectId && project) {
        const updated = await updateProject(projectId, body.data);
        if (project.status === ProjectStatuses.PUBLISHED && updated.status === ProjectStatuses.PENDING_REVIEW) {
          toast.showInfo(t('projects.new.backToReview'));
        } else {
          toast.showSuccess(t('projects.logistics.savedChanges'));
        }
        // Saved: leaving is not a discard.
        allowEditLeave();
        safeBack(router, `/projects/${projectId}`);
        return;
      }
      if (body.kind !== 'create') return;
      const created = await createProject(body.data);
      // Saved: leaving is not a "discard".
      allowLeave();
      router.replace({ pathname: '/projects/[id]', params: { id: created.id } } as never);
      if (after === 'draft') {
        toast.showSuccess(t('projects.new.draftSaved'));
        return;
      }
      // Next: the first role, over the project's page it returns to.
      router.push({ pathname: '/projects/[id]/role-builder', params: { id: created.id } } as never);
    } catch (err) {
      // The call moved into moderation (or was closed) since the form
      // opened: said above Save, like any refusal tied to no field.
      if (err instanceof ApiError && err.code === PROJECT_ERROR_CODES.NotEditable) {
        formErrors.setMessage(t('projects.new.errors.notEditable'));
        return;
      }
      if (err instanceof ApiError && err.code === PROJECT_ERROR_CODES.TypeInvalid) {
        // Said under the type; the list is re-read and the refused key is
        // no longer offered, so the producer picks again.
        const refusedKey = refusedProjectTypeKey(err) ?? form.type?.key ?? null;
        if (refusedKey) {
          const refused = new Set(refusedTypeKeys).add(refusedKey);
          setRefusedTypeKeys(refused);
          setForm((p) => ({ ...p, type: choiceAfterRefusal(p.type, initialType, refused) }));
        }
        void refreshProjectTypes();
      }
      // The deadline and shoot-date refusals, in the producer's words, under
      // their field (never the raw "shootStart cannot be in the past").
      const scheduleRefusal = err instanceof ApiError ? scheduleFieldError(err) : null;
      if (scheduleRefusal) {
        formErrors.showServerErrors({
          fields: { [scheduleRefusal.field]: t(scheduleRefusal.copyKey) },
          message: null,
        });
        return;
      }
      const mapped =
        err instanceof ApiError
          ? projectSaveFormErrors(err, t, { fields: PROJECT_EDIT_FIELDS, aliases: PROJECT_EDIT_ISSUE_ALIASES })
          : null;
      if (mapped) formErrors.showServerErrors(mapped);
      else toast.showError(t(isNew ? 'projects.new.errors.generic' : 'projects.edit.saveFailed'));
    } finally {
      setSubmitting(null);
    }
  };

  const setSchedule = (change: (schedule: ShootScheduleForm) => ShootScheduleForm) =>
    setForm((p) => ({ ...p, schedule: change(p.schedule) }));
  const setLocation = (location: ProjectLocationForm) => setForm((p) => ({ ...p, location }));
  const onPlacePicked = (value: LocationValue) => setLocation(pickPlace(form.location, value));
  // The pin's reverse geocode fills governorate and city when it names a
  // place we know, and always rewrites the street line; otherwise the
  // producer's own choice stays, and the toast says so.
  const onPinPicked = (picked: PickedLocation) => {
    setPickerOpen(false);
    const { form: next, notice } = dropPin(form.location, picked);
    setLocation(next);
    if (notice?.kind === PIN_PLACE_NOTICES.NO_MATCH) toast.showInfo(t('location.noMatch'));
    else if (notice?.kind === PIN_PLACE_NOTICES.NO_MATCH_PICK_PLACE) toast.showInfo(t('location.noMatchPickPlace'));
    else if (notice?.kind === PIN_PLACE_NOTICES.AUTO_FILLED) {
      toast.showInfo(
        t('location.autoFilled', { place: locationLabel(notice.place.city, notice.place.governorate, lang) }),
      );
    }
  };

  const required = scheduleIsRequired(project);
  // Cairo days, not the phone's: the same "today" the server judges by.
  const earliestPickable = calendarDayToLocalDate(todayCalendarDay());
  const shootDatesError = formErrors.errorFor(SCHEDULE_FIELDS.SHOOT_DATES);
  const { place, pin, addressLine } = form.location;

  return (
    <ProjectPage
      title={isNew ? t('projects.navTitles.new') : t('projects.new.editTitle')}
      backFallback={isNew ? undefined : backHref}
      onCancel={isNew ? onBack : undefined}
      underNavBar={load.status === 'ready'}
      bottomBar={
        <BottomBar>
          <FormMessage ref={formErrors.messageRef()} message={formErrors.message} />
          <ConfirmAnchor id="project-save-role">
            <Button
              label={isNew ? t('projects.new.saveAndContinue') : t('projects.new.saveChanges')}
              variant="primary"
              size="lg"
              fullWidth
              loading={submitting === 'role'}
              disabled={load.status !== 'ready' || submitting === 'draft'}
              onPress={() => void onSubmit('role')}
            />
          </ConfirmAnchor>
          {isNew ? (
            <ConfirmAnchor id="project-save-draft">
              <Button
                label={t('projects.new.saveDraft')}
                variant="ghost"
                size="md"
                fullWidth
                loading={submitting === 'draft'}
                disabled={submitting === 'role'}
                onPress={() => void onSubmit('draft')}
              />
            </ConfirmAnchor>
          ) : null}
        </BottomBar>
      }
      overlays={
        <LocationPickerModal
          visible={pickerOpen}
          initialPin={pin}
          governorate={place?.governorate ?? null}
          onCancel={() => setPickerOpen(false)}
          onConfirm={onPinPicked}
        />
      }
    >
      {load.status !== 'ready' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      ) : (
        <KeyboardScrollView
          {...underNavBar}
            ref={scrollRef}
            contentContainerStyle={{
              flexGrow: 1,
              paddingHorizontal: space[4],
              paddingTop: space[2],
              paddingBottom: space[8],
              gap: space[6],
            }}
            keyboardShouldPersistTaps="handled"
          >
            {/* A live call: what a save does to it, before anything is typed. */}
            {project?.status === ProjectStatuses.PUBLISHED ? (
              <Text variant="subhead" tone="secondary">
                {t('projects.new.editSubtitle')}
              </Text>
            ) : null}

            <Input
              label={t('projects.new.titleLabel')}
              placeholder={t('projects.new.titlePlaceholder')}
              value={form.title}
              onChangeText={(v) => setForm((p) => ({ ...p, title: v }))}
              ref={formErrors.inputRef('title')}
              onBlur={() => formErrors.blur('title')}
              error={formErrors.errorFor('title')}
              maxLength={120}
            />

            <ProjectTypePicker
              label={t('projects.new.typeLabel')}
              value={form.type}
              onChange={(type) => {
                setTypePicks((n) => n + 1);
                setForm((p) => ({ ...p, type }));
              }}
              keep={initialType?.key ?? null}
              exclude={refusedTypeKeys}
              error={formErrors.errorFor('type')}
              fieldRef={formErrors.fieldRef('type')}
            />

            {/* Governorate and city (public), then the optional map pin and
                its street line (private: shown to a talent only once their
                booking is confirmed). */}
            <Stack gap={3} ref={formErrors.fieldRef('location')} collapsable={false}>
              <FieldTitle label={t('projects.logistics.locationHeader')} />
              <LocationField
                mode={LOCATION_PICK_MODES.CITY}
                appearance={LOCATION_FIELD_APPEARANCES.ROW}
                label={t('projects.logistics.placeLabel')}
                placeholder={t('projects.logistics.placePlaceholder')}
                sheetTitle={t('location.pickerTitle')}
                value={place}
                onChange={onPlacePicked}
                error={formErrors.errorFor('location')}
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

            {/* Shoot days: continuous (start to end) or separate days. Flipping
                carries the selection over (switchShootMode). */}
            <Stack gap={3} ref={formErrors.fieldRef(SCHEDULE_FIELDS.SHOOT_DATES)} collapsable={false}>
              <FieldTitle label={t('projects.logistics.datesHeader')} required={required} />
              <Segment<ShootMode>
                value={form.schedule.mode}
                onChange={(mode) => setSchedule((schedule) => switchShootMode(schedule, mode))}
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
                  // e2e: its spoken label is the heading's own words ("Shoot dates").
                  testID="shoot-dates"
                  accessibilityLabel={t('projects.logistics.shootRangeLabel')}
                  start={form.schedule.shootStart}
                  end={form.schedule.shootEnd}
                  onChange={({ start, end }) =>
                    setSchedule((schedule) => ({ ...schedule, shootStart: start, shootEnd: end }))
                  }
                  placeholder={t('common.pickRange')}
                  helper={t('projects.logistics.datesHint')}
                  error={shootDatesError}
                  minDate={earliestPickable}
                />
              )}
            </Stack>

            {/* Quick picks counted back from the first shoot day, then the
                date itself. Not shown on a legacy live call with no deadline
                left to pick. */}
            {showsDeadline(form, project) ? (
              <Stack gap={3} ref={formErrors.fieldRef(SCHEDULE_FIELDS.APPLY_DEADLINE)} collapsable={false}>
                <FieldTitle label={t('projects.logistics.applyDeadlineLabel')} required={required} />
                <ApplyDeadlineField
                  value={form.applyDeadline}
                  onChange={(iso) => setForm((p) => ({ ...p, applyDeadline: iso }))}
                  shootStart={earliestShootIso(form.schedule)}
                  error={formErrors.errorFor(SCHEDULE_FIELDS.APPLY_DEADLINE)}
                />
              </Stack>
            ) : null}

            <Input
              label={t('projects.new.descriptionLabel')}
              placeholder={t('projects.new.descriptionPlaceholder')}
              value={form.description}
              onChangeText={(v) => setForm((p) => ({ ...p, description: v.slice(0, 5000) }))}
              ref={formErrors.inputRef('description')}
              onBlur={() => formErrors.blur('description')}
              error={formErrors.errorFor('description')}
              multiline
              maxLength={5000}
            />
          </KeyboardScrollView>
      )}
    </ProjectPage>
  );
}

/**
 * A field group's title: headline, sentence case. A required group says so
 * in words beside the title, not with a colour or a bare asterisk, and the
 * heading is read as one phrase.
 */
function FieldTitle({ label, required = false }: { label: string; required?: boolean }) {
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
