import { toAsciiDigits, toEgyptE164 } from '../shared/dto/phone';

// =============================================================================
// The "+20 " phone field (onboarding, since login moved to email), and a
// number as a call link and as speech (the producer's phone on a booking).
// -----------------------------------------------------------------------------
// "+20 " is rendered INSIDE the TextInput's value (not as a separate <Text>
// prefix) so the prefix and the typed digits come from the same text
// renderer — no font-weight / baseline drift on iOS. The user types after
// the prefix; onChangeText keeps only the digits (max 11). The field reads
// left to right in Arabic too (PhoneField), and "+20" is taken out wherever
// it ends up: in a right-to-left field a tap could put the caret before it,
// and the first digit typed there used to come out as "1+20 " → "120".
// Backspacing into the prefix is a no-op. (Moved from app/auth/signup.tsx.)
// =============================================================================

export const PHONE_DISPLAY_PREFIX = '+20 ';
const MAX_DIGITS = 11;

/** Direction marks a right-to-left text field can carry; never digits. */
const BIDI_MARKS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

/**
 * The digits the user is "actually" typing, whatever the field now holds.
 * The "+20" prefix is removed wherever it is, not only at the start, so a
 * digit typed before it is kept in its place and the 2 and 0 never join the
 * number.
 */
export function stripPhonePrefix(input: string): string {
  const s = toAsciiDigits(input).replace(BIDI_MARKS, '').replace(/\+20/g, '');
  return s.replace(/\D/g, '').slice(0, MAX_DIGITS);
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
