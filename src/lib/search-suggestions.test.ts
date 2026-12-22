import ar from '../i18n/locales/ar.json';
import en from '../i18n/locales/en.json';
import { SKILL_TAXONOMY_SEED, pickableGroups } from '../shared/taxonomy/skill-taxonomy';
import { languageDialectGroups } from './search-options';
import {
  SUGGESTION_LIMIT,
  appliedSuggestionKeys,
  categorySources,
  citySources,
  skillLanguageSources,
  suggestFilters,
  withTalentSuggestion,
  type SuggestionSource,
} from './search-suggestions';
import { EMPTY_TALENT_FILTERS } from './talent-search-filters';

const DIALECTS = { en: en.wizard.skills.dialects, ar: ar.wizard.skills.dialects } as const;
const LANGUAGE_GROUPS = languageDialectGroups((d, lang) => DIALECTS[lang][d], {
  languages: { en: 'Languages', ar: 'اللغات' },
  dialects: { en: 'Dialects', ar: 'اللهجات' },
});
const CATEGORY_LABELS = {
  en: en.projects.role.categoryOptions,
  ar: ar.projects.role.categoryOptions,
} as Record<'en' | 'ar', Record<string, string>>;
const SOURCES: SuggestionSource[] = [
  ...skillLanguageSources(pickableGroups(SKILL_TAXONOMY_SEED, 'adult'), LANGUAGE_GROUPS),
  ...citySources(),
  ...categorySources(['ACTOR', 'COMMERCIAL_TALENT', 'MODEL', 'CONTENT_CREATOR', 'VOICE_OVER'], (c) => ({
    en: CATEGORY_LABELS.en[c],
    ar: CATEGORY_LABELS.ar[c],
  })),
];

const suggest = (q: string, applied?: Set<string>) => suggestFilters(q, SOURCES, applied);
const keys = (q: string) => suggest(q).map((s) => `${s.kind}:${s.value}`);

describe('suggestFilters', () => {
  test('nothing under 2 letters', () => {
    expect(suggest('')).toEqual([]);
    expect(suggest('s')).toEqual([]);
    expect(suggest('  c ')).toEqual([]);
  });

  test('a skill in English or Arabic, whatever the app language', () => {
    expect(keys('swim')).toContain('skill:سباحة');
    expect(keys('سباحة')).toContain('skill:سباحة');
  });

  test('Arabic letter forms and marks fold: سباحه finds سباحة, اسكندريه finds Alexandria', () => {
    expect(keys('سباحه')).toContain('skill:سباحة');
    expect(keys('اسكندريه')).toContain('city:Alexandria');
    expect(keys('الإسكندرية')).toContain('city:Alexandria');
    expect(keys('سِباحة')).toContain('skill:سباحة');
  });

  test('the leading ال is optional on either side', () => {
    expect(keys('قاهرة')).toContain('city:Cairo');
    expect(keys('القاهره')).toContain('city:Cairo');
  });

  test('matches the start of a word, not the inside of one', () => {
    expect(keys('cairo')).toContain('city:Cairo');
    expect(keys('airo')).not.toContain('city:Cairo');
    expect(keys('ctor')).toEqual([]);
  });

  test('a smaller city offers its governorate', () => {
    const [hit] = suggest('zayed');
    expect(hit).toMatchObject({ kind: 'city', value: 'Giza', via: { en: 'Sheikh Zayed' } });
  });

  test('a governorate found two ways is suggested once', () => {
    expect(keys('giza').filter((k) => k === 'city:Giza')).toHaveLength(1);
  });

  test('languages, dialects and talent types', () => {
    expect(keys('french')).toEqual(['language:French']);
    expect(keys('الفرنسية')).toEqual(['language:French']);
    expect(keys('saidi')).toEqual(['dialect:SAIDI']);
    expect(keys('actor')).toEqual(['category:ACTOR']);
    expect(keys('ممثل')).toEqual(['category:ACTOR']);
  });

  test('at most 5, ordered skills, languages and dialects, cities, talent types', () => {
    const many = suggest('a');
    expect(many).toEqual([]);
    const list = suggest('ma');
    expect(list.length).toBeLessThanOrEqual(SUGGESTION_LIMIT);
    const order = { skill: 0, language: 1, dialect: 1, city: 2, category: 3 } as const;
    const ranks = suggest('mo').map((s) => order[s.kind]);
    expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
  });

  test('cities before talent types', () => {
    const sources: SuggestionSource[] = [
      { kind: 'category', value: 'MODEL', label: { en: 'Model', ar: 'عارض أزياء' } },
      { kind: 'city', value: 'Monufia', label: { en: 'Monufia', ar: 'المنوفية' } },
    ];
    expect(suggestFilters('mo', sources).map((s) => s.kind)).toEqual(['city', 'category']);
  });

  test('what is already applied is not suggested', () => {
    expect(keys('cairo')).toContain('city:Cairo');
    expect(suggest('cairo', new Set(['city:Cairo'])).map((s) => s.value)).not.toContain('Cairo');
  });
});

describe('applying a suggestion', () => {
  test('like picking it in the sheet', () => {
    const skill = withTalentSuggestion(EMPTY_TALENT_FILTERS, { kind: 'skill', value: 'سباحة', label: { en: 'Swimming', ar: 'سباحة' } }, false);
    expect(skill.skills).toEqual(['سباحة']);
    const city = { kind: 'city' as const, value: 'Giza', label: { en: 'Giza', ar: 'الجيزة' } };
    const one = withTalentSuggestion({ ...EMPTY_TALENT_FILTERS, governorates: ['Cairo'] }, city, false);
    expect(one.governorates).toEqual(['Giza']);
    const two = withTalentSuggestion({ ...EMPTY_TALENT_FILTERS, governorates: ['Cairo'] }, city, true);
    expect(two.governorates).toEqual(['Cairo', 'Giza']);
    const type = withTalentSuggestion(EMPTY_TALENT_FILTERS, { kind: 'category', value: 'ACTOR', label: { en: 'Actor', ar: 'ممثل' } }, false);
    expect(type.categories).toEqual(['ACTOR']);
  });

  test('applied keys', () => {
    const keysOf = appliedSuggestionKeys({ ...EMPTY_TALENT_FILTERS, governorates: ['Cairo'], languages: ['English'] });
    expect([...keysOf].sort()).toEqual(['city:Cairo', 'language:English']);
  });
});
