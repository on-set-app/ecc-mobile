import { toAsciiDigits } from '../shared/dto/phone';

/**
 * What a number box keeps from a keystroke: its digits, as Western 0–9.
 *
 * An Arabic iOS keyboard (and the number pad on an Arabic-region phone) types
 * Arabic-Indic digits (٠–٩). Stripping "everything that is not \d" threw those
 * away, so the box looked dead to exactly the people the app is written for.
 * Digits are converted first, then everything else dropped, then the length
 * capped — so `maxDigits` counts digits, whatever system they were typed in.
 */
export function numericInput(value: string, maxDigits?: number): string {
  const digits = toAsciiDigits(value).replace(/\D/g, '');
  return maxDigits === undefined ? digits : digits.slice(0, maxDigits);
}
