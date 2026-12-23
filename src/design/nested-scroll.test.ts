// The app's tsconfig has no Node types; Jest runs this under Node, so the
// modules it reads files with are typed here, narrowly.
interface FsLike {
  readFileSync(path: string, encoding: 'utf8'): string;
  readdirSync(path: string): string[];
}
interface PathLike {
  join(...parts: string[]): string;
}
declare const __dirname: string;
declare function require(id: 'fs'): FsLike;
declare function require(id: 'path'): PathLike;
const { readFileSync, readdirSync } = require('fs');
const { join } = require('path');

// =============================================================================
// No scroll inside a scroll on the profile editors.
// -----------------------------------------------------------------------------
// Edit profile once held the skills list in a 440-high box with its own
// scroll and a pinned search on a painted strip: a scroll inside the page's
// scroll, which the owner called out. Edit profile, its pushed pages
// (Skills, Manage media and the field editors) and the skills list draw
// their content in the page's one scroll (SettingsPage or the field
// editor's frame). This test is the guard: none of these files renders a
// scroll view or list of its own, pins a sticky header, or nests scrolling.
// =============================================================================

const ROOT = join(__dirname, '..', '..');
const TSX = /\.tsx$/;

function filesIn(dir: string, keep: (name: string) => boolean = () => true): string[] {
  return readdirSync(join(ROOT, dir))
    .filter((name) => TSX.test(name) && !name.endsWith('.test.tsx') && keep(name))
    .map((name) => `${dir}/${name}`);
}

const FILES = [
  ...filesIn('app', (name) => name.startsWith('profile-')),
  ...filesIn('src/screens/profile-edit'),
  ...filesIn('src/screens/skills'),
];

/** Comments may name the components; only code counts. */
function code(path: string): string {
  return readFileSync(join(ROOT, path), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

const NESTED = [
  /<ScrollView\b/,
  /<FlatList\b/,
  /<SectionList\b/,
  /<KeyboardScrollView\b/,
  /\bstickyHeaderIndices\b/,
  /\bnestedScrollEnabled\b/,
];

describe('no scroll inside a scroll on the profile editors', () => {
  test('the files are found', () => {
    expect(FILES).toEqual(
      expect.arrayContaining([
        'app/profile-edit.tsx',
        'app/profile-media.tsx',
        'app/profile-skills.tsx',
        'src/screens/profile-edit/ManageMedia.tsx',
        'src/screens/profile-edit/SkillsPage.tsx',
        'src/screens/skills/SkillsAccordion.tsx',
      ]),
    );
  });

  test.each(FILES)('%s scrolls with its page', (path) => {
    const source = code(path);
    for (const pattern of NESTED) expect(source).not.toMatch(pattern);
  });
});
