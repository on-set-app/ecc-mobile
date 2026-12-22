import { toAsciiDigits, toEgyptE164 } from '../shared/dto/phone';

// =============================================================================
// The "+20 " phone field (onboarding, since login moved to email), and a
// number as a call link and as speech (the producer's phone on a booking).
// -----------------------------------------------------------------------------
// "+20 " is rendered INSIDE the TextInput's value (not as a separate <Text>
// prefix) so the prefix and the typed digits come from the same text
// renderer — no font-weight / baseline drift on iOS. The user types after
// the prefix; onChangeText keeps only the trailing digits (max 11).
// Backspacing into the prefix is a no-op. (Moved from app/auth/signup.tsx.)
// =============================================================================

export const PHONE_DISPLAY_PREFIX = '+20 ';
const MAX_DIGITS = 11;

/** The digits the user is "actually" typing, whatever the field now holds. */
export function stripPhonePrefix(input: string): string {
  let s = toAsciiDigits(input);
  if (s.startsWith(PHONE_DISPLAY_PREFIX)) s = s.slice(PHONE_DISPLAY_PREFIX.length);
  else if (s.startsWith('+20')) s = s.slice(3).replace(/^\s+/, '');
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
