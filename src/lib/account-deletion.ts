import { retryAfterSeconds } from './auth-error-codes';
import { AR_INTL_LOCALE } from './intl-locale';

// =============================================================================
// Deleting an account with re-authentication and a 30-day hold (server
// draft 1, 2027-01, with the 30-day window). The pure rules behind the delete screen
// (app/delete-account.tsx); the calls are in account-deletion-client.ts.
//   GET  /v1/me/deletion       → { methods }: how this account confirms
//   POST /v1/me/deletion/code  → 204: emails a 6-digit code (EMAIL_CODE only)
//   POST /v1/me/deletion       → { deletedAt, restorableUntil, releaseAt? }
// The profile is hidden at once; for the first 7 days applications and offers
// are frozen, then open ones are cancelled. A sign-in within 30 days brings the
// account back (TokenPair.accountRestored: all of it in the first 7 days, after
// that without the cancelled offers and applications); after 30 days the erase
// job removes it. A server without the routes answers 404: the app
// then sends today's DELETE /v1/me, which already applies the same hold.
// Errors are matched structurally so Jest can run this without api.ts.
// =============================================================================

export const DELETION_METHODS = {
  Password: 'PASSWORD',
  Apple: 'APPLE',
  Google: 'GOOGLE',
  EmailCode: 'EMAIL_CODE',
} as const satisfies Record<string, string>;
export type DeletionMethod = (typeof DELETION_METHODS)[keyof typeof DELETION_METHODS];

const KNOWN_METHODS: readonly string[] = Object.values(DELETION_METHODS);

/** How long the account can be brought back by signing in (server rule). */
export const DELETION_HOLD_DAYS = 30;

/** How long applications and offers stay on hold before open ones are cancelled (server rule). */
export const DELETION_FREEZE_DAYS = 7;

export const DELETION_ERROR_CODES = {
  /** 401: the password, code or Apple / Google token did not prove the account (rate-limited like sign-in). */
  ReauthFailed: 'REAUTH_FAILED',
  /** 400: the method sent is not one this account has. */
  ReauthMethodUnavailable: 'REAUTH_METHOD_UNAVAILABLE',
  /** 403: DELETE /v1/me once the server's switch turns the old call off. */
  ReauthRequired: 'REAUTH_REQUIRED',
  /** 403: a suspended account cannot delete itself (as before). */
  AccountSuspended: 'ACCOUNT_SUSPENDED',
} as const satisfies Record<string, string>;

/** The body of POST /v1/me/deletion, one per method. */
export type DeletionProof =
  | { method: 'PASSWORD'; password: string }
  | { method: 'APPLE'; identityToken: string; rawNonce?: string }
  | { method: 'GOOGLE'; idToken: string; rawNonce?: string }
  | { method: 'EMAIL_CODE'; code: string };

export interface DeletionResult {
  deletedAt: string;
  restorableUntil: string;
  /** When open offers and applications are cancelled (deletedAt + 7 days); null from servers that don't send it. */
  releaseAt: string | null;
}

interface StatusError {
  status: number;
  code?: string;
}

function asStatusError(value: unknown): StatusError | null {
  if (typeof value !== 'object' || value === null) return null;
  const e = value as Record<string, unknown>;
  if (typeof e.status !== 'number') return null;
  return { status: e.status, code: typeof e.code === 'string' ? e.code : undefined };
}

// -----------------------------------------------------------------------------
// Reading the answers
// -----------------------------------------------------------------------------

/**
 * The methods of GET /v1/me/deletion, known ones only, each once, in the
 * server's order; null when the answer has no list at all.
 */
export function readDeletionMethods(payload: unknown): DeletionMethod[] | null {
  const methods = (payload as { methods?: unknown } | null)?.methods;
  if (!Array.isArray(methods)) return null;
  const out: DeletionMethod[] = [];
  for (const m of methods as unknown[]) {
    if (typeof m === 'string' && KNOWN_METHODS.includes(m) && !out.includes(m as DeletionMethod)) {
      out.push(m as DeletionMethod);
    }
  }
  return out;
}

function isDateText(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

/** The answer of POST /v1/me/deletion, or null when it is not readable. */
export function readDeletionResult(payload: unknown): DeletionResult | null {
  const p = payload as { deletedAt?: unknown; restorableUntil?: unknown; releaseAt?: unknown } | null;
  if (!p || !isDateText(p.deletedAt) || !isDateText(p.restorableUntil)) return null;
  return {
    deletedAt: p.deletedAt,
    restorableUntil: p.restorableUntil,
    releaseAt: isDateText(p.releaseAt) ? p.releaseAt : null,
  };
}

// -----------------------------------------------------------------------------
// Which flow: the new one, or today's DELETE on an older server
// -----------------------------------------------------------------------------

const HTTP_NOT_FOUND = 404;
const HTTP_METHOD_NOT_ALLOWED = 405;
/** The server's own "no such thing" 404, as opposed to a route it does not have. */
const NOT_FOUND_CODE = 'NOT_FOUND';

/**
 * GET /v1/me/deletion failed because this server has no such route (Nest's
 * unmatched-route 404, a gateway's page, a 405), not for a reason of its own.
 */
export function isDeletionRouteMissing(err: unknown): boolean {
  const e = asStatusError(err);
  if (!e) return false;
  if (e.status === HTTP_METHOD_NOT_ALLOWED) return true;
  return e.status === HTTP_NOT_FOUND && e.code !== NOT_FOUND_CODE;
}

export type DeletionFlow =
  | { kind: 'reauth'; methods: DeletionMethod[] }
  /** An older server: today's DELETE /v1/me, with the same explanation shown. */
  | { kind: 'legacy' }
  | { kind: 'error'; error: unknown };

/** What GET /v1/me/deletion's outcome means for the screen. */
export function deletionFlow(outcome: { ok: true; payload: unknown } | { ok: false; error: unknown }): DeletionFlow {
  if (!outcome.ok) {
    return isDeletionRouteMissing(outcome.error) ? { kind: 'legacy' } : { kind: 'error', error: outcome.error };
  }
  const methods = readDeletionMethods(outcome.payload);
  if (methods === null) return { kind: 'error', error: new Error('Unreadable deletion methods') };
  return { kind: 'reauth', methods };
}

// -----------------------------------------------------------------------------
// Which method to ask for
// -----------------------------------------------------------------------------

export interface DeletionDevice {
  platform: string;
  /** Sign in with Apple can open on this device. */
  apple: boolean;
  /** This build has Google's client ids. */
  google: boolean;
}

export interface DeletionMethodChoice {
  /** The method the screen asks for; null when none can be used here. */
  primary: DeletionMethod | null;
  /** The account's other methods this device can use, offered as a second choice. */
  others: DeletionMethod[];
}

function usable(method: DeletionMethod, device: DeletionDevice): boolean {
  if (method === DELETION_METHODS.Apple) return device.apple;
  if (method === DELETION_METHODS.Google) return device.google;
  return true;
}

/**
 * The preferred order: the password first (nothing to open), then Apple and
 * Google with the platform's own first (Apple on iOS), then the email code.
 */
export function deletionMethodOrder(platform: string): DeletionMethod[] {
  const social: DeletionMethod[] =
    platform === 'ios'
      ? [DELETION_METHODS.Apple, DELETION_METHODS.Google]
      : [DELETION_METHODS.Google, DELETION_METHODS.Apple];
  return [DELETION_METHODS.Password, ...social, DELETION_METHODS.EmailCode];
}

/** The account's methods this device can use, best first; the first is asked for. */
export function chooseDeletionMethod(
  offered: readonly DeletionMethod[],
  device: DeletionDevice,
): DeletionMethodChoice {
  const ordered = deletionMethodOrder(device.platform).filter(
    (m) => offered.includes(m) && usable(m, device),
  );
  return { primary: ordered[0] ?? null, others: ordered.slice(1) };
}

/** After the person picks another method: it goes first, the rest keep their order. */
export function switchDeletionMethod(choice: DeletionMethodChoice, next: DeletionMethod): DeletionMethodChoice {
  const all = [choice.primary, ...choice.others].filter((m): m is DeletionMethod => m !== null);
  if (!all.includes(next)) return choice;
  return { primary: next, others: all.filter((m) => m !== next) };
}

// -----------------------------------------------------------------------------
// Where a refusal is shown
// -----------------------------------------------------------------------------

export type DeletionFailure =
  /** Under the password or code field: what the person typed did not prove the account. */
  | { kind: 'field'; key: string }
  /** The form's one message. */
  | { kind: 'message'; key: string }
  /** The method went away: say so and read the methods again. */
  | { kind: 'reload'; key: string }
  /** A suspended account: the support dialog, as before. */
  | { kind: 'suspended' }
  /** Anything else: the shared error copy (apiErrorCopy). */
  | { kind: 'other' };

export const DELETION_FAILURE_KEYS = {
  passwordWrong: 'accountDeletion.errors.passwordWrong',
  codeWrong: 'accountDeletion.errors.codeWrong',
  appleWrong: 'accountDeletion.errors.appleWrong',
  googleWrong: 'accountDeletion.errors.googleWrong',
  methodUnavailable: 'accountDeletion.errors.methodUnavailable',
  tooMany: 'auth.errors.tooMany',
} as const;

const TOO_MANY_REQUESTS = 429;

export function deletionFailure(err: unknown, method: DeletionMethod | null): DeletionFailure {
  const e = asStatusError(err);
  if (!e) return { kind: 'other' };
  if (e.code === DELETION_ERROR_CODES.AccountSuspended) return { kind: 'suspended' };
  if (e.code === DELETION_ERROR_CODES.ReauthMethodUnavailable) {
    return { kind: 'reload', key: DELETION_FAILURE_KEYS.methodUnavailable };
  }
  if (e.status === TOO_MANY_REQUESTS) return { kind: 'message', key: DELETION_FAILURE_KEYS.tooMany };
  if (e.code === DELETION_ERROR_CODES.ReauthFailed) {
    switch (method) {
      case DELETION_METHODS.Password:
        return { kind: 'field', key: DELETION_FAILURE_KEYS.passwordWrong };
      case DELETION_METHODS.EmailCode:
        return { kind: 'field', key: DELETION_FAILURE_KEYS.codeWrong };
      case DELETION_METHODS.Apple:
        return { kind: 'message', key: DELETION_FAILURE_KEYS.appleWrong };
      case DELETION_METHODS.Google:
        return { kind: 'message', key: DELETION_FAILURE_KEYS.googleWrong };
      default:
        return { kind: 'other' };
    }
  }
  return { kind: 'other' };
}

/**
 * POST /v1/me/deletion/code answered (null: 204, sent). A 429 that says how
 * long to wait starts the resend countdown with the server's time; anything
 * else is a message and no code is on its way.
 */
export function deletionCodeSendOutcome(
  err: unknown,
): { kind: 'sent' } | { kind: 'wait'; seconds: number } | { kind: 'failed' } {
  if (err === null || err === undefined) return { kind: 'sent' };
  const wait = asStatusError(err)?.status === TOO_MANY_REQUESTS ? retryAfterSeconds(err) : null;
  return wait !== null ? { kind: 'wait', seconds: wait } : { kind: 'failed' };
}

// -----------------------------------------------------------------------------
// The date it can be brought back by
// -----------------------------------------------------------------------------

const EN_LOCALE = 'en-GB';
/** First-strong isolate and pop: the date keeps its order inside either language's sentence. */
const FSI = String.fromCharCode(0x2068);
const PDI = String.fromCharCode(0x2069);

/**
 * "Friday 8 January 2027, 3:36 PM" / "الجمعة، 8 يناير 2027، 3:36 م": the
 * moment the hold ends, in full (weekday, day, month, year and time), Latin
 * digits in both languages, in the device's time zone unless one is given.
 * Null when the value is not a date.
 */
export function restorableUntilText(value: string, lang: 'en' | 'ar', timeZone?: string): string | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const locale = lang === 'ar' ? AR_INTL_LOCALE : EN_LOCALE;
  const zone = timeZone ? { timeZone } : {};
  const day = date.toLocaleDateString(locale, {
    ...zone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const time = date.toLocaleTimeString(locale, { ...zone, hour: 'numeric', minute: '2-digit', hour12: true });
  const comma = lang === 'ar' ? '، ' : ', ';
  return `${FSI}${day}${comma}${time}${PDI}`;
}

// -----------------------------------------------------------------------------
// After a sign-in
// -----------------------------------------------------------------------------

/** A sign-in that brought a held account back (TokenPair.accountRestored): say so once. */
export function isAccountRestored(pair: { accountRestored?: boolean | null } | null | undefined): boolean {
  return pair?.accountRestored === true;
}

/**
 * A restore after the day-7 step had run (TokenPair.accountRestoredPartly):
 * open offers were cancelled and applications withdrawn, so the welcome-back
 * message says so.
 */
export function isAccountRestoredPartly(
  pair: { accountRestored?: boolean | null; accountRestoredPartly?: boolean | null } | null | undefined,
): boolean {
  return isAccountRestored(pair) && pair?.accountRestoredPartly === true;
}
