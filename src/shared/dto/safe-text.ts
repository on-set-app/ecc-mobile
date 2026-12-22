import { z } from 'zod';

// =============================================================================
// Free text a person types for the team to read (contract B8; mirror of
// ecc-backend/src/shared/dto/safe-text.ts): a support request's subject and
// message, a general report's notes.
// -----------------------------------------------------------------------------
// Before trimming and the length check, control and invisible characters
// (\p{Cc}, \p{Cf}: bidi overrides and isolates, zero-width spaces and
// joiners, the BOM, soft hyphens) are stripped, so a value made only of them
// fails the minimum. Tabs become spaces. One-line text turns every line
// break into a space; multi-line text keeps them as LF (CRLF, CR, U+2028
// and U+2029 included).
// =============================================================================

const LINE_BREAKS = /\r\n|[\r\n\u2028\u2029]/g;
const TABS = /\t/g;
const INVISIBLES = /[\p{Cc}\p{Cf}]/gu;
/** As INVISIBLES, but keeping LF (U+000A), the one line break multi-line text has. */
const INVISIBLES_BUT_LF = /[\p{Cf}\x00-\x09\x0B-\x1F\x7F-\x9F]/gu;

/** One line: breaks and tabs become spaces, invisibles go, then trimmed. */
export function safeOneLineText(value: string): string {
  return value.replace(LINE_BREAKS, ' ').replace(TABS, ' ').replace(INVISIBLES, '').trim();
}

/** Line breaks kept as LF: tabs become spaces, invisibles go, then trimmed. */
export function safeMultiLineText(value: string): string {
  return value.replace(LINE_BREAKS, '\n').replace(TABS, ' ').replace(INVISIBLES_BUT_LF, '').trim();
}

export function SafeOneLineField(min: number, max: number) {
  return z.string().transform(safeOneLineText).pipe(z.string().min(min).max(max));
}

export function SafeMultiLineField(min: number, max: number) {
  return z.string().transform(safeMultiLineText).pipe(z.string().min(min).max(max));
}
