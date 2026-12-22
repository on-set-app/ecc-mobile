// Relative imports: jest's logic project resolves no path aliases.
import type { TFunction } from 'i18next';
import type { ZodIssue } from 'zod';

import { AddRoleInput, UpdateRoleInput, type RoleView } from '../shared/dto/project';
import {
  RoleAgeGroups,
  RoleGenderValues,
  type Dialect,
  type RoleAgeGroup,
  type RoleGender,
  type RolePayStatus,
  type TalentCategory,
} from '../shared/enums';
import { numberRange } from './bidi';
import {
  issuesToFieldErrors,
  orphanMessage,
  type FieldErrorMap,
  type ServerFormErrors,
} from './form-errors';
import { PROJECT_ERROR_CODES } from './project-error-codes';
import { projectSaveFormErrors } from './project-save-error';
import {
  SERVER_ERROR_MIN_STATUS,
  STATUS_REQUEST_TIMEOUT,
  STATUS_TOO_MANY_REQUESTS,
} from './profile-load-error';
import { ROLE_ADD_REFUSED_COPY, isRoleAddDeadlineRefusal } from './role-add-window';
import { kidRoleAgeOutOfRange, roleAgeBelowFloor } from './role-age-rule';
import {
  isRoleAgeBelowAdult,
  roleKidAgeRangeField,
  roleRangeConflictField,
  roleSaveErrorKind,
  type RoleRangeMaxField,
} from './role-error-codes';
import {
  LOOK_MEASURES,
  RANGE_INPUT_ERRORS,
  ROLE_LOOK_BOUNDS,
  clearEmptyRangeSides,
  parseRangeInput,
  type LookMeasure,
  type RangeInputError,
} from './role-look';
import { ROLE_SKILLS_MAX, hasSkillOverlap } from './role-skills';
import { localizeRefineMessage } from './zod-i18n';

// =============================================================================
// Role builder form — the state, the checks and where every refusal goes.
// -----------------------------------------------------------------------------
// Pure, so every rule is testable without a render harness. The screen
// (app/projects/[id]/role-builder.tsx) renders; this module decides.
//
// QA 2026-12-17 (owner, on device): adding a role, filling every field and
// tapping Add added nothing and showed nothing. Every way Add can fail now
// ends on the form, in the sheet the producer is looking at:
//   - a client check names its field;
//   - the body is checked against the same schema the server uses before it
//     is sent, and a schema issue names its field (skills, dialects and pay
//     status included — they had no error slot before);
//   - a refusal from the server goes under its field, or is the one form
//     message under the Add button. Never a toast: the role builder is an
//     iOS modal sheet, and the toast host is drawn in the app root, under it.
// =============================================================================

export interface RoleFormState {
  title: string;
  headcount: string; // string in form, parsed to number on submit
  // Production round 1 (decision 4): a role asks for men or women and must
  // say which. Null only until the producer picks — a legacy OTHER / unset
  // row seeds as null and has to be answered before it can be saved.
  gender: RoleGender | null;
  ageMin: string;
  ageMax: string;
  // B7: who the role is for. Offered only while the guardian switch is on
  // (Adults 18+ | Guardian-managed minors only); otherwise every save says
  // ADULT, as before.
  ageGroup: RoleAgeGroup;
  // Production round 2 (decision 14): optional look ranges, empty = open.
  heightMin: string;
  heightMax: string;
  weightMin: string;
  weightMax: string;
  category: TalentCategory | null;
  requiredSkills: string[];
  preferredSkills: string[];
  dialects: Set<Dialect>;
  payStatus: RolePayStatus;
  payAmountEgp: string;
  description: string;
}

export const ROLE_MAX_DIALECTS = 5;
export const ROLE_MAX_PAY_EGP = 10_000_000;
/** Matches `.max(60)` on each skill in both role DTOs. */
export const ROLE_SKILL_MAX_CHARS = 60;

// Factory — never share mutable references (Set, []) across mounts. A const
// at module scope would be reused as the same reference across every
// useState(initial) call, leaking mutations between concurrent role-builder
// screens or between mount/unmount/remount cycles.
export const makeInitialRoleForm = (): RoleFormState => ({
  title: '',
  headcount: '1',
  gender: null,
  ageMin: '',
  ageMax: '',
  ageGroup: RoleAgeGroups.ADULT,
  heightMin: '',
  heightMax: '',
  weightMin: '',
  weightMax: '',
  category: null,
  requiredSkills: [],
  preferredSkills: [],
  dialects: new Set(),
  payStatus: 'PAID',
  payAmountEgp: '',
  description: '',
});

function isRoleGender(value: string | null): value is RoleGender {
  return value !== null && (RoleGenderValues as readonly string[]).includes(value);
}

const numberText = (value: number | null): string => (value !== null ? String(value) : '');

export function roleViewToForm(role: RoleView): RoleFormState {
  return {
    title: role.title,
    headcount: String(role.headcount),
    // OTHER and null are no longer answers a role can give; start unselected
    // so the producer has to choose before saving.
    gender: isRoleGender(role.gender) ? role.gender : null,
    ageMin: numberText(role.ageMin),
    ageMax: numberText(role.ageMax),
    ageGroup: role.ageGroup === RoleAgeGroups.KID ? RoleAgeGroups.KID : RoleAgeGroups.ADULT,
    heightMin: numberText(role.heightMinCm),
    heightMax: numberText(role.heightMaxCm),
    weightMin: numberText(role.weightMinKg),
    weightMax: numberText(role.weightMaxKg),
    category: role.category,
    requiredSkills: [...role.requiredSkills],
    preferredSkills: [...role.preferredSkills],
    dialects: new Set(role.dialects),
    // Legacy DEFERRED / BARTER read as UNPAID — the only other answer the
    // builder offers, and what the data migration maps them to.
    payStatus: role.payStatus === 'PAID' ? 'PAID' : 'UNPAID',
    payAmountEgp:
      role.payStatus === 'PAID' && role.payAmountEgp !== null ? String(role.payAmountEgp) : '',
    description: role.description,
  };
}

/**
 * Every field that can carry an error, in screen order — the first bad one
 * is the one scrolled to. Each has a place on screen that shows its error.
 */
export const ROLE_FORM_FIELDS = [
  'title',
  'category',
  'headcount',
  'gender',
  'ageMin',
  'ageMax',
  'heightMin',
  'heightMax',
  'weightMin',
  'weightMax',
  'requiredSkills',
  'preferredSkills',
  'dialects',
  'description',
  'payStatus',
  'payAmountEgp',
] as const satisfies readonly (keyof RoleFormState)[];

export type RoleFormField = (typeof ROLE_FORM_FIELDS)[number];

export type RoleFieldErrors = FieldErrorMap<RoleFormField>;

/** Where the role schema's paths (client or server) sit on this form. */
export const ROLE_ISSUE_ALIASES: Readonly<Record<string, RoleFormField>> = {
  heightMinCm: 'heightMin',
  heightMaxCm: 'heightMax',
  weightMinKg: 'weightMin',
  weightMaxKg: 'weightMax',
  // A set-3 server also reads the role's targets as `categories`.
  categories: 'category',
  // The age group is picked, never typed: its refusals are about the ages.
  ageGroup: 'ageMin',
};

/** A 409 merged-range refusal, as the form box to mark. */
const CONFLICT_FORM_KEY = {
  ageMax: 'ageMax',
  heightMaxCm: 'heightMax',
  weightMaxKg: 'weightMax',
} as const satisfies Record<RoleRangeMaxField, RoleFormField>;

/** The form boxes of each look measure. */
const LOOK_FORM_KEYS = {
  [LOOK_MEASURES.HEIGHT]: { min: 'heightMin', max: 'heightMax' },
  [LOOK_MEASURES.WEIGHT]: { min: 'weightMin', max: 'weightMax' },
} as const satisfies Record<LookMeasure, { min: RoleFormField; max: RoleFormField }>;

/**
 * The checked form, before the schema: a superset of AddRoleInput. The edit
 * path needs `payAmountEgp: number | null` (to clear the column when flipping
 * away from PAID), the create path `number | undefined`.
 */
export type RoleRawPatch = Omit<AddRoleInput, 'payAmountEgp'> & {
  payAmountEgp: number | null | undefined;
};

export type RoleFormCheck =
  | { readonly ok: true; readonly patch: RoleRawPatch }
  | { readonly ok: false; readonly errors: RoleFieldErrors };

const skillListBad = (skills: readonly string[]): boolean =>
  skills.length > ROLE_SKILLS_MAX ||
  skills.some((skill) => {
    const length = skill.trim().length;
    return length === 0 || length > ROLE_SKILL_MAX_CHARS;
  });

function checkAges(form: RoleFormState, t: TFunction, errors: RoleFieldErrors, forMinors: boolean) {
  const ageMin = form.ageMin.trim() ? Number.parseInt(form.ageMin, 10) : undefined;
  const ageMax = form.ageMax.trim() ? Number.parseInt(form.ageMax, 10) : undefined;
  if (
    (ageMin !== undefined && (Number.isNaN(ageMin) || ageMin < 0 || ageMin > 120)) ||
    (ageMax !== undefined && (Number.isNaN(ageMax) || ageMax < 0 || ageMax > 120)) ||
    (ageMin !== undefined && ageMax !== undefined && ageMin > ageMax)
  ) {
    errors.ageMin = t('projects.role.errors.ageRange');
    errors.ageMax = t('projects.role.errors.ageRange');
  }
  if (forMinors) {
    // B7: a role for guardian-managed minors needs an upper age, and both
    // bounds at most 17.
    const kid = kidRoleAgeOutOfRange(ageMin, ageMax);
    if (!errors.ageMin && kid.ageMin) errors.ageMin = t('projects.role.errors.kidAgeRange');
    if (!errors.ageMax && kid.ageMax) errors.ageMax = t('projects.role.errors.kidAgeRange');
    return { ageMin, ageMax };
  }
  // Every other role is 18+: each bound below the floor carries the line itself.
  if (!errors.ageMin && roleAgeBelowFloor(ageMin, undefined)) {
    errors.ageMin = t('projects.role.errors.adultAgeFloor');
  }
  if (!errors.ageMax && roleAgeBelowFloor(undefined, ageMax)) {
    errors.ageMax = t('projects.role.errors.adultAgeFloor');
  }
  return { ageMin, ageMax };
}

function checkLook(form: RoleFormState, t: TFunction, errors: RoleFieldErrors) {
  // Decision 14: the look ranges, checked the way the server will.
  const lookError = (measure: LookMeasure, error: RangeInputError | null) => {
    if (error === null) return undefined;
    if (error === RANGE_INPUT_ERRORS.ORDER) return t('projects.role.errors.rangeOrder');
    const bounds = ROLE_LOOK_BOUNDS[measure];
    return t(`projects.role.errors.${measure}Bounds`, {
      range: numberRange(bounds.min, bounds.max),
    });
  };
  const height = parseRangeInput(form.heightMin, form.heightMax, ROLE_LOOK_BOUNDS.height);
  const weight = parseRangeInput(form.weightMin, form.weightMax, ROLE_LOOK_BOUNDS.weight);
  for (const [measure, range] of [
    [LOOK_MEASURES.HEIGHT, height],
    [LOOK_MEASURES.WEIGHT, weight],
  ] as const) {
    const keys = LOOK_FORM_KEYS[measure];
    const minError = lookError(measure, range.minError);
    const maxError = lookError(measure, range.maxError);
    if (minError) errors[keys.min] = minError;
    if (maxError) errors[keys.max] = maxError;
  }
  return { height, weight };
}

function checkLists(form: RoleFormState, t: TFunction, errors: RoleFieldErrors) {
  if (skillListBad(form.requiredSkills)) errors.requiredSkills = t('projects.role.errors.skills');
  if (skillListBad(form.preferredSkills)) {
    errors.preferredSkills = t('projects.role.errors.skills');
  } else if (hasSkillOverlap(form.requiredSkills, form.preferredSkills)) {
    // The schema reports the overlap on preferredSkills; so does the form.
    errors.preferredSkills = t('projects.role.errors.skillsOverlap');
  }
  if (form.dialects.size > ROLE_MAX_DIALECTS) errors.dialects = t('projects.role.errors.dialects');
}

/**
 * A role for guardian-managed minors: picked, and the guardian switch on.
 * With the switch off a role is always for adults.
 */
export function roleIsForMinors(form: Pick<RoleFormState, 'ageGroup'>, guardianMinors: boolean): boolean {
  return guardianMinors && form.ageGroup === RoleAgeGroups.KID;
}

/**
 * Every client check, recomputed on each render: the errors, or the patch
 * to send. `guardianMinors` is the server's switch (B7): off, the form
 * checks and sends exactly what it did before.
 */
export function checkRoleForm(form: RoleFormState, t: TFunction, guardianMinors = false): RoleFormCheck {
  const forMinors = roleIsForMinors(form, guardianMinors);
  const errors: RoleFieldErrors = {};
  const title = form.title.trim();
  if (title.length < 2 || title.length > 120) errors.title = t('projects.role.errors.title');
  if (!form.category) errors.category = t('projects.role.errors.category');
  if (!form.gender) errors.gender = t('projects.role.errors.gender');
  const headcount = Number.parseInt(form.headcount, 10);
  if (!Number.isFinite(headcount) || headcount < 1 || headcount > 99) {
    errors.headcount = t('projects.role.errors.headcount');
  }
  const { ageMin, ageMax } = checkAges(form, t, errors, forMinors);
  const { height, weight } = checkLook(form, t, errors);
  checkLists(form, t, errors);
  const description = form.description.trim();
  if (description.length < 10 || description.length > 5000) {
    errors.description = t('projects.role.errors.description');
  }
  // Production round 1: the amount is optional even when PAID — a paid
  // role without a figure reads "Paid". Only a typed value is checked, and
  // it must be positive: PAID + 0 EGP is a contradiction, not an amount.
  let payAmountEgp: number | null = null;
  if (form.payStatus === 'PAID' && form.payAmountEgp.trim()) {
    const v = Number.parseInt(form.payAmountEgp, 10);
    if (!Number.isFinite(v) || v <= 0 || v > ROLE_MAX_PAY_EGP) {
      errors.payAmountEgp = t('projects.role.errors.payAmount');
    } else {
      payAmountEgp = v;
    }
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    patch: {
      title,
      headcount,
      gender: form.gender as RoleGender, // safe — checked above
      ageMin,
      ageMax,
      heightMinCm: height.min ?? undefined,
      heightMaxCm: height.max ?? undefined,
      weightMinKg: weight.min ?? undefined,
      weightMaxKg: weight.max ?? undefined,
      category: form.category as TalentCategory, // safe — checked above
      requiredSkills: form.requiredSkills,
      preferredSkills: form.preferredSkills,
      // With the guardian switch off there is no age group to pick, so every
      // save says ADULT (decision 2026-11-02) and a legacy KID row becomes
      // ADULT. With it on, the producer's pick (B7).
      ageGroup: forMinors ? RoleAgeGroups.KID : RoleAgeGroups.ADULT,
      dialects: Array.from(form.dialects),
      payStatus: form.payStatus,
      payAmountEgp: form.payStatus === 'PAID' ? (payAmountEgp ?? undefined) : undefined,
      description,
    },
  };
}

/** Schema issues (the client's parse or the server's echo) on this form's fields. */
export function roleIssuesToFormErrors(
  issues: readonly ZodIssue[],
  t: TFunction,
): ServerFormErrors<RoleFormField> {
  const { fields, orphans } = issuesToFieldErrors(issues, t, {
    fields: ROLE_FORM_FIELDS,
    aliases: ROLE_ISSUE_ALIASES,
  });
  return { fields, message: orphanMessage(orphans) };
}

export type RoleSaveBody =
  | { readonly ok: true; readonly body: AddRoleInput }
  | { readonly ok: false; readonly errors: ServerFormErrors<RoleFormField> };

export type RoleUpdateBody =
  | { readonly ok: true; readonly body: UpdateRoleInput }
  | { readonly ok: false; readonly errors: ServerFormErrors<RoleFormField> };

/** POST body, checked against AddRoleInput before it is sent. */
export function roleCreateBody(patch: RoleRawPatch, t: TFunction): RoleSaveBody {
  const parsed = AddRoleInput.safeParse({ ...patch, payAmountEgp: patch.payAmountEgp ?? undefined });
  return parsed.success
    ? { ok: true, body: parsed.data }
    : { ok: false, errors: roleIssuesToFormErrors(parsed.error.issues, t) };
}

/**
 * PATCH body. Not PAID sends `payAmountEgp: null` so the merged-state
 * invariant on the server can never be tripped by a flip-without-clear
 * (§3.11 of the UX spec); an emptied age / height / weight box is sent as
 * null, since an absent key would leave the stored bound in place.
 */
export function roleUpdateBody(patch: RoleRawPatch, t: TFunction): RoleUpdateBody {
  const parsed = UpdateRoleInput.safeParse(
    clearEmptyRangeSides({
      ...patch,
      payAmountEgp: patch.payStatus === 'PAID' ? (patch.payAmountEgp ?? null) : null,
    }),
  );
  return parsed.success
    ? { ok: true, body: parsed.data }
    : { ok: false, errors: roleIssuesToFormErrors(parsed.error.issues, t) };
}

/**
 * B7: a role for minors needs a verified project owner (403
 * PRODUCER_NOT_VERIFIED). The form says so calmly and offers verification.
 */
export function roleSaveNeedsVerification(refusal: { readonly code?: string } | null, forMinors: boolean): boolean {
  return forMinors && refusal?.code === PROJECT_ERROR_CODES.ProducerNotVerified;
}

/** A refused role save, as far as the form cares (ApiError's fields). */
export interface RoleSaveRefusal {
  readonly status: number;
  readonly code?: string;
  readonly message: string;
  readonly params?: Record<string, unknown>;
}

const messageOnly = (message: string): ServerFormErrors<RoleFormField> => ({
  fields: {},
  message,
});

/**
 * Refusals with their own words. None says "try again": sending the same
 * role again cannot change the answer.
 */
export const ROLE_SAVE_CODE_COPY: Readonly<Record<string, string>> = {
  [PROJECT_ERROR_CODES.RolesFrozen]: 'projects.role.errors.rolesFrozen',
  [PROJECT_ERROR_CODES.ProducerNotVerified]: 'projects.review.errors.notVerified',
};

/**
 * The call is in review or closed. On Add there is no role yet, so it is
 * said about the call; on Edit, about the role.
 */
const NOT_EDITABLE_COPY = {
  add: 'projects.logistics.errors.notEditable',
  edit: 'projects.role.errors.roleNotEditable',
} as const;

/** Statuses where sending again can work: no answer, too many, the server's own failure. */
const isRetryable = (status: number) =>
  status === STATUS_REQUEST_TIMEOUT ||
  status === STATUS_TOO_MANY_REQUESTS ||
  status >= SERVER_ERROR_MIN_STATUS;

/**
 * A failed save, placed on the form: under a field when one is named, else
 * as the one form message. Never null — nothing about a failed Add is left
 * to a toast. `refusal` is null when the request got no answer (offline) or
 * failed outside the API.
 */
export function roleSaveFailureToFormErrors(
  refusal: RoleSaveRefusal | null,
  t: TFunction,
  isEdit: boolean,
  forMinors = false,
): ServerFormErrors<RoleFormField> {
  const saveFailed = t(isEdit ? 'projects.role.errors.saveEdit' : 'projects.role.errors.saveCreate');
  if (!refusal) return messageOnly(saveFailed);
  const notEditable = t(isEdit ? NOT_EDITABLE_COPY.edit : NOT_EDITABLE_COPY.add);
  if (refusal.code === PROJECT_ERROR_CODES.NotEditable) return messageOnly(notEditable);
  // Our words only: the server's text is developer English, and the same
  // code also answers a reopen.
  if (isRoleAddDeadlineRefusal(refusal, isEdit)) return messageOnly(t(ROLE_ADD_REFUSED_COPY));
  if (roleSaveNeedsVerification(refusal, forMinors)) return messageOnly(t('projects.role.errors.kidNotVerified'));
  const coded = refusal.code ? ROLE_SAVE_CODE_COPY[refusal.code] : undefined;
  if (coded) return messageOnly(t(coded));
  // A refusal retrying cannot fix: say so without "try again".
  const refused = t('projects.role.errors.refused');
  const kind = roleSaveErrorKind(refusal);
  if (kind === 'notEditable') return messageOnly(notEditable);
  if (kind === 'crossState') {
    // A range the server checked against the stored row marks its box, in
    // the user's words; any other is said above the form.
    const conflictField = roleRangeConflictField(refusal.message);
    const localized = localizeRefineMessage(refusal.message, t);
    if (conflictField) {
      return {
        fields: { [CONFLICT_FORM_KEY[conflictField]]: localized ?? t('projects.role.errors.rangeOrder') },
        message: null,
      };
    }
    return messageOnly(localized ?? t('projects.role.errors.crossState', { detail: refusal.message }));
  }
  if (isRoleAgeBelowAdult(refusal)) {
    return { fields: { ageMin: t('projects.role.errors.adultAgeFloor') }, message: null };
  }
  const kidAgeField = roleKidAgeRangeField(refusal);
  if (kidAgeField) {
    return { fields: { [kidAgeField]: t('projects.role.errors.kidAgeRange') }, message: null };
  }
  if (refusal.status === 400) {
    // Server-side Zod echo, translated (never the raw English).
    const mapped = projectSaveFormErrors(refusal, t, {
      fields: ROLE_FORM_FIELDS,
      aliases: ROLE_ISSUE_ALIASES,
    });
    if (mapped && (Object.keys(mapped.fields).length > 0 || mapped.message)) return mapped;
    return messageOnly(refused);
  }
  if (refusal.status === 404) return messageOnly(t('projects.role.errors.notFound'));
  return messageOnly(isRetryable(refusal.status) ? saveFailed : refused);
}
