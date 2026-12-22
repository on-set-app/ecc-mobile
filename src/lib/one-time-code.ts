import { ONE_TIME_CODE_LENGTH } from '../shared/dto/auth';

// =============================================================================
// The 6-digit codes the server emails (B1: password reset and email
// verification). What the field holds is what the person typed or pasted, or
// what the keyboard's one-time-code autofill put there: Arabic-Indic (٠–٩) or
// Persian (۰–۹) digits, spaces, a dash between two groups of three. The
// server accepts Arabic-Indic digits and surrounding spaces; the app sends
// Latin digits only, so every screen normalises here first.
// =============================================================================

const ARABIC_INDIC_ZERO = 0x0660;
const PERSIAN_ZERO = 0x06f0;
/** Separators people put inside a code: spaces (incl. no-break) and dashes. */
const CODE_SEPARATORS = /[\s\u00a0\u2009\u202f\-‐‑–—]/g;

function latinDigit(char: string): string {
  const point = char.codePointAt(0) ?? 0;
  if (point >= ARABIC_INDIC_ZERO && point <= ARABIC_INDIC_ZERO + 9) return String(point - ARABIC_INDIC_ZERO);
  if (point >= PERSIAN_ZERO && point <= PERSIAN_ZERO + 9) return String(point - PERSIAN_ZERO);
  return char;
}

/** The field's text with Latin digits and no separators: what is sent. */
export function normalizeOneTimeCode(raw: string): string {
  return Array.from(raw.replace(CODE_SEPARATORS, ''), latinDigit).join('');
}

/** The code is complete: exactly six digits once normalised. */
export function isCompleteOneTimeCode(raw: string): boolean {
  const code = normalizeOneTimeCode(raw);
  return code.length === ONE_TIME_CODE_LENGTH && /^\d+$/.test(code);
}

/**
 * What the field keeps while typing: digits only (any script, shown as
 * typed so nothing jumps under the caret), at most six of them. A pasted
 * "123 456" or "١٢٣-٤٥٦" fits.
 */
export function oneTimeCodeFieldValue(raw: string): string {
  const kept = Array.from(raw).filter((char) => /\d/.test(latinDigit(char)));
  return kept.slice(0, ONE_TIME_CODE_LENGTH).join('');
}

/** The code-field issue to show before sending, or null. */
export function oneTimeCodeIssueKey(raw: string): string | null {
  if (normalizeOneTimeCode(raw).length === 0) return 'auth.code.errors.required';
  return isCompleteOneTimeCode(raw) ? null : 'auth.code.errors.incomplete';
}
