import {
  CAMPAIGN_REFERRAL_CODE_MAX_LENGTH,
  CAMPAIGN_REFERRAL_CODE_MIN_LENGTH,
  DEFAULT_SIGNUP_CONFIG,
  ReferralInvalidDetails,
  SignupConfig,
  normalizeReferralCode,
  type LocalizedReferralMessage,
  type ReferralCheckResult,
  type ReferralInvalidReason,
} from '../shared/dto/referral';
import { Roles, type UserRole } from '../shared/enums';

import { REFERRAL_ERROR_CODES } from './referral-error-codes';

// =============================================================================
// The Referral code field on the talent's sign-up form — the pure half
// (docs/referral/CONTRACT.md §2–§4). No React, no expo modules: the screens
// (app/auth/join.tsx, app/role.tsx) carry it out.
// -----------------------------------------------------------------------------
//   * The field shows for a talent when the server switch is on, or once
//     POST /auth/role answered REFERRAL_CODE_REQUIRED (an app that could not
//     read the switch). Producers never see it.
//   * A debounced GET /referrals/:code says who invited them, or why the code
//     can't be used, under the field. The server's answer at POST /auth/role
//     is what counts; a check that could not run blocks nothing.
// =============================================================================

export type AppLanguage = 'en' | 'ar';

/** One line under the field: copy key (+ params) or the server's own text. */
export type FieldNote =
  | { tone: 'error' | 'helper' | 'form'; key: string; params?: Record<string, string> }
  | { tone: 'error' | 'helper' | 'form'; text: string };

export type ReferralCheckState =
  | { kind: 'empty' }
  /** Not a code at all (wrong characters or length): no request is made. */
  | { kind: 'malformed' }
  | { kind: 'checking'; code: string }
  | { kind: 'valid'; code: string; inviterFirstName: string | null; partnerName: string | null }
  | {
      kind: 'invalid';
      code: string;
      reason: ReferralInvalidReason;
      pausedMessage: LocalizedReferralMessage | null;
    }
  /** The check failed (offline, throttled): the server decides at sign-up. */
  | { kind: 'unknown'; code: string };

export type ReferralFailure =
  | { kind: 'required' }
  | { kind: 'invalid'; reason: ReferralInvalidReason; pausedMessage: LocalizedReferralMessage | null }
  | { kind: 'emailNotAllowed' };

/** Wait this long after the last keystroke before checking a code. */
export const REFERRAL_CHECK_DEBOUNCE_MS = 500;

const NORMALISED_CODE = new RegExp(
  `^[A-Z0-9]{${CAMPAIGN_REFERRAL_CODE_MIN_LENGTH},${CAMPAIGN_REFERRAL_CODE_MAX_LENGTH}}$`,
);
/** `…/i/<code>` in a pasted https or onset:// invite link. */
const INVITE_LINK_PATH = /\/i\/([A-Za-z0-9\-_]+)/;

const REASON_KEYS: Record<ReferralInvalidReason, string> = {
  NOT_FOUND: 'referral.errors.notFound',
  USED_UP: 'referral.errors.usedUp',
  EXPIRED: 'referral.errors.expired',
  REVOKED: 'referral.errors.revoked',
  PAUSED: 'referral.errors.paused',
};

export function signupConfigFrom(payload: unknown): SignupConfig {
  const parsed = SignupConfig.safeParse(payload);
  return parsed.success ? parsed.data : DEFAULT_SIGNUP_CONFIG;
}

export function referralFieldVisible(input: {
  isTalent: boolean;
  config: SignupConfig;
  /** POST /auth/role answered REFERRAL_CODE_REQUIRED. */
  revealed: boolean;
  /**
   * The talent join screen (2026-12-17) always shows the field, optional
   * unless the server switch requires it (referralFieldRequired).
   */
  alwaysForTalent?: boolean;
}): boolean {
  if (!input.isTalent) return false;
  return input.alwaysForTalent === true || input.config.talentReferralRequired || input.revealed;
}

/** An empty field stops sign-up only while the server requires a code (or asked for one). */
export function referralFieldRequired(input: {
  isTalent: boolean;
  config: SignupConfig;
  revealed: boolean;
}): boolean {
  return input.isTalent && (input.config.talentReferralRequired || input.revealed);
}

/**
 * What the field starts with: the code typed earlier on this device (the
 * sign-up draft), else the invite link's code kept by app/i/[code].tsx. Null
 * leaves the field alone: once the user has typed, a late read never
 * overwrites it, and an empty field is not filled with ''. A draft of ''
 * means the talent cleared the field: the invite code does not come back.
 */
/** The sign-up draft's referralCode once the talent emptied the field. */
export const CLEARED_REFERRAL_DRAFT = '';

/** The draft's referralCode for a field value: '' when cleared by hand, undefined when never touched. */
export function referralDraftValue(value: string, edited: boolean): string | undefined {
  const trimmed = value.trim();
  if (trimmed) return trimmed;
  return edited ? CLEARED_REFERRAL_DRAFT : undefined;
}

export function referralPrefill(input: {
  edited: boolean;
  draftCode: string | null | undefined;
  pendingInvite: string | null | undefined;
}): string | null {
  if (input.edited) return null;
  if (input.draftCode === CLEARED_REFERRAL_DRAFT) return null;
  const draft = input.draftCode?.trim();
  if (draft) return draft;
  const invite = input.pendingInvite?.trim();
  return invite ? invite : null;
}

/** A code from typed or pasted text: an invite link's code, or the text itself. */
export function inviteCodeFromText(text: string): string {
  const fromLink = INVITE_LINK_PATH.exec(text);
  return normalizeReferralCode(fromLink ? fromLink[1] : text);
}

export function isPlausibleReferralCode(normalised: string): boolean {
  return NORMALISED_CODE.test(normalised);
}

/** The state to show before (or instead of) asking the server. */
export function localCheckState(normalised: string): ReferralCheckState | null {
  if (normalised.length === 0) return { kind: 'empty' };
  // Too short to be a code yet: quiet while typing (Create account says it).
  if (normalised.length < CAMPAIGN_REFERRAL_CODE_MIN_LENGTH && /^[A-Z0-9]+$/.test(normalised)) {
    return { kind: 'unknown', code: normalised };
  }
  if (!isPlausibleReferralCode(normalised)) return { kind: 'malformed' };
  return null;
}

/**
 * What the check says right now: nothing while typing (the old answer no
 * longer applies), the local verdict for an empty or malformed code, else the
 * server's answer for this code, or "checking" until it arrives.
 */
export function currentCheckState(input: {
  code: string;
  debouncedCode: string;
  localState: ReferralCheckState | null;
  answer: { code: string; state: ReferralCheckState } | null;
}): ReferralCheckState {
  if (input.code.length === 0) return { kind: 'empty' };
  if (input.code !== input.debouncedCode) return { kind: 'unknown', code: input.code };
  if (input.localState) return input.localState;
  if (input.answer?.code === input.code) return input.answer.state;
  return { kind: 'checking', code: input.code };
}

export function checkStateFromResult(code: string, result: ReferralCheckResult): ReferralCheckState {
  if (result.valid) {
    return {
      kind: 'valid',
      code,
      inviterFirstName: result.inviterFirstName,
      partnerName: result.partnerName,
    };
  }
  return { kind: 'invalid', code, reason: result.reason, pausedMessage: result.pausedMessage ?? null };
}

function localizedText(message: LocalizedReferralMessage | null, lang: AppLanguage): string | null {
  const text = message?.[lang]?.trim();
  return text ? text : null;
}

function reasonNote(
  reason: ReferralInvalidReason,
  pausedMessage: LocalizedReferralMessage | null,
  lang: AppLanguage,
): FieldNote {
  if (reason === 'PAUSED') {
    const text = localizedText(pausedMessage, lang);
    if (text) return { tone: 'error', text };
  }
  return { tone: 'error', key: REASON_KEYS[reason] };
}

/** Sign-ups paused while the field is required: said before anything is typed. */
export function pausedConfigNote(config: SignupConfig, lang: AppLanguage): FieldNote | null {
  if (!config.talentReferralRequired || !config.referralsPaused) return null;
  return reasonNote('PAUSED', config.referralsPausedMessage, lang);
}

export function checkStateNote(state: ReferralCheckState, lang: AppLanguage): FieldNote | null {
  switch (state.kind) {
    case 'malformed':
      return { tone: 'error', key: REASON_KEYS.NOT_FOUND };
    case 'valid': {
      const name = state.inviterFirstName ?? state.partnerName;
      return name
        ? { tone: 'helper', key: 'referral.field.invitedBy', params: { name } }
        : { tone: 'helper', key: 'referral.field.valid' };
    }
    case 'invalid':
      return reasonNote(state.reason, state.pausedMessage, lang);
    case 'checking':
      return { tone: 'helper', key: 'referral.field.checking' };
    case 'empty':
    case 'unknown':
    default:
      return null;
  }
}

/** What stops "Create account" before the account is made, if anything. */
export function referralSubmitIssue(
  input: {
    visible: boolean;
    /** Defaults to `visible`: a shown field used to be a required one. */
    required?: boolean;
    state: ReferralCheckState;
  },
  lang: AppLanguage,
): FieldNote | null {
  if (!input.visible) return null;
  const required = input.required ?? input.visible;
  switch (input.state.kind) {
    case 'empty':
      return required ? { tone: 'error', key: 'referral.errors.required' } : null;
    case 'malformed':
    case 'invalid':
      return checkStateNote(input.state, lang);
    case 'unknown':
      // Pressed mid-typing or before the check: only a code that can't be one
      // is stopped here; the server decides the rest.
      return isPlausibleReferralCode(input.state.code) ? null : { tone: 'error', key: REASON_KEYS.NOT_FOUND };
    default:
      return null;
  }
}

interface StatusError {
  status: number;
  code?: string;
  params?: Record<string, unknown>;
}

function asStatusError(value: unknown): StatusError | null {
  if (typeof value !== 'object' || value === null) return null;
  const e = value as Record<string, unknown>;
  return typeof e.status === 'number' ? (e as unknown as StatusError) : null;
}

function invalidDetails(params: Record<string, unknown> | undefined): ReferralInvalidDetails | null {
  const direct = ReferralInvalidDetails.safeParse(params);
  if (direct.success) return direct.data;
  const nested = ReferralInvalidDetails.safeParse(params?.details);
  return nested.success ? nested.data : null;
}

/** A POST /auth/role refusal the referral field answers, or null. */
export function referralFailureFromError(value: unknown): ReferralFailure | null {
  const e = asStatusError(value);
  if (!e) return null;
  switch (e.code) {
    case REFERRAL_ERROR_CODES.ReferralCodeRequired:
      return { kind: 'required' };
    case REFERRAL_ERROR_CODES.EmailNotAllowed:
      return { kind: 'emailNotAllowed' };
    case REFERRAL_ERROR_CODES.ReferralCodeInvalid: {
      const details = invalidDetails(e.params);
      // A reason this build does not know reads as "doesn't exist".
      return {
        kind: 'invalid',
        reason: details?.reason ?? 'NOT_FOUND',
        pausedMessage: details?.pausedMessage ?? null,
      };
    }
    default:
      return null;
  }
}

export function referralFailureNote(failure: ReferralFailure, lang: AppLanguage): FieldNote {
  switch (failure.kind) {
    case 'required':
      return { tone: 'error', key: 'referral.errors.required' };
    case 'emailNotAllowed':
      return { tone: 'form', key: 'referral.errors.emailNotAllowed' };
    case 'invalid':
    default:
      // The check said the code was fine (or could not run), so USED_UP here
      // is the last seat going to someone else in between.
      if (failure.reason === 'USED_UP') return { tone: 'error', key: 'referral.errors.justUsedUp' };
      return reasonNote(failure.reason, failure.pausedMessage, lang);
  }
}

/**
 * The line a refusal leaves under the field, or null. A form-level refusal
 * (the email) is said above the button instead. "Required" over a code the
 * field already holds says nothing: that code was never sent (the profile
 * safety net reveals the field pre-filled), and the button sends it now.
 */
export function referralFailureFieldNote(
  failure: ReferralFailure,
  lang: AppLanguage,
  fieldCode: string,
): FieldNote | null {
  if (failure.kind === 'required' && normalizeReferralCode(fieldCode)) return null;
  const note = referralFailureNote(failure, lang);
  return note.tone === 'form' ? null : note;
}

/**
 * The code a sign-up from the join screen carries (email, Apple, Google): the
 * field and nothing else. The field starts with an invite link's code, so a
 * code the talent deleted there is deliberately not sent. Talents only.
 */
export function joinSignupReferralCode(input: {
  role: UserRole;
  fieldCode: string | null | undefined;
}): string | undefined {
  if (input.role !== Roles.TALENT) return undefined;
  return normalizeReferralCode(input.fieldCode ?? '') || undefined;
}

/**
 * The code POST /auth/role carries: the field, else an invite link's code
 * kept on the device. Talents only; a producer's call is unchanged.
 */
export function roleCallReferralCode(input: {
  role: UserRole;
  fieldCode: string | null | undefined;
  pendingInvite: string | null | undefined;
}): string | undefined {
  if (input.role !== Roles.TALENT) return undefined;
  const typed = normalizeReferralCode(input.fieldCode ?? '');
  if (typed) return typed;
  const linked = normalizeReferralCode(input.pendingInvite ?? '');
  return linked || undefined;
}
