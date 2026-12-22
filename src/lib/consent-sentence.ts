// =============================================================================
// The Terms tick's sentence on Create account, built from its copy pieces:
// "I agree to the" + Terms + "and" + Privacy Policy + ".". The pieces are
// stored without edge spaces (translators drop them), so the spaces are put
// back here, for the visible text and for the box's accessibility label
// alike. The Arabic "و" ("and") is written joined to the next word, as Arabic
// spells it: "الشروط وسياسة الخصوصية".
// =============================================================================

export interface ConsentCopy {
  lead: string;
  terms: string;
  joiner: string;
  privacy: string;
  tail: string;
}

/** Conjunctions written attached to the word after them. */
const ATTACHED_JOINERS = new Set(['و']);

/** The text between the pieces: what goes before Terms, between the links, after Privacy. */
export function consentSentenceParts(copy: ConsentCopy): { lead: string; joiner: string; tail: string } {
  const joiner = copy.joiner.trim();
  return {
    lead: `${copy.lead.trim()} `,
    joiner: ATTACHED_JOINERS.has(joiner) ? ` ${joiner}` : ` ${joiner} `,
    tail: copy.tail.trim(),
  };
}

/** The whole sentence, as the box's accessibility label reads it. */
export function consentSentence(copy: ConsentCopy): string {
  const parts = consentSentenceParts(copy);
  return `${parts.lead}${copy.terms.trim()}${parts.joiner}${copy.privacy.trim()}${parts.tail}`;
}
