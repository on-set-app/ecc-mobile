// Relative imports: jest's logic project resolves no path aliases.
import { DIALECT_PICKER_ORDER, type Dialect } from '../shared/enums';
import type { LocalizedLabelView, SkillGroupView } from '../shared/taxonomy/skill-taxonomy';
import { TALENT_LANGUAGES, languageLabel } from '../shared/taxonomy/languages';

import { searchSkills } from './skill-search';

// =============================================================================
// The talent search's "Skills and languages" page: the live skill taxonomy
// (adult groups) plus the 9 spoken languages and 14 dialects that profiles
// hold, searched as one list.
// -----------------------------------------------------------------------------
// Languages and dialects are dressed as two extra skill groups, so the one
// skill matcher (searchSkills: both scripts whatever the UI language, the
// Arabic letter forms and marks folded by normalizeSearchText) finds all
// three. A hit says which filter it belongs to by its group.
// =============================================================================

export const OPTION_KINDS = {
  SKILL: 'skill',
  LANGUAGE: 'language',
  DIALECT: 'dialect',
} as const;

export type OptionKind = (typeof OPTION_KINDS)[keyof typeof OPTION_KINDS];

/** Slugs no taxonomy group uses (the taxonomy's are lower-case words). */
export const LANGUAGE_GROUP_SLUG = '~languages';
export const DIALECT_GROUP_SLUG = '~dialects';

export interface OptionHit {
  readonly kind: OptionKind;
  readonly value: string;
  readonly label: LocalizedLabelView;
  /** The skill group, for a skill; absent for a language or dialect. */
  readonly groupName?: LocalizedLabelView;
}

function syntheticGroup(
  slug: string,
  name: LocalizedLabelView,
  items: readonly { value: string; label: LocalizedLabelView }[],
): SkillGroupView {
  return {
    id: slug,
    slug,
    icon: 'star',
    name,
    audience: 'ALL',
    archived: false,
    sections: [
      {
        id: `${slug}_0`,
        title: null,
        levels: null,
        skills: items.map((item, index) => ({
          id: `${slug}_${index}`,
          value: item.value,
          label: item.label,
          warn: false,
          hideForKids: false,
          archived: false,
        })),
      },
    ],
  };
}

/**
 * Languages and dialects as two groups. `dialectLabel` names a dialect in
 * either language (the locale files hold the words); `names` titles the
 * groups.
 */
export function languageDialectGroups(
  dialectLabel: (dialect: Dialect, lang: 'en' | 'ar') => string,
  names: { readonly languages: LocalizedLabelView; readonly dialects: LocalizedLabelView },
): SkillGroupView[] {
  return [
    syntheticGroup(
      LANGUAGE_GROUP_SLUG,
      names.languages,
      TALENT_LANGUAGES.map((language) => ({
        value: language,
        label: { en: languageLabel(language, 'en'), ar: languageLabel(language, 'ar') },
      })),
    ),
    syntheticGroup(
      DIALECT_GROUP_SLUG,
      names.dialects,
      DIALECT_PICKER_ORDER.map((dialect) => ({
        value: dialect,
        label: { en: dialectLabel(dialect, 'en'), ar: dialectLabel(dialect, 'ar') },
      })),
    ),
  ];
}

function kindOfGroup(slug: string): OptionKind {
  if (slug === LANGUAGE_GROUP_SLUG) return OPTION_KINDS.LANGUAGE;
  if (slug === DIALECT_GROUP_SLUG) return OPTION_KINDS.DIALECT;
  return OPTION_KINDS.SKILL;
}

/**
 * Skills, languages and dialects matching `rawQuery`, best first. Blank
 * finds nothing (the page lists the groups instead).
 */
export function searchSkillsAndLanguages(
  rawQuery: string,
  skillGroups: readonly SkillGroupView[],
  languageGroups: readonly SkillGroupView[],
): OptionHit[] {
  return searchSkills(rawQuery, [...languageGroups, ...skillGroups]).map((hit) => {
    const kind = kindOfGroup(hit.groupSlug);
    return {
      kind,
      value: hit.value,
      label: hit.label,
      ...(kind === OPTION_KINDS.SKILL ? { groupName: hit.groupName } : {}),
    };
  });
}
