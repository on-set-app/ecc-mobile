// =============================================================================
// bidi — Unicode isolates for user-generated text inside localized sentences.
// -----------------------------------------------------------------------------
// The Unicode bidirectional algorithm resolves direction for a whole
// paragraph, so an Arabic name dropped into an English sentence pulls the
// neutral characters around it (spaces, punctuation, the rest of the clause)
// into its own run. "{{name}} will be notified and can accept or decline.
// Pay terms snapshot from the role." renders as "will be notified and can
// accept or decline. Pay terms سارة منصور snapshot from the role." — every
// word is present, in the wrong order.
//
// FSI…PDI (U+2068…U+2069) fences the name off: it is laid out as one opaque
// run whose direction is taken from its own first strong character, and it
// cannot reorder anything outside the fence. FIRST STRONG rather than the
// LTR isolate `share-profile.ts` uses for URLs, because a display name may
// be Arabic or Latin and we want each to read the right way round.
//
// The marks are zero-width and invisible. Keep them out of anything compared,
// stored, or sent over the wire — this is for display only.
// =============================================================================

/** U+2068 FIRST STRONG ISOLATE */
const FIRST_STRONG_ISOLATE = '⁨';
/** U+2069 POP DIRECTIONAL ISOLATE */
const POP_DIRECTIONAL_ISOLATE = '⁩';

/**
 * Wrap a name, title or any other user-generated run so it cannot reorder
 * the sentence it is interpolated into. Use at every `t()` call site that
 * embeds text a user typed.
 */
export function isolate(value: string): string {
  if (value.length === 0) return value;
  return `${FIRST_STRONG_ISOLATE}${value}${POP_DIRECTIONAL_ISOLATE}`;
}
