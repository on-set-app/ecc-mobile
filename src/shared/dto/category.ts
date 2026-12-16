import { z } from 'zod';

import {
  coerceTalentCategory,
  TalentCategoryInputValues,
  type TalentCategory,
} from '../enums';

// =============================================================================
// Talent-category INPUT boundary (ON-SET Phase 2).
// -----------------------------------------------------------------------------
// Shipped mobile clients still send the legacy categories
// (DANCER/SINGER/PRESENTER/PROMOTER). VOICE_OVER was legacy from production
// round 3 until round 4 set 3 un-retired it; it is kept as sent again, and
// MODEL is accepted and stored as MODEL. Every input site accepts the full
// legacy+canonical union and transforms to canonical, so nothing past the
// DTO layer ever sees a legacy value. OUTPUT views keep
// z.enum(TalentCategoryValues) — the API only ever emits canonical.
// =============================================================================

export const TalentCategoryField = z
  .enum(TalentCategoryInputValues)
  // Enum-validated ⇒ coerceTalentCategory always resolves; the cast just
  // keeps the inferred output type narrow.
  .transform((value) => coerceTalentCategory(value) as TalentCategory);
