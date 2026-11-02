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
  Arabic: 'العربي',
  English: 'الإنجليزي',
  French: 'الفرنساوي',
  German: 'الألماني',
  Italian: 'الإيطالي',
  Spanish: 'الإسباني',
  Turkish: 'التركي',
  Russian: 'الروسي',
  Chinese: 'الصيني',
};

export function isTalentLanguage(value: string): value is TalentLanguage {
  return (TALENT_LANGUAGES as readonly string[]).includes(value);
}

export function languageLabel(value: string, lang: 'ar' | 'en'): string {
  if (lang === 'ar' && isTalentLanguage(value)) return LANGUAGE_AR[value];
  return value;
}
