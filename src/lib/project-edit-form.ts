import type { TFunction } from 'i18next';
import type { ZodIssue } from 'zod';

import {
  CreateProjectInput,
  UpdateProjectInput,
  type ProjectView,
} from '../shared/dto/project';
import { ProjectStatuses, ShootModes } from '../shared/enums';

import {
  APPLY_DEADLINE_ISSUES,
  DEADLINE_ISSUE_COPY,
  SCHEDULE_FIELDS,
  SHOOT_DATES_REQUIRED_COPY,
  isDeadlineUnsettable,
  validateScheduleForm,
} from './apply-deadline';
import type { FieldErrorMap } from './form-errors';
import { projectEditNeedsReview, type ProjectReviewedFields } from './live-edit-review';
import { projectIdentityErrors, projectIdentityInput } from './project-identity-form';
import { locationFormFromProject, locationPatch, type ProjectLocationForm } from './project-location-form';
import type { ProjectTypeSupport } from './project-type-store';
import type { ProjectTypeChoice } from './project-types';
import {
  buildScheduleEditPatch,
  buildSchedulePatch,
  earliestShootIso,
  scheduleFormFromProject,
  type ShootScheduleForm,
} from './shoot-days';

// =============================================================================
// Edit project — ONE form for a project's details, dates and location.
// -----------------------------------------------------------------------------
// It replaces the three places that edited a project: the details form
// (/projects/new?id=), Dates & location (/projects/[id]/logistics, a wizard
// step and, with ?mode=edit, a live call's schedule editor) and Project
// settings' rows that opened them. New project uses the same form.
//
// Fields, in screen order: name, type, location (governorate and city, and
// the private map pin), shoot dates, application deadline, brief.
//
// The server's rules, kept:
//   - A live call (PUBLISHED) must keep its shoot dates and a deadline; the
//     day rules run only on what moved (SET1-CONTRACT §G "On update"), and a
//     legacy call whose shoot started without a deadline is asked for none
//     (isDeadlineUnsettable).
//   - A draft (or a project needing changes, or a new one) may be saved
//     without dates, a deadline or a place: submit asks for them (the review
//     screen lists what is missing and leads back here). What is entered is
//     day-checked, as on the old wizard step.
//   - An edit sends the type only when it changed, the schedule fields only
//     when they moved, and the place only when it moved (a location is never
//     cleared). A new project sends only what was entered.
//   - Changing a live call's name, type, brief or place sends it back to
//     review: the form asks first (projectSaveNeedsReview).
//   - A project in review or finished cannot be edited (409
//     PROJECT_NOT_EDITABLE): the page offers no Edit there, and a refusal is
//     said above Save.
// =============================================================================

/** The form's fields in screen order: the first one in error is revealed. */
export const PROJECT_EDIT_FIELDS = [
  'title',
  'type',
  'location',
  SCHEDULE_FIELDS.SHOOT_DATES,
  SCHEDULE_FIELDS.APPLY_DEADLINE,
  'description',
] as const;

export type ProjectEditField = (typeof PROJECT_EDIT_FIELDS)[number];

/** Where the project schema's paths (and the server's) sit on this form. */
export const PROJECT_EDIT_ISSUE_ALIASES: Readonly<Record<string, ProjectEditField>> = {
  typeKey: 'type',
  shootStart: SCHEDULE_FIELDS.SHOOT_DATES,
  shootEnd: SCHEDULE_FIELDS.SHOOT_DATES,
  shootDays: SCHEDULE_FIELDS.SHOOT_DATES,
  shootMode: SCHEDULE_FIELDS.SHOOT_DATES,
  city: 'location',
  governorate: 'location',
  lat: 'location',
  lng: 'location',
  addressLine: 'location',
};

export interface ProjectEditValues {
  readonly title: string;
  readonly type: ProjectTypeChoice | null;
  readonly description: string;
  readonly schedule: ShootScheduleForm;
  /** When applications stop; null until one is picked. */
  readonly applyDeadline: string | null;
  readonly location: ProjectLocationForm;
}

export const EMPTY_PROJECT_EDIT_VALUES: ProjectEditValues = {
  title: '',
  type: null,
  description: '',
  schedule: { mode: ShootModes.Range, shootStart: null, shootEnd: null, shootDays: [] },
  applyDeadline: null,
  location: { place: null, pin: null, addressLine: null },
};

/** The form for a saved project; `type` is its type as the picker holds it. */
export function projectEditValuesFromProject(
  project: ProjectView,
  type: ProjectTypeChoice,
): ProjectEditValues {
  return {
    title: project.title,
    type,
    description: project.description,
    schedule: scheduleFormFromProject(project),
    applyDeadline: project.applyDeadline,
    location: locationFormFromProject(project),
  };
}

/** The project as loaded, for an edit; null for a new project. */
export type EditedProject = Pick<
  ProjectView,
  | 'status'
  | 'type'
  | 'title'
  | 'description'
  | 'city'
  | 'governorate'
  | 'addressLine'
  | 'lat'
  | 'lng'
  | 'shootMode'
  | 'shootDays'
  | 'shootStart'
  | 'shootEnd'
  | 'applyDeadline'
>;

/** A live call must keep its dates and a deadline; anything else may wait for submit. */
export function scheduleIsRequired(project: Pick<ProjectView, 'status'> | null): boolean {
  return project !== null && project.status === ProjectStatuses.PUBLISHED;
}

/** Whether anything schedule-shaped was entered (a draft checks only then). */
function hasScheduleInput(values: Pick<ProjectEditValues, 'schedule' | 'applyDeadline'>): boolean {
  const { schedule } = values;
  return (
    earliestShootIso(schedule) !== null ||
    schedule.shootEnd !== null ||
    values.applyDeadline !== null
  );
}

/**
 * Whether the deadline field is shown: not on a live call whose shoot has
 * started with no deadline (none could pass the day rules, and the server
 * asks for none).
 */
export function showsDeadline(values: Pick<ProjectEditValues, 'schedule'>, project: EditedProject | null): boolean {
  return !(scheduleIsRequired(project) && isDeadlineUnsettable({ schedule: values.schedule, loaded: project }));
}

/**
 * One message per field that would be refused right now: the name, type and
 * brief always; the dates and deadline as the project's state asks (see the
 * header). `refused` holds the type keys the server refused.
 */
export function projectEditErrors(
  values: ProjectEditValues,
  project: EditedProject | null,
  t: TFunction,
  refused?: ReadonlySet<string>,
  now: Date = new Date(),
): FieldErrorMap<ProjectEditField> {
  const out: FieldErrorMap<ProjectEditField> = { ...projectIdentityErrors(values, t, refused) };
  const required = scheduleIsRequired(project);
  if (!required && !hasScheduleInput(values)) return out;
  // A live call: only what moved is day-checked. A draft: the same, against
  // what it holds, so a stale draft can still fix its name. A new project:
  // everything entered.
  const issues = validateScheduleForm({
    schedule: values.schedule,
    applyDeadline: values.applyDeadline,
    loaded: project,
    now,
  });
  const shootDates =
    !required && issues.shootDates === SHOOT_DATES_REQUIRED_COPY ? null : issues.shootDates;
  const deadline =
    !required && issues.applyDeadline === APPLY_DEADLINE_ISSUES.REQUIRED ? null : issues.applyDeadline;
  if (shootDates) out[SCHEDULE_FIELDS.SHOOT_DATES] = t(shootDates);
  if (deadline) out[SCHEDULE_FIELDS.APPLY_DEADLINE] = t(DEADLINE_ISSUE_COPY[deadline]);
  return out;
}

export type ProjectSaveBody =
  | { readonly kind: 'create'; readonly data: CreateProjectInput }
  | { readonly kind: 'update'; readonly data: UpdateProjectInput };

export type ProjectSaveBodyResult =
  | { readonly ok: true; readonly body: ProjectSaveBody }
  /** The picked type cannot be said to this server: the producer picks again. */
  | { readonly ok: false; readonly reason: 'type' }
  /** The schema refused the body: its issues, to place under their fields. */
  | { readonly ok: false; readonly reason: 'schema'; readonly issues: readonly ZodIssue[] };

export interface ProjectSaveTarget {
  /** The type list's support on this server (project-type-store). */
  readonly support: ProjectTypeSupport;
  /** The project as loaded; null for a new project. */
  readonly project: EditedProject | null;
  /** The project's type when the form opened; null for a new project. */
  readonly initialType: ProjectTypeChoice | null;
}

/** A new project's schedule and place: only what was entered. */
function createExtras(values: ProjectEditValues) {
  const schedule = buildSchedulePatch(values.schedule);
  const scheduleFields =
    schedule.shootMode === ShootModes.Days
      ? schedule
      : schedule.shootStart && schedule.shootEnd
        ? { shootMode: schedule.shootMode, shootStart: schedule.shootStart, shootEnd: schedule.shootEnd }
        : {};
  const { place, pin, addressLine } = values.location;
  return {
    ...scheduleFields,
    ...(values.applyDeadline ? { applyDeadline: values.applyDeadline } : {}),
    ...(place?.city ? { governorate: place.governorate, city: place.city } : {}),
    ...(pin ? { lat: pin.lat, lng: pin.lng } : {}),
    ...(pin && addressLine ? { addressLine } : {}),
  };
}

/** An edit's schedule and place: only what moved against what was loaded. */
function updateExtras(values: ProjectEditValues, project: EditedProject) {
  // With no deadline left to pick (a legacy live call), the stored one
  // (none) is kept as it is.
  const deadline = showsDeadline(values, project) ? values.applyDeadline : project.applyDeadline;
  return {
    ...buildScheduleEditPatch(values.schedule, deadline, project),
    ...locationPatch(values.location, project),
  };
}

/**
 * The body this form sends, parsed by the shared schema: CreateProjectInput
 * for a new project, UpdateProjectInput for an edit.
 */
export function projectSaveBody(values: ProjectEditValues, target: ProjectSaveTarget): ProjectSaveBodyResult {
  const identity = projectIdentityInput(values, {
    support: target.support,
    initial: target.project ? target.initialType : null,
  });
  if (!identity) return { ok: false, reason: 'type' };
  if (target.project) {
    const parsed = UpdateProjectInput.safeParse({ ...identity, ...updateExtras(values, target.project) });
    return parsed.success
      ? { ok: true, body: { kind: 'update', data: parsed.data } }
      : { ok: false, reason: 'schema', issues: parsed.error.issues };
  }
  const parsed = CreateProjectInput.safeParse({ ...identity, ...createExtras(values) });
  return parsed.success
    ? { ok: true, body: { kind: 'create', data: parsed.data } }
    : { ok: false, reason: 'schema', issues: parsed.error.issues };
}

/**
 * Whether saving this body takes a live call off talent's screens until a
 * moderator approves it again: its name, type, brief or place changed. Only
 * a live call is asked; a draft is reviewed when it is submitted.
 */
export function projectSaveNeedsReview(
  project: EditedProject | null,
  values: ProjectEditValues,
  body: ProjectSaveBody,
  initialTypeKey: string | null,
): boolean {
  if (!project || body.kind !== 'update' || project.status !== ProjectStatuses.PUBLISHED) return false;
  const before: ProjectReviewedFields = {
    title: project.title,
    description: project.description,
    type: initialTypeKey ?? project.type,
    city: project.city,
    governorate: project.governorate,
  };
  return projectEditNeedsReview(before, {
    title: values.title,
    description: values.description,
    type: values.type?.key ?? before.type,
    city: body.data.city,
    governorate: body.data.governorate,
  });
}
