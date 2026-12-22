import ar from '../i18n/locales/ar.json';
import en from '../i18n/locales/en.json';
import { MODELING_TALENT_CATEGORIES } from '../shared/enums';
import { FIVE_TALENT_CATEGORIES } from './talent-types';

// The app's tsconfig has no Node types; Jest runs this under Node, so the
// modules it reads files with are typed here, narrowly.
interface DirentLike {
  name: string;
  isDirectory(): boolean;
}
interface FsLike {
  readFileSync(path: string, encoding: 'utf8'): string;
  readdirSync(path: string, options: { withFileTypes: true }): DirentLike[];
}
interface PathLike {
  join(...parts: string[]): string;
  relative(from: string, to: string): string;
}
declare const __dirname: string;
declare function require(id: 'fs'): FsLike;
declare function require(id: 'path'): PathLike;
const { readFileSync, readdirSync } = require('fs');
const { join, relative } = require('path');

// The design's 5 (src/lib/talent-types.ts): no screen builds a category
// picker from the full value lists, so no picker can offer a value outside
// TALENT_CATEGORY_CHOICES; every picker gets its chips from
// offeredCategories; and every category is worded through the fold
// (talentCategoryLabel), never by its stored value's own key.

const ROOT = join(__dirname, '..', '..');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

/** The code without its comments, so a comment naming a list is not a use. */
function code(path: string): string {
  return readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

const FILES = [...sourceFiles(join(ROOT, 'app')), ...sourceFiles(join(ROOT, 'src'))].map((path) => ({
  rel: relative(ROOT, path).split('\\').join('/'),
  source: code(path),
}));

/** The full value lists: only the shared mirror and the talent-types rules may read them. */
const FULL_LISTS = /\b(PICKABLE_TALENT_CATEGORIES|TalentCategoryValues|TalentCategoryInputValues|CATEGORY_META|PRE_SET3_TALENT_CATEGORIES)\b/;
const FULL_LIST_READERS = ['src/lib/talent-types.ts'];

describe('category pickers offer only the 5', () => {
  test('no screen or helper reads the full category lists', () => {
    const offenders = FILES.filter(
      ({ rel, source }) => !rel.startsWith('src/shared/') && !FULL_LIST_READERS.includes(rel) && FULL_LISTS.test(source),
    ).map(({ rel }) => rel);
    expect(offenders).toEqual([]);
  });

  test('every category picker takes its chips from offeredCategories', () => {
    const pickers = [
      'src/screens/talent-wizard/CategoriesStep.tsx',
      'app/projects/[id]/role-builder.tsx',
      'src/screens/profile-edit/WorkTypesEditor.tsx',
      'src/screens/search/RoleFilterSheet.tsx',
      'src/screens/TalentSearchFilterSheet.tsx',
    ];
    for (const rel of pickers) {
      const file = FILES.find((f) => f.rel === rel);
      expect(file?.source).toMatch(/\bofferedCategories\(/);
    }
  });

  test('categories are worded through the fold, never by the stored value\'s key', () => {
    const offenders = FILES.filter(
      ({ rel, source }) => rel !== 'src/lib/talent-types.ts' && source.includes('projects.role.categoryOptions.'),
    ).map(({ rel }) => rel);
    expect(offenders).toEqual([]);
  });
});

describe('the 5\'s words', () => {
  test('en and ar name exactly the 5, as the design does', () => {
    for (const locale of [en, ar]) {
      expect(Object.keys(locale.projects.role.categoryOptions).sort()).toEqual([...FIVE_TALENT_CATEGORIES].sort());
    }
    expect(en.projects.role.categoryOptions).toEqual({
      ACTOR: 'Actor',
      COMMERCIAL_TALENT: 'Commercial Talent',
      MODEL: 'Model',
      CONTENT_CREATOR: 'Content Creator',
      VOICE_OVER: 'Voice Talent',
    });
    expect(ar.projects.role.categoryOptions.ACTOR).toBe('ممثل');
    expect(ar.projects.role.categoryOptions.CONTENT_CREATOR).toBe('صانع محتوى');
  });

  test('every kind of modeling, and MODEL alone, has words in both languages', () => {
    for (const locale of [en, ar]) {
      expect(Object.keys(locale.profile.modelingKind).sort()).toEqual(['MODEL', ...MODELING_TALENT_CATEGORIES].sort());
    }
  });
});
