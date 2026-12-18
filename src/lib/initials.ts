// =============================================================================
// pickInitials — the one or two letters that stand in for a name when there is
// no photo or logo: the first letter of each of the first two words.
// -----------------------------------------------------------------------------
// Pure, so the avatar disc, the company mark on the Account tab and the logo
// picker all draw the same letters for the same name.
// =============================================================================

/** Shown when the name has no letters at all (empty or only spaces). */
export const INITIALS_FALLBACK = '·';

/** How many words contribute a letter. */
const MAX_INITIALS = 2;

// Arabic definite article. Skipped when picking a letter, because almost
// every Egyptian company name attaches it to the second word: "استوديو
// النيل" and "استوديو الأهرام" both initial as "اا" otherwise — two
// identical alefs that read as a pause glyph, not as a name.
const ARABIC_DEFINITE_ARTICLE = 'ال';

function firstLetterOf(token: string): string {
  const stripped =
    token.startsWith(ARABIC_DEFINITE_ARTICLE) && token.length > ARABIC_DEFINITE_ARTICLE.length
      ? token.slice(ARABIC_DEFINITE_ARTICLE.length)
      : token;
  // By code point, so a letter outside the BMP is never split in half.
  const [first = ''] = Array.from(stripped);
  return first.toUpperCase();
}

export function pickInitials(name: string): string {
  const initials = name
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0)
    .slice(0, MAX_INITIALS)
    .map(firstLetterOf)
    .join('');
  return initials || INITIALS_FALLBACK;
}
