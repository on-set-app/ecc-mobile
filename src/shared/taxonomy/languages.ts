// =============================================================================
// Spoken languages — the values a talent picks for `languages`.
// -----------------------------------------------------------------------------
// Stored as the English name (the funnel has always written 'Arabic'), shown
// localized. Unknown stored values (older free text) render as written.
// =============================================================================

export const TALENT_LANGUAGES = [
  'Arabic',
  'English',
  'French',
  'German',
  'Italian',
  'Spanish',
  'Turkish',
  'Russian',
  'Chinese',
] as const;

export type TalentLanguage = (typeof TALENT_LANGUAGES)[number];

const LANGUAGE_AR: Record<TalentLanguage, string> = {
  Arabic: 'العربية',
  English: 'الإنجليزية',
  French: 'الفرنسية',
  German: 'الألمانية',
  Italian: 'الإيطالية',
  Spanish: 'الإسبانية',
  Turkish: 'التركية',
  Russian: 'الروسية',
  Chinese: 'الصينية',
};

/** ISO 639-1 codes some older rows carry instead of the name. */
const LANGUAGE_BY_CODE: Record<string, TalentLanguage> = {
  ar: 'Arabic',
  en: 'English',
  fr: 'French',
  de: 'German',
  it: 'Italian',
  es: 'Spanish',
  tr: 'Turkish',
  ru: 'Russian',
  zh: 'Chinese',
};

export function isTalentLanguage(value: string): value is TalentLanguage {
  return (TALENT_LANGUAGES as readonly string[]).includes(value);
}

/** The canonical name for a stored value: a name in any case, or a code. */
export function canonicalLanguage(value: string): TalentLanguage | null {
  const trimmed = value.trim();
  const byCode = LANGUAGE_BY_CODE[trimmed.toLowerCase()];
  if (byCode) return byCode;
  const byName = TALENT_LANGUAGES.find((l) => l.toLowerCase() === trimmed.toLowerCase());
  return byName ?? null;
}

export function languageLabel(value: string, lang: 'ar' | 'en'): string {
  const canonical = canonicalLanguage(value);
  if (!canonical) return value;
  return lang === 'ar' ? LANGUAGE_AR[canonical] : canonical;
}
