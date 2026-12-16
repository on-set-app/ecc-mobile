import type { TFunction } from 'i18next';

import {
  VALIDATION_FAILED_CODE,
  issuesToFieldErrors,
  orphanMessage,
  zodIssuesOf,
  type FieldErrorMap,
  type IssueFieldOptions,
  type ServerFormErrors,
} from './form-errors';
import { PROJECT_ERROR_CODES } from './project-error-codes';
import { formatZodIssues } from './zod-i18n';

// =============================================================================
// Project save errors — server refusals in the producer's language.
// -----------------------------------------------------------------------------
// QA 2026-11-02: the wizard toasted the server's raw text ("shootStart cannot
// be in the past"). A validation failure carries its Zod issues in `params`,
// which the same translator the client-side check uses can render; the known
// domain codes get their own copy. Kept free of api.ts so it stays testable.
//
// Round 4 (F): a form screen places each refusal under its field instead
// (`projectSaveFormErrors`); what has no field on that form becomes the one
// message above its primary button.
// =============================================================================

export { VALIDATION_FAILED_CODE };

interface ServerErrorLike {
  readonly code?: string;
  readonly params?: Record<string, unknown>;
}

/**
 * The form field each known code is about, by the name project forms use
 * for it. A form without that field shows the line as its form message.
 */
export const PROJECT_SAVE_ERROR_FIELDS = {
  SHOOT_DATES: 'shootDates',
  APPLY_DEADLINE: 'applyDeadline',
  LOCATION: 'location',
  TYPE: 'type',
} as const satisfies Record<string, string>;

/** Round 4 set 3 (§3.3): the project-type refusals' words. */
export const PROJECT_TYPE_ERROR_COPY = {
  INVALID: 'projects.typePicker.errors.invalid',
  ARCHIVED: 'projects.typePicker.errors.archived',
  DUPLICATE: 'projects.typePicker.errors.duplicate',
  STALE_ORDER: 'projects.typePicker.errors.staleOrder',
} as const satisfies Record<string, string>;

/** The key a PROJECT_TYPE_INVALID refusal names (`params.typeKey`), if any. */
export function refusedProjectTypeKey(err: ServerErrorLike): string | null {
  if (err.code !== PROJECT_ERROR_CODES.TypeInvalid) return null;
  const key = err.params?.typeKey;
  return typeof key === 'string' && key.length > 0 ? key : null;
}

interface CodeLine {
  readonly field: string | null;
  readonly line: string;
}

function codeLine(err: ServerErrorLike, t: TFunction): CodeLine | null {
  switch (err.code) {
    case PROJECT_ERROR_CODES.NotEditable:
      return { field: null, line: t('projects.logistics.errors.notEditable') };
    case PROJECT_ERROR_CODES.DeadlinePassed:
      return {
        field: PROJECT_SAVE_ERROR_FIELDS.APPLY_DEADLINE,
        line: t('validation.applyDeadline.notPast'),
      };
    case PROJECT_ERROR_CODES.ShootDatesRequired:
      return {
        field: PROJECT_SAVE_ERROR_FIELDS.SHOOT_DATES,
        line: t('projects.review.errors.missingDates'),
      };
    case PROJECT_ERROR_CODES.LocationRequired:
      return {
        field: PROJECT_SAVE_ERROR_FIELDS.LOCATION,
        line: t('projects.review.errors.missingLocation'),
      };
    case PROJECT_ERROR_CODES.DateInPast: {
      const field = typeof err.params?.field === 'string' ? err.params.field : null;
      return {
        field,
        line: field
          ? t(`validation.${field}.notPast`, {
              defaultValue: t('validation.generic.notPast'),
            })
          : t('validation.generic.notPast'),
      };
    }
    case PROJECT_ERROR_CODES.CityInvalid:
      return {
        field: PROJECT_SAVE_ERROR_FIELDS.LOCATION,
        line: t('projects.logistics.errors.location'),
      };
    case PROJECT_ERROR_CODES.MediaUploadMissing:
      return { field: null, line: t('projects.cover.uploadFailed') };
    case PROJECT_ERROR_CODES.TypeInvalid:
      return {
        field: PROJECT_SAVE_ERROR_FIELDS.TYPE,
        line: t(
          err.params?.archived === true
            ? PROJECT_TYPE_ERROR_COPY.ARCHIVED
            : PROJECT_TYPE_ERROR_COPY.INVALID,
        ),
      };
    case PROJECT_ERROR_CODES.TypeDuplicate:
      return { field: null, line: t(PROJECT_TYPE_ERROR_COPY.DUPLICATE) };
    case PROJECT_ERROR_CODES.TypeStaleOrder:
      return { field: null, line: t(PROJECT_TYPE_ERROR_COPY.STALE_ORDER) };
    default:
      return null;
  }
}

/** Localized lines for a project save failure, or null if unrecognised. */
export function projectSaveErrorMessages(
  err: ServerErrorLike,
  t: TFunction,
): string[] | null {
  if (err.code === VALIDATION_FAILED_CODE) {
    const issues = zodIssuesOf(err.params);
    return issues ? formatZodIssues(issues, t) : null;
  }
  const known = codeLine(err, t);
  return known ? [known.line] : null;
}

function formField<F extends string>(
  name: string | null,
  { fields, aliases }: IssueFieldOptions<F>,
): F | null {
  if (!name) return null;
  const alias = aliases?.[name];
  if (alias) return alias;
  return (fields as readonly string[]).includes(name) ? (name as F) : null;
}

/**
 * A project save refusal placed on a form: under its field when the form
 * has that field (by name, or through `aliases`), else as the one form
 * message. Null when it is not a refusal this module knows — a network or
 * server failure the caller shows as a toast.
 */
export function projectSaveFormErrors<F extends string>(
  err: ServerErrorLike,
  t: TFunction,
  options: IssueFieldOptions<F>,
): ServerFormErrors<F> | null {
  if (err.code === VALIDATION_FAILED_CODE) {
    const issues = zodIssuesOf(err.params);
    if (!issues) return null;
    const { fields, orphans } = issuesToFieldErrors(issues, t, options);
    return { fields, message: orphanMessage(orphans) };
  }
  const known = codeLine(err, t);
  if (!known) return null;
  const field = formField(known.field, options);
  return field
    ? { fields: { [field]: known.line } as FieldErrorMap<F>, message: null }
    : { fields: {}, message: known.line };
}
