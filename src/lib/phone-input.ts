import { toAsciiDigits, toEgyptE164 } from '../shared/dto/phone';

// =============================================================================
// The phone field (onboarding, since login moved to email), and a number as a
// call link and as speech (the producer's phone on a booking).
// -----------------------------------------------------------------------------
// "+20" is a fixed box at the start of the field (Input's prefix, FieldAffix),
// not part of its text: the field holds only the digits typed, so nothing
// typed, deleted or pasted can mix into the country code. (It used to be in
// the text: in Arabic a tap could put the caret inside "+20 ", and the first
// digit typed there joined the number, 1000000713 → 00000071120.) The field
// reads left to right in Arabic too, with "+20" on the left.
// =============================================================================

/** The country code shown in the phone field's box. */
export const PHONE_COUNTRY_CODE = '+20';
const MAX_DIGITS = 11;

/** Direction marks a right-to-left text field can carry; never digits. */
const BIDI_MARKS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

/** A pasted or autofilled number's own country code: "+20", "+ 20", "0020". */
const LEADING_COUNTRY_CODE = /^\s*(?:\+|00)\s*20(?=[\s\d-])/;

/**
 * The digits for the field, from whatever was typed, pasted or autofilled:
 * 0–9 only (Arabic-Indic digits converted), at most 11. A number that
 * arrives with its country code ("+20 10…", "0020 10…", "2010…" in full)
 * loses it, since the box already shows +20; "010…" is kept as typed.
 */
export function phoneDigitsFromInput(input: string): string {
  const s = toAsciiDigits(input).replace(BIDI_MARKS, '').replace(LEADING_COUNTRY_CODE, '');
  let digits = s.replace(/\D/g, '');
  // Autofill without the plus: the whole number, 20 then a 1x mobile number.
  if (/^201\d{9}$/.test(digits)) digits = digits.slice(2);
  return digits.slice(0, MAX_DIGITS);
}

/** E.164 for what was typed after the prefix, or null while incomplete. */
export function phoneInputToE164(digits: string): string | null {
  return digits ? toEgyptE164(`+20${digits.replace(/^0/, '')}`) : null;
}

/**
 * A phone number as a `tel:` link: its digits as Western 0–9 (Arabic-Indic
 * digits converted, never dropped) and a leading +, nothing else.
 */
export function telLink(phone: string): string {
  const ascii = toAsciiDigits(phone).trim();
  const plus = ascii.startsWith('+') ? '+' : '';
  return `tel:${plus}${ascii.replace(/\D/g, '')}`;
}

/** The number read digit by digit ("+ 2 0 1 0 …"), for a screen reader. */
export function spokenPhone(phone: string): string {
  return toAsciiDigits(phone).replace(/[^\d+]/g, '').split('').join(' ');
}
