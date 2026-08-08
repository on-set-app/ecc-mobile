// Type-only: erased at compile, so this module stays a leaf that jest can
// load without pulling zod or anything else in.
import type { ApplicationSkillMatch } from '../shared/dto/application';

// =============================================================================
// Skill match (ON-SET Phase 9) — how the applicant row explains its own
// position in the producer's trust-first order.
// -----------------------------------------------------------------------------
// The row already shows the two visible ranking inputs above skills
// (verified, has-tape). These are the next two, and they are shown for the
// same reason: a producer looking at an order they believe is merit-based
// should be able to see the merit.
//
// A list the role never filled in produces NO tag — "0 of 0" is noise, and
// worse, it reads as a failure the applicant caused.
// =============================================================================

export interface SkillMatchTag {
  readonly kind: 'required' | 'preferred';
  readonly hits: number;
  readonly total: number;
  /** Full marks reads as a win; anything else is plain information. */
  readonly complete: boolean;
}

export function skillMatchTags(
  match: ApplicationSkillMatch | null,
): readonly SkillMatchTag[] {
  if (!match) return [];
  const tags: SkillMatchTag[] = [];
  if (match.requiredTotal > 0) {
    tags.push({
      kind: 'required',
      hits: match.requiredHits,
      total: match.requiredTotal,
      complete: match.requiredHits === match.requiredTotal,
    });
  }
  if (match.preferredTotal > 0) {
    tags.push({
      kind: 'preferred',
      hits: match.preferredHits,
      total: match.preferredTotal,
      complete: match.preferredHits === match.preferredTotal,
    });
  }
  return tags;
}
