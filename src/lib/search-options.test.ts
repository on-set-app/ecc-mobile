import { DIALECT_PICKER_ORDER } from '../shared/enums';
import { SKILL_TAXONOMY_SEED, pickableGroups } from '../shared/taxonomy/skill-taxonomy';
import { TALENT_LANGUAGES } from '../shared/taxonomy/languages';
import ar from '../i18n/locales/ar.json';
import en from '../i18n/locales/en.json';
import {
  DIALECT_GROUP_SLUG,
  LANGUAGE_GROUP_SLUG,
  OPTION_KINDS,
  languageDialectGroups,
  searchSkillsAndLanguages,
} from './search-options';

const DIALECTS = { en: en.wizard.skills.dialects, ar: ar.wizard.skills.dialects } as const;
const LANGUAGE_GROUPS = languageDialectGroups((d, lang) => DIALECTS[lang][d], {
  languages: { en: 'Languages', ar: 'اللغات' },
  dialects: { en: 'Dialects', ar: 'اللهجات' },
});
const SKILLS = pickableGroups(SKILL_TAXONOMY_SEED, 'adult');

describe('languages and dialects as groups', () => {
  test('the 9 languages and 14 dialects, labelled in both languages', () => {
    const [languages, dialects] = LANGUAGE_GROUPS;
    expect(languages.slug).toBe(LANGUAGE_GROUP_SLUG);
    expect(dialects.slug).toBe(DIALECT_GROUP_SLUG);
    expect(languages.sections[0].skills.map((s) => s.value)).toEqual([...TALENT_LANGUAGES]);
    expect(dialects.sections[0].skills.map((s) => s.value)).toEqual([...DIALECT_PICKER_ORDER]);
    expect(TALENT_LANGUAGES).toHaveLength(9);
    expect(DIALECT_PICKER_ORDER).toHaveLength(14);
    for (const item of [...languages.sections[0].skills, ...dialects.sections[0].skills]) {
      expect(item.label.en).toBeTruthy();
      expect(item.label.ar).toBeTruthy();
    }
  });
});

describe('searchSkillsAndLanguages', () => {
  const search = (q: string) => searchSkillsAndLanguages(q, SKILLS, LANGUAGE_GROUPS);

  test('blank finds nothing', () => {
    expect(search('  ')).toEqual([]);
  });

  test('a language in either script, whatever the UI language', () => {
    expect(search('french')[0]).toMatchObject({ kind: OPTION_KINDS.LANGUAGE, value: 'French' });
    expect(search('الفرنسية')[0]).toMatchObject({ kind: OPTION_KINDS.LANGUAGE, value: 'French' });
  });

  test('Arabic letter forms fold: الانجليزيه finds الإنجليزية', () => {
    expect(search('الانجليزيه')[0]).toMatchObject({ value: 'English' });
  });

  test('a dialect', () => {
    expect(search('saidi')[0]).toMatchObject({ kind: OPTION_KINDS.DIALECT, value: 'SAIDI' });
  });

  test('a skill in either script, with its group', () => {
    const hit = search('swimming')[0];
    expect(hit.kind).toBe(OPTION_KINDS.SKILL);
    expect(hit.groupName).toBeDefined();
    expect(search(hit.label.ar)[0].value).toBe(hit.value);
  });
});
