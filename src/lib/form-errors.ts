import type { TFunction } from 'i18next';
import type { ZodIssue } from 'zod';

import { formatZodIssue } from './zod-i18n';

// =============================================================================
// Form errors — one model for every form (production round 4, workstream F).
// -----------------------------------------------------------------------------
// The rules (PLAN §2 F):
//   - an error is shown under its field, one message per field;
//   - a field is checked when the user leaves it, and its error clears as
//     soon as the input becomes valid — nobody gets an error mid-typing;
//   - Submit with problems reveals every one of them, brings the first into
//     view and says how many there are (useFormErrors does the view part);
//   - server refusals are mapped back to their fields; whatever is tied to
//     no field becomes ONE message above the primary button (FormMessage).
//
// The screen computes its current client-side errors on every render (a
// pure function of its values). This module decides which of them are
// visible: a field's error is visible once the field was left or Submit was
// pressed, and stays visible only while it is still wrong. A server error
// is held until the user changes that field. Pure: no React, no RN.
// =============================================================================

/** A localized message per field; absent = no problem. */
export type FieldErrorMap<F extends string> = Partial<Record<F, string>>;

export interface FormErrorState<F extends string> {
  /** Fields whose client-side error may be shown (left, or Submit pressed). */
  readonly revealed: readonly F[];
  /** Server refusals per field, held until that field changes. */
  readonly server: FieldErrorMap<F>;
  /** Each field's value when the server refused it (see visibleFieldErrors). */
  readonly serverValues: Partial<Record<F, unknown>>;
  /** The one message tied to no field, shown above the primary button. */
  readonly message: string | null;
  /**
   * Bumped on every Submit and every server refusal: each one is a fresh
   * "show me what is wrong", so a collapsed section with an error inside
   * opens again even if the user closed it after the last one.
   */
  readonly reveals: number;
}

export function emptyFormErrors<F extends string>(): FormErrorState<F> {
  return { revealed: [], server: {}, serverValues: {}, message: null, reveals: 0 };
}

const hasError = <F extends string>(errors: FieldErrorMap<F>, field: F): boolean =>
  typeof errors[field] === 'string' && (errors[field] as string).length > 0;

/**
 * The user left `field`: its error, if it has one now, becomes visible. A
 * valid field is not revealed, so typing a mistake into it later still waits
 * for the next blur.
 */
export function revealField<F extends string>(
  state: FormErrorState<F>,
  field: F,
  errors: FieldErrorMap<F>,
): FormErrorState<F> {
  if (!hasError(errors, field) || state.revealed.includes(field)) return state;
  return { ...state, revealed: [...state.revealed, field] };
}

/**
 * Submit: every current error among `fields` becomes visible; fields left
 * out keep what they showed. The old form message goes.
 */
export function revealAll<F extends string>(
  state: FormErrorState<F>,
  errors: FieldErrorMap<F>,
  fields: readonly F[],
): FormErrorState<F> {
  const others = state.revealed.filter((field) => !fields.includes(field));
  const revealed = fields.filter((field) => hasError(errors, field) || state.revealed.includes(field));
  return { ...state, revealed: [...others, ...revealed], message: null, reveals: state.reveals + 1 };
}

/**
 * What stops Submit: the client-side errors only. A server refusal stays on
 * screen until its field changes, but it does not block a resend: a failure
 * that was the network's, or a rule that has since changed, gets judged again
 * by the server, which says so again if it still applies.
 */
export function submitBlockers<F extends string>(
  errors: FieldErrorMap<F>,
  order: readonly F[],
): FieldErrorMap<F> {
  const blockers: FieldErrorMap<F> = {};
  for (const field of order) if (hasError(errors, field)) blockers[field] = errors[field];
  return blockers;
}

/**
 * A collapsible section holding fields: should it open now? Yes when a new
 * reveal (Submit or a server refusal, see `reveals`) found an error inside
 * it. Pass the reveal count the section last acted on.
 */
export function sectionOpensOnReveal(
  seenReveals: number,
  reveals: number,
  hasErrorInside: boolean,
): boolean {
  return reveals !== seenReveals && hasErrorInside;
}

/**
 * Drops revealed fields that are valid again, so the error clears the moment
 * the input is fixed and does not come back mid-typing. Returns the same
 * object when nothing changed (safe to call from an effect).
 */
export function settleResolved<F extends string>(
  state: FormErrorState<F>,
  errors: FieldErrorMap<F>,
): FormErrorState<F> {
  const revealed = state.revealed.filter((field) => hasError(errors, field));
  return revealed.length === state.revealed.length ? state : { ...state, revealed };
}

/** The user changed these fields: the server's word on them no longer applies. */
export function clearServerFields<F extends string>(
  state: FormErrorState<F>,
  fields: readonly F[],
): FormErrorState<F> {
  const stale = fields.filter((field) => field in state.server);
  if (stale.length === 0) return state;
  const server: FieldErrorMap<F> = { ...state.server };
  for (const field of stale) delete server[field];
  return { ...state, server };
}

export interface ServerFormErrors<F extends string> {
  readonly fields: FieldErrorMap<F>;
  readonly message: string | null;
}

/**
 * A refusal from the server, shown under its fields and/or above the button.
 * `values` is the form as it was sent: a field's server error stops showing
 * once its value is no longer that one.
 */
export function applyServerErrors<F extends string>(
  state: FormErrorState<F>,
  result: ServerFormErrors<F>,
  values: Partial<Record<F, unknown>> = {},
): FormErrorState<F> {
  return {
    ...state,
    server: { ...result.fields },
    serverValues: { ...values },
    message: result.message,
    reveals: state.reveals + 1,
  };
}

/**
 * A row removed from a list whose rows are numbered fields (`fields[i]` is
 * row i): the removed row's errors go, and each later row's server error,
 * refused value and "shown" mark move up one with it, so no error is left
 * under a different row.
 */
export function withoutListRow<F extends string>(
  state: FormErrorState<F>,
  fields: readonly F[],
  index: number,
): FormErrorState<F> {
  if (index < 0 || index >= fields.length) return state;
  const server: FieldErrorMap<F> = { ...state.server };
  const serverValues: Partial<Record<F, unknown>> = { ...state.serverValues };
  const wasRevealed = new Set<F>(state.revealed);
  const revealed = state.revealed.filter((field) => !fields.includes(field));
  for (let row = index; row < fields.length; row += 1) {
    const field = fields[row];
    const from = fields[row + 1];
    delete server[field];
    delete serverValues[field];
    if (from === undefined) continue;
    if (state.server[from] !== undefined) server[field] = state.server[from];
    if (from in state.serverValues) serverValues[field] = state.serverValues[from];
  }
  fields.forEach((field, row) => {
    const source = row < index ? field : fields[row + 1];
    if (source !== undefined && wasRevealed.has(source)) revealed.push(field);
  });
  return { ...state, server, serverValues, revealed };
}

/**
 * What is on screen now, per field, in screen order. With `values`, a server
 * error shows only while its field still holds the value that was refused.
 */
export function visibleFieldErrors<F extends string>(
  state: FormErrorState<F>,
  errors: FieldErrorMap<F>,
  order: readonly F[],
  values?: Partial<Record<F, unknown>>,
): FieldErrorMap<F> {
  const visible: FieldErrorMap<F> = {};
  for (const field of order) {
    const serverStands =
      values === undefined || !(field in state.serverValues) ||
      Object.is(values[field], state.serverValues[field]);
    const server = serverStands ? state.server[field] : undefined;
    const message = server ?? (state.revealed.includes(field) ? errors[field] : undefined);
    if (message) visible[field] = message;
  }
  return visible;
}

/** The first field in screen order that has an error, or null. */
export function firstErrorField<F extends string>(
  errors: FieldErrorMap<F>,
  order: readonly F[],
): F | null {
  return order.find((field) => hasError(errors, field)) ?? null;
}

export function errorCount<F extends string>(errors: FieldErrorMap<F>): number {
  return Object.values(errors).filter((m) => typeof m === 'string' && m.length > 0).length;
}

/**
 * Field errors split by whether their field is on screen now. An error on a
 * field that is not mounted (a conditional field, a hidden section) has no
 * place to show, so it is said in the form message instead: Submit never
 * scrolls to nothing and stops in silence.
 */
export function placeFieldErrors<F extends string>(
  errors: FieldErrorMap<F>,
  order: readonly F[],
  isOnScreen: (field: F) => boolean,
): { placed: FieldErrorMap<F>; unplaced: string[] } {
  const placed: FieldErrorMap<F> = {};
  const unplaced: string[] = [];
  for (const field of order) {
    if (!hasError(errors, field)) continue;
    const message = errors[field] as string;
    if (isOnScreen(field)) placed[field] = message;
    else if (!unplaced.includes(message)) unplaced.push(message);
  }
  return { placed, unplaced };
}

/** The form message with more lines after it; null when there is nothing to say. */
export function withMessageLines(message: string | null, lines: readonly string[]): string | null {
  return orphanMessage([...(message ? [message] : []), ...lines.filter((l) => l !== message)]);
}

export interface RevealPlan<F extends string> {
  /** The field to scroll to and focus, or null when none is on screen. */
  readonly target: F | null;
  /** The form message after the reveal: the given one plus errors with no field on screen. */
  readonly message: string | null;
  /** What the screen reader says, once; null for nothing. */
  readonly announcement: string | null;
}

export interface RevealInput<F extends string> {
  /** The field errors now visible, in any order. */
  readonly shown: FieldErrorMap<F>;
  readonly order: readonly F[];
  /** The form message the reveal starts from (a refusal's, or null). */
  readonly message: string | null;
  /**
   * Whether a field is on screen. Ask it AFTER the render that reveals the
   * errors: a collapsible section opens on that render (sectionOpensOnReveal)
   * and only then mounts its fields. Asked at Submit, a closed section's
   * field reads as absent and its error wrongly moves to the message.
   */
  readonly isOnScreen: (field: F) => boolean;
  /** Whether the field is a text box (focus on it reads its error). */
  readonly isTextBox: (field: F) => boolean;
  /** "N fields need attention", or null when no field has an error. */
  readonly countLine: string | null;
  /** Say the form message too (iOS; Android's live region reads it). */
  readonly sayMessage: boolean;
}

/**
 * Where a blocked Submit or a refusal goes once it is revealed: the first
 * field on screen; errors on fields still not on screen join the message, so
 * nothing is silent. One announcement carries the count, the first error
 * when focus will not read it, and the message.
 */
export function planReveal<F extends string>(input: RevealInput<F>): RevealPlan<F> {
  const { placed, unplaced } = placeFieldErrors(input.shown, input.order, input.isOnScreen);
  const message = withMessageLines(input.message, unplaced);
  const target = firstErrorField(placed, input.order);
  const lines = [
    input.countLine,
    target && !input.isTextBox(target) ? (placed[target] ?? null) : null,
    input.sayMessage ? message : null,
  ].filter((line): line is string => typeof line === 'string' && line.length > 0);
  return { target, message, announcement: lines.length > 0 ? lines.join('\n') : null };
}

/** Fields whose value changed between two renders (identity per key). */
export function changedFields<F extends string>(
  previous: Partial<Record<F, unknown>>,
  next: Partial<Record<F, unknown>>,
  order: readonly F[],
): F[] {
  return order.filter((field) => !Object.is(previous[field], next[field]));
}

/** Plural copy for the screen-reader line "2 fields need attention". */
export const FIELDS_NEED_ATTENTION_KEY = 'forms.fieldsNeedAttention';

// ---------------------------------------------------------------------------
// Zod / API issues → fields
// ---------------------------------------------------------------------------

export interface IssueFieldOptions<F extends string> {
  /** The form's fields, in screen order. */
  readonly fields: readonly F[];
  /**
   * Issue paths that sit under a differently named field: the full dotted
   * path is tried first (`socialLinks.0.url`), then its first segment
   * (`heightCm` → `height`).
   */
  readonly aliases?: Readonly<Record<string, F>>;
}

export interface IssueFieldErrors<F extends string> {
  readonly fields: FieldErrorMap<F>;
  /** Issues tied to no field on this form, localized and de-duplicated. */
  readonly orphans: string[];
}

function fieldForPath<F extends string>(
  path: readonly PropertyKey[],
  { fields, aliases }: IssueFieldOptions<F>,
): F | null {
  const dotted = path.map(String).join('.');
  const head = String(path[0] ?? '');
  const alias = aliases?.[dotted] ?? aliases?.[head];
  if (alias) return alias;
  return (fields as readonly string[]).includes(head) ? (head as F) : null;
}

/** Each issue under its field (the first message per field wins). */
export function issuesToFieldErrors<F extends string>(
  issues: readonly ZodIssue[],
  t: TFunction,
  options: IssueFieldOptions<F>,
): IssueFieldErrors<F> {
  const fields: FieldErrorMap<F> = {};
  const orphans: string[] = [];
  for (const issue of issues) {
    const message = formatZodIssue(issue, t);
    const field = fieldForPath(issue.path, options);
    if (field) {
      if (!fields[field]) fields[field] = message;
    } else if (!orphans.includes(message)) {
      orphans.push(message);
    }
  }
  return { fields, orphans };
}

/** The server's code for a request body that failed its schema. */
export const VALIDATION_FAILED_CODE = 'VALIDATION_FAILED';

interface ServerErrorLike {
  readonly status?: number;
  readonly code?: string;
  readonly params?: Record<string, unknown>;
}

/** The Zod issues a VALIDATION_FAILED refusal carries in `params.issues`. */
export function zodIssuesOf(params: Record<string, unknown> | undefined): ZodIssue[] | null {
  const raw = params?.issues;
  if (!Array.isArray(raw)) return null;
  const issues = raw.filter(
    (i): i is ZodIssue =>
      !!i && typeof i === 'object' && Array.isArray((i as { path?: unknown }).path),
  );
  return issues.length > 0 ? issues : null;
}

/** A known refusal code and where it belongs: a field, or the form message. */
export interface CodeCopy<F extends string> {
  readonly field?: F;
  readonly copyKey: string;
}

export interface ServerErrorOptions<F extends string> extends IssueFieldOptions<F> {
  /** Domain codes this form knows how to say. */
  readonly codes?: Readonly<Record<string, CodeCopy<F>>>;
}

/**
 * A save refusal as form errors, or null when it is not about the form
 * (no reply, 5xx, an unknown code) — those stay a toast: they are a result,
 * not something the user can fix on this page.
 */
export function serverErrorToFormErrors<F extends string>(
  err: ServerErrorLike,
  t: TFunction,
  options: ServerErrorOptions<F>,
): ServerFormErrors<F> | null {
  const known = err.code ? options.codes?.[err.code] : undefined;
  if (known) {
    const message = t(known.copyKey);
    return known.field
      ? { fields: { [known.field]: message } as FieldErrorMap<F>, message: null }
      : { fields: {}, message };
  }
  if (err.code !== VALIDATION_FAILED_CODE) return null;
  const issues = zodIssuesOf(err.params);
  if (!issues) return null;
  const { fields, orphans } = issuesToFieldErrors(issues, t, options);
  return { fields, message: orphanMessage(orphans) };
}

/**
 * Client-side schema issues that no field shows, as the one form message.
 * Null when every issue has a field.
 */
export function orphanMessage(orphans: readonly string[]): string | null {
  return orphans.length > 0 ? orphans.join('\n') : null;
}
