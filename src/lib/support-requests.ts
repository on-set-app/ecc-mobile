import {
  GENERAL_REPORT_NOTES_MIN,
  GENERAL_REPORT_SUBJECT_TYPE,
  REPORT_GOOD_FAITH_CONSENT,
  REPORT_NOTES_MAX,
  type GeneralReportInput,
  type GeneralReportReason,
} from '../shared/dto/report';
import { safeMultiLineText, safeOneLineText } from '../shared/dto/safe-text';
import {
  SUPPORT_MESSAGE_MAX,
  SUPPORT_MESSAGE_MIN,
  SUPPORT_SUBJECT_MAX,
  SUPPORT_SUBJECT_MIN,
  type CreateSupportRequestInput,
} from '../shared/dto/support';

import { ApiError } from './api';

// =============================================================================
// Support requests — what Help & support and Report a concern submit
// (contract B8): a support request (POST /v1/support { subject, message })
// and a general concern (POST /v1/reports with subjectType GENERAL: one not
// about a profile, a project or a message, which have their own report sheet).
// The forms call submitSupportRequest and submitGeneralConcern and act on the
// outcome: 'sent' (the server has it), 'handedOff' (passed on, delivery
// unknown) or 'failed' (with the refusal, for the form to place).
//
// A server without B8 does not have these: a 404 / 405 on the route, and for
// a report also a 400 VALIDATION_FAILED on `subjectType` (an older server
// knows only the four targeted types). A report whose good-faith tick the
// server cannot take (CONSENT_VERSION_UNKNOWN, CONSENT_KIND_NOT_ALLOWED: a
// version this build sends that the server does not know) would be refused
// on every retry, so it goes the same way: the report still has to reach the
// team. Then, and only then, the request is handed to the person's email app, addressed to support, with the subject
// and body filled in (`openMailApp`, which also tells the person the address
// when no email app is set up). That is never 'sent': the app cannot know
// the email went out. This module is the one place that decides it.
// =============================================================================

/** Where support requests and general concerns go while B8 is not live. */
export const SUPPORT_EMAIL = 'support@on-set.app';

/** The kinds of concern the Report a concern form offers, in display order. */
export const CONCERN_REASONS = [
  'suspiciousCasting',
  'harassment',
  'misleadingProfile',
  'privacy',
  'other',
] as const;
export type ConcernReason = (typeof CONCERN_REASONS)[number];

/** The reason each kind of concern files under. */
export const CONCERN_REPORT_REASONS = {
  suspiciousCasting: 'SUSPICIOUS_CASTING',
  harassment: 'HARASSMENT',
  misleadingProfile: 'FAKE_PROFILE',
  privacy: 'PRIVACY_CONCERN',
  other: 'OTHER',
} as const satisfies Record<ConcernReason, GeneralReportReason>;

export interface SupportRequest {
  subject: string;
  message: string;
}

/** The support form's fields, in screen order. */
export const SUPPORT_FIELDS = ['subject', 'message'] as const;
export type SupportField = (typeof SUPPORT_FIELDS)[number];

export interface GeneralConcern {
  reason: ConcernReason;
  details: string;
  /** The reason in the person's language, for the email subject. */
  reasonLabel: string;
  /** "Report a concern" in the person's language, for the email subject. */
  subjectPrefix: string;
}

/** The concern form's fields, in screen order. */
export const CONCERN_FIELDS = ['reason', 'details', 'goodFaith'] as const;
export type ConcernField = (typeof CONCERN_FIELDS)[number];

// ---------------------------------------------------------------------------
// Client-side checks: the server's bounds, after its own clean-up (safe-text)
// ---------------------------------------------------------------------------

function within(text: string, min: number, max: number): boolean {
  return text.length >= min && text.length <= max;
}

/** The support form's fields the server would refuse, in screen order. */
export function supportRequestProblems({ subject, message }: SupportRequest): SupportField[] {
  const problems: SupportField[] = [];
  if (!within(safeOneLineText(subject), SUPPORT_SUBJECT_MIN, SUPPORT_SUBJECT_MAX)) problems.push('subject');
  if (!within(safeMultiLineText(message), SUPPORT_MESSAGE_MIN, SUPPORT_MESSAGE_MAX)) problems.push('message');
  return problems;
}

/** The concern form's fields that stop it: a reason, notes in bounds and the good-faith tick. */
export function concernProblems(input: {
  reason: ConcernReason | null;
  details: string;
  goodFaith: boolean;
}): ConcernField[] {
  const problems: ConcernField[] = [];
  if (input.reason === null) problems.push('reason');
  if (!within(safeMultiLineText(input.details), GENERAL_REPORT_NOTES_MIN, REPORT_NOTES_MAX)) {
    problems.push('details');
  }
  if (!input.goodFaith) problems.push('goodFaith');
  return problems;
}

// ---------------------------------------------------------------------------
// What is sent
// ---------------------------------------------------------------------------

export function supportRequestInput({ subject, message }: SupportRequest): CreateSupportRequestInput {
  return { subject: safeOneLineText(subject), message: safeMultiLineText(message) };
}

export function generalReportInput({
  reason,
  details,
}: Pick<GeneralConcern, 'reason' | 'details'>): GeneralReportInput {
  return {
    subjectType: GENERAL_REPORT_SUBJECT_TYPE,
    reason: CONCERN_REPORT_REASONS[reason],
    notes: safeMultiLineText(details),
    consents: [{ ...REPORT_GOOD_FAITH_CONSENT }],
  };
}

// ---------------------------------------------------------------------------
// Refusals
// ---------------------------------------------------------------------------

/** Why the server did not take it, in the terms a form acts on. */
export type SubmitRefusal<F extends string> =
  /** 400 VALIDATION_FAILED on a field of the form. */
  | { readonly kind: 'field'; readonly field: F }
  /** The good-faith tick did not arrive (CONSENT_REQUIRED, or a malformed `consents`). */
  | { readonly kind: 'consent' }
  /** 429: too many lately; null when the server did not say for how long. */
  | { readonly kind: 'rateLimited'; readonly retryAfterSeconds: number | null }
  /** 403 ACCOUNT_SUSPENDED. */
  | { readonly kind: 'suspended' }
  /** Anything else: no reply, a 5xx, an unknown code. */
  | { readonly kind: 'other'; readonly error: unknown };

/** How a submit ended. Only 'sent' means the request is known to have arrived. */
export type SubmitResult<F extends string> =
  | { readonly outcome: 'sent' }
  | { readonly outcome: 'handedOff' }
  /** `refusal` is null when no email app took the handoff (the hook said so). */
  | { readonly outcome: 'failed'; readonly refusal: SubmitRefusal<F> | null };

const VALIDATION_FAILED = 'VALIDATION_FAILED';
const CONSENT_REQUIRED = 'CONSENT_REQUIRED';
/** A tick the server will never take from this build: no retry helps. */
const TICK_UNUSABLE_CODES: readonly string[] = ['CONSENT_VERSION_UNKNOWN', 'CONSENT_KIND_NOT_ALLOWED'];
const RATE_LIMITED = 'RATE_LIMITED';
const RATE_LIMITED_STATUS = 429;
const ACCOUNT_SUSPENDED = 'ACCOUNT_SUSPENDED';
const ROUTE_MISSING_STATUSES: readonly number[] = [404, 405];

/**
 * The request field a 400 names: `params.field` (B8), else the first Zod
 * issue's path; only its first segment (`consents.0.version` → `consents`).
 */
export function refusedField(params: Record<string, unknown> | undefined): string | null {
  const field = params?.field;
  if (typeof field === 'string' && field !== '') return field.split('.')[0] ?? null;
  const issues = params?.issues;
  if (!Array.isArray(issues)) return null;
  for (const issue of issues as unknown[]) {
    const path = (issue as { path?: unknown } | null)?.path;
    if (Array.isArray(path) && path.length > 0) return String(path[0]);
  }
  return null;
}

/** A server from before B8: it has no such route. */
export function isRouteMissing(err: unknown): boolean {
  return err instanceof ApiError && ROUTE_MISSING_STATUSES.includes(err.status);
}

/**
 * A GENERAL report this server will not take from this build, however often
 * it is sent: a server from before B8 (no route, or no such subject type),
 * or one that cannot take the good-faith tick as this build sends it.
 */
export function isGeneralReportUnsupported(err: unknown): boolean {
  if (isRouteMissing(err)) return true;
  if (!(err instanceof ApiError)) return false;
  if (err.code !== undefined && TICK_UNUSABLE_CODES.includes(err.code)) return true;
  return err.code === VALIDATION_FAILED && refusedField(err.params) === 'subjectType';
}

/**
 * A refusal in the form's terms. `fields` maps the request's field names to
 * the form's (`notes` → `details`); a field the form does not have is 'other'.
 */
export function refusalOf<F extends string>(
  err: unknown,
  fields: Readonly<Record<string, F>>,
): SubmitRefusal<F> {
  if (!(err instanceof ApiError)) return { kind: 'other', error: err };
  const field = refusedField(err.params);
  if (err.code === CONSENT_REQUIRED) return { kind: 'consent' };
  if (err.code === VALIDATION_FAILED && field === 'consents') return { kind: 'consent' };
  if (err.code === VALIDATION_FAILED && field !== null && Object.keys(fields).includes(field)) {
    return { kind: 'field', field: fields[field] as F };
  }
  if (err.code === RATE_LIMITED || err.status === RATE_LIMITED_STATUS) {
    const seconds = err.params?.retryAfterSeconds;
    return {
      kind: 'rateLimited',
      retryAfterSeconds: typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0 ? seconds : null,
    };
  }
  if (err.code === ACCOUNT_SUSPENDED) return { kind: 'suspended' };
  return { kind: 'other', error: err };
}

const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;

/**
 * The wait a rate limit names: minutes rounded up, up to an hour; past it,
 * hours to the nearest, never below one ("about N hours").
 */
export function retryWait(seconds: number): { unit: 'minutes' | 'hours'; count: number } {
  const minutes = Math.max(1, Math.ceil(seconds / SECONDS_PER_MINUTE));
  if (minutes <= MINUTES_PER_HOUR) return { unit: 'minutes', count: minutes };
  return { unit: 'hours', count: Math.max(1, Math.round(minutes / MINUTES_PER_HOUR)) };
}

// ---------------------------------------------------------------------------
// Submitting
// ---------------------------------------------------------------------------

export interface SubmitDeps {
  /** POST /v1/support. */
  sendSupportRequest: (input: CreateSupportRequestInput) => Promise<unknown>;
  /** POST /v1/reports, a GENERAL report. */
  sendReport: (input: GeneralReportInput) => Promise<unknown>;
  /** Opens a mailto URL; resolves false when no email app took it. */
  openMailApp: (url: string) => Promise<boolean>;
}

const SENT = { outcome: 'sent' } as const;

async function handOff<F extends string>(url: string, deps: SubmitDeps): Promise<SubmitResult<F>> {
  return (await deps.openMailApp(url)) ? { outcome: 'handedOff' } : { outcome: 'failed', refusal: null };
}

/** Request field → form field. */
const SUPPORT_REQUEST_FIELDS: Readonly<Record<string, SupportField>> = { subject: 'subject', message: 'message' };
const GENERAL_REPORT_FIELDS: Readonly<Record<string, ConcernField>> = { reason: 'reason', notes: 'details' };

export async function submitSupportRequest(
  request: SupportRequest,
  deps: SubmitDeps,
): Promise<SubmitResult<SupportField>> {
  const input = supportRequestInput(request);
  try {
    await deps.sendSupportRequest(input);
    return SENT;
  } catch (err) {
    if (isRouteMissing(err)) return handOff(supportMailUrl(input.subject, input.message), deps);
    return { outcome: 'failed', refusal: refusalOf(err, SUPPORT_REQUEST_FIELDS) };
  }
}

export async function submitGeneralConcern(
  concern: GeneralConcern,
  deps: SubmitDeps,
): Promise<SubmitResult<ConcernField>> {
  const input = generalReportInput(concern);
  try {
    await deps.sendReport(input);
    return SENT;
  } catch (err) {
    if (isGeneralReportUnsupported(err)) {
      return handOff(supportMailUrl(`${concern.subjectPrefix}: ${concern.reasonLabel}`, input.notes), deps);
    }
    return { outcome: 'failed', refusal: refusalOf(err, GENERAL_REPORT_FIELDS) };
  }
}

// ---------------------------------------------------------------------------
// The email handoff
// ---------------------------------------------------------------------------

/**
 * Drop UTF-16 halves without their partner (a paste cut mid-emoji), which
 * encodeURIComponent refuses with a URIError.
 */
export function withoutLoneSurrogates(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        out += text[i] + text[i + 1];
        i += 1;
      }
    } else if (code < 0xdc00 || code > 0xdfff) {
      out += text[i];
    }
  }
  return out;
}

function encodeField(text: string): string {
  return encodeURIComponent(withoutLoneSurrogates(text).trim());
}

/** A `mailto:` URL to support with the subject and body filled in. Never throws. */
export function supportMailUrl(subject: string, body: string): string {
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeField(subject)}&body=${encodeField(body)}`;
}
