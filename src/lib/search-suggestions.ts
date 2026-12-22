// Relative imports: jest's logic project resolves no path aliases.
import { TALENT_SEARCH_SKILLS_MAX } from '../shared/dto/talent';
import type { Dialect, TalentCategory } from '../shared/enums';
import type { LocalizedLabelView, SkillGroupView } from '../shared/taxonomy/skill-taxonomy';
import { EgyptGovernorates, MajorCities, type EgyptGovernorate } from '../shared/taxonomy/egypt';

import { cityLabel, governorateLabel } from './location-labels';
import { normalizeSearchText } from './location-search';
import { DIALECT_GROUP_SLUG, LANGUAGE_GROUP_SLUG } from './search-options';
import type { TalentFilterState } from './talent-search-filters';

// =============================================================================
// Search box suggestions (the approved search plan): while a producer types
// in Talent search, the filters the words could mean, matched on the phone
// from lists the app already has; tapping one applies it as a chip. Roles
// uses the same matcher with cities and talent types only.
// -----------------------------------------------------------------------------
//   * From 2 letters; at most 5, in this order: skills, languages and
//     dialects, cities, talent types.
//   * A suggestion matches when a word of its English or Arabic label starts
//     with the typed text, whatever the app language ("swim" and "سباح"
//     both find Swimming). Both sides are folded by normalizeSearchText (the
//     helper the skill and place searches use): alef forms to ا, ى to ي, ة
//     to ه, marks stripped, case and Arabic-Indic digits folded; a leading
//     ال on a word is optional.
//   * A smaller city offers its governorate (filters are by governorate):
//     "Zayed" suggests Giza, by way of Sheikh Zayed.
// =============================================================================

export const SUGGESTION_MIN_LENGTH = 2;
export const SUGGESTION_LIMIT = 5;

export const SUGGESTION_KINDS = {
  SKILL: 'skill',
  LANGUAGE: 'language',
  DIALECT: 'dialect',
  CITY: 'city',
  CATEGORY: 'category',
} as const;

export type SuggestionKind = (typeof SUGGESTION_KINDS)[keyof typeof SUGGESTION_KINDS];

/** One thing a suggestion can apply, with the words it is found by. */
export interface SuggestionSource {
  readonly kind: SuggestionKind;
  /** The filter value it applies (a skill value, a governorate key…). */
  readonly value: string;
  /** What the suggestion shows. */
  readonly label: LocalizedLabelView;
  /** The words it matched by, when not its own label (a city for its governorate). */
  readonly via?: LocalizedLabelView;
}

export interface Suggestion {
  readonly kind: SuggestionKind;
  readonly value: string;
  readonly label: LocalizedLabelView;
  /** Set when the match was a smaller place inside this governorate. */
  readonly via?: LocalizedLabelView;
}

/** The order suggestions are listed in: skills, languages and dialects, cities, types. */
const KIND_ORDER: Readonly<Record<SuggestionKind, number>> = {
  skill: 0,
  language: 1,
  dialect: 1,
  city: 2,
  category: 3,
};

const ARABIC_ARTICLE = 'ال';

/** Each word of a label, folded, with and without a leading ال. */
function wordForms(label: string): string[] {
  const words = normalizeSearchText(label).split(' ').filter(Boolean);
  const forms: string[] = [];
  words.forEach((word, i) => {
    // The rest of the label from this word, so "new ca" finds "New Cairo".
    const rest = words.slice(i).join(' ');
    forms.push(rest);
    if (word.startsWith(ARABIC_ARTICLE) && word.length > ARABIC_ARTICLE.length + 1) {
      forms.push(rest.slice(ARABIC_ARTICLE.length));
    }
  });
  return forms;
}

function queryForms(raw: string): string[] {
  const folded = normalizeSearchText(raw);
  if (!folded) return [];
  const forms = [folded];
  if (folded.startsWith(ARABIC_ARTICLE) && folded.length > ARABIC_ARTICLE.length + 1) {
    forms.push(folded.slice(ARABIC_ARTICLE.length));
  }
  return forms;
}

/** Does a word of `label` (either language) start with the query? */
function startsAWord(label: LocalizedLabelView, query: readonly string[]): boolean {
  const forms = [...wordForms(label.en), ...wordForms(label.ar)];
  return forms.some((form) => query.some((q) => form.startsWith(q)));
}

/**
 * Up to SUGGESTION_LIMIT suggestions for the typed text, in kind order then
 * the sources' order; none under SUGGESTION_MIN_LENGTH letters. A source is
 * suggested once (a governorate found by two of its cities appears once),
 * and nothing already applied (`applied` holds "kind:value").
 */
export function suggestFilters(
  rawQuery: string,
  sources: readonly SuggestionSource[],
  applied: ReadonlySet<string> = new Set(),
): Suggestion[] {
  if (normalizeSearchText(rawQuery).replace(/ /g, '').length < SUGGESTION_MIN_LENGTH) return [];
  const query = queryForms(rawQuery);
  const seen = new Set<string>();
  const hits: { suggestion: Suggestion; order: number; index: number }[] = [];
  sources.forEach((source, index) => {
    const key = `${source.kind}:${source.value}`;
    if (seen.has(key) || applied.has(key)) return;
    if (!startsAWord(source.via ?? source.label, query)) return;
    seen.add(key);
    hits.push({
      suggestion: {
        kind: source.kind,
        value: source.value,
        label: source.label,
        ...(source.via ? { via: source.via } : {}),
      },
      order: KIND_ORDER[source.kind],
      index,
    });
  });
  return hits
    .sort((a, b) => a.order - b.order || a.index - b.index)
    .slice(0, SUGGESTION_LIMIT)
    .map((hit) => hit.suggestion);
}

// -----------------------------------------------------------------------------
// Sources from the lists the app has
// -----------------------------------------------------------------------------

/** Skills, then languages and dialects, from skill-shaped groups (search-options). */
export function skillLanguageSources(
  skillGroups: readonly SkillGroupView[],
  languageGroups: readonly SkillGroupView[],
): SuggestionSource[] {
  const fromGroups = (groups: readonly SkillGroupView[]): SuggestionSource[] =>
    groups.flatMap((group) =>
      group.sections.flatMap((section) =>
        section.skills.map((skill) => ({
          kind:
            group.slug === LANGUAGE_GROUP_SLUG
              ? SUGGESTION_KINDS.LANGUAGE
              : group.slug === DIALECT_GROUP_SLUG
                ? SUGGESTION_KINDS.DIALECT
                : SUGGESTION_KINDS.SKILL,
          value: skill.value,
          label: skill.label,
        })),
      ),
    );
  const languages = fromGroups(languageGroups);
  // The skill list also names some languages ("French" as a skill); the
  // language filter is the one to offer, so a skill named as a language
  // is left out rather than suggested twice.
  const languageNames = new Set(languages.map((l) => normalizeSearchText(l.label.en)));
  const skills = fromGroups(skillGroups).filter((s) => !languageNames.has(normalizeSearchText(s.label.en)));
  return [...skills, ...languages];
}

const placeLabel = (key: string, kind: 'governorate' | 'city'): LocalizedLabelView =>
  kind === 'governorate'
    ? { en: governorateLabel(key, 'en'), ar: governorateLabel(key, 'ar') }
    : { en: cityLabel(key, 'en'), ar: cityLabel(key, 'ar') };

/**
 * The 27 governorates, then the smaller places the app knows (MajorCities),
 * each offering its governorate. A city named as its governorate is left
 * out: the governorate already says it.
 */
export function citySources(): SuggestionSource[] {
  const governorates = EgyptGovernorates.map((g) => ({
    kind: SUGGESTION_KINDS.CITY,
    value: g,
    label: placeLabel(g, 'governorate'),
  }));
  const cities = (Object.entries(MajorCities) as [EgyptGovernorate, readonly string[]][]).flatMap(
    ([governorate, names]) =>
      names
        .filter((city) => city !== governorate)
        .map((city) => ({
          kind: SUGGESTION_KINDS.CITY,
          value: governorate,
          label: placeLabel(governorate, 'governorate'),
          via: placeLabel(city, 'city'),
        })),
  );
  return [...governorates, ...cities];
}

/** The talent types offered, labelled in both languages by the caller. */
export function categorySources(
  categories: readonly string[],
  label: (category: string) => LocalizedLabelView,
): SuggestionSource[] {
  return categories.map((category) => ({
    kind: SUGGESTION_KINDS.CATEGORY,
    value: category,
    label: label(category),
  }));
}

// -----------------------------------------------------------------------------
// Applying one
// -----------------------------------------------------------------------------

const added = <T>(list: readonly T[], value: T, multi: boolean): T[] =>
  list.includes(value) ? [...list] : multi ? [...list, value] : [value];

/**
 * The talent filters with a tapped suggestion applied, the same as picking
 * it in the sheet: a skill, language or dialect joins the others; a city
 * or talent type joins them once the server takes several (`multi`), else
 * replaces the one held.
 */
export function withTalentSuggestion(
  state: TalentFilterState,
  suggestion: Suggestion,
  multi: boolean,
): TalentFilterState {
  switch (suggestion.kind) {
    case SUGGESTION_KINDS.SKILL:
      if (!state.skills.includes(suggestion.value) && state.skills.length >= TALENT_SEARCH_SKILLS_MAX) return state;
      return { ...state, skills: added(state.skills, suggestion.value, true) };
    case SUGGESTION_KINDS.LANGUAGE:
      return { ...state, languages: added(state.languages, suggestion.value, true) };
    case SUGGESTION_KINDS.DIALECT:
      return { ...state, dialects: added(state.dialects, suggestion.value as Dialect, true) };
    case SUGGESTION_KINDS.CITY:
      return { ...state, governorates: added(state.governorates, suggestion.value as EgyptGovernorate, multi) };
    case SUGGESTION_KINDS.CATEGORY:
      return { ...state, categories: added(state.categories, suggestion.value as TalentCategory, multi) };
  }
}

/** What the talent filters hold, as suggestion keys ("kind:value"), so they are not suggested again. */
export function appliedSuggestionKeys(state: TalentFilterState): Set<string> {
  return new Set([
    ...state.skills.map((v) => `${SUGGESTION_KINDS.SKILL}:${v}`),
    ...state.languages.map((v) => `${SUGGESTION_KINDS.LANGUAGE}:${v}`),
    ...state.dialects.map((v) => `${SUGGESTION_KINDS.DIALECT}:${v}`),
    ...state.governorates.map((v) => `${SUGGESTION_KINDS.CITY}:${v}`),
    ...state.categories.map((v) => `${SUGGESTION_KINDS.CATEGORY}:${v}`),
  ]);
}
