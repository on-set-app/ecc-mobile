import type { TFunction } from 'i18next';
import type { ZodIssue } from 'zod';

import { PROJECT_ERROR_CODES } from './project-error-codes';
import { formatZodIssues } from './zod-i18n';

// =============================================================================
// Project save errors — server refusals in the producer's language.
// -----------------------------------------------------------------------------
// QA 2026-11-02: the wizard toasted the server's raw text ("shootStart cannot
// be in the past"). A validation failure carries its Zod issues in `params`,
// which the same translator the client-side check uses can render; the known
// domain codes get their own copy. Kept free of api.ts so it stays testable.
// =============================================================================

export const VALIDATION_FAILED_CODE = 'VALIDATION_FAILED';

interface ServerErrorLike {
  readonly code?: string;
  readonly params?: Record<string, unknown>;
}

function issuesOf(params: Record<string, unknown> | undefined): ZodIssue[] | null {
  const raw = params?.issues;
  if (!Array.isArray(raw)) return null;
  const issues = raw.filter(
    (i): i is ZodIssue =>
      !!i && typeof i === 'object' && Array.isArray((i as { path?: unknown }).path),
  );
  return issues.length > 0 ? issues : null;
}

/** Localized lines for a project save failure, or null if unrecognised. */
export function projectSaveErrorMessages(
  err: ServerErrorLike,
  t: TFunction,
): string[] | null {
  switch (err.code) {
    case VALIDATION_FAILED_CODE: {
      const issues = issuesOf(err.params);
      return issues ? formatZodIssues(issues, t) : null;
    }
    case PROJECT_ERROR_CODES.NotEditable:
      return [t('projects.logistics.errors.notEditable')];
    case PROJECT_ERROR_CODES.DeadlinePassed:
      return [t('validation.applyDeadline.notPast')];
    case PROJECT_ERROR_CODES.ShootDatesRequired:
      return [t('projects.review.errors.missingDates')];
    case PROJECT_ERROR_CODES.LocationRequired:
      return [t('projects.review.errors.missingLocation')];
    case PROJECT_ERROR_CODES.DateInPast: {
      const field = typeof err.params?.field === 'string' ? err.params.field : null;
      return [
        field
          ? t(`validation.${field}.notPast`, {
              defaultValue: t('validation.generic.notPast'),
            })
          : t('validation.generic.notPast'),
      ];
    }
    case PROJECT_ERROR_CODES.CityInvalid:
      return [t('projects.logistics.errors.location')];
    case PROJECT_ERROR_CODES.MediaUploadMissing:
      return [t('projects.cover.uploadFailed')];
    default:
      return null;
  }
}
