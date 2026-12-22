// The app's tsconfig has no Node types; Jest runs this under Node, so the
// modules it reads files with are typed here, narrowly (as in glass-usage.test).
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
  sep: string;
}
declare const __dirname: string;
declare function require(id: 'fs'): FsLike;
declare function require(id: 'path'): PathLike;
const { readFileSync, readdirSync } = require('fs');
const { join, relative, sep } = require('path');

// =============================================================================
// The dock rule (DESIGN.md, Navigation): the floating dock (FloatingActionBar)
// is drawn only on the talent profile and on the applicant screen. Everywhere
// else the committing action is a button in the page, and a pushed screen
// that keeps the tab bar never has a dock (two bars never stack).
//
// MOVING lists the screens that still draw a dock from before the rule; each
// one moves its action into the page and leaves the list. The list may only
// shrink: a screen not on either list that renders <FloatingActionBar fails.
// =============================================================================

const ROOT = join(__dirname, '..', '..');
const SOURCE_DIRS = ['app', 'src', 'components'];

/** Where the design draws the dock. */
const DOCK_SCREENS = ['app/profiles/talent/[id]/index.tsx', 'app/applications/[id].tsx'];

/** Screens still to move their action into the page (owned by their own PRs). */
const MOVING = [
  'app/roles/[id].tsx',
  'app/my-applications/[id].tsx',
  'app/bookings/[id].tsx',
  'src/screens/projects/ProjectOverview.tsx',
];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : sourceFiles(path);
    return /\.tsx$/.test(entry.name) && !/\.test\.tsx$/.test(entry.name) ? [path] : [];
  });
}

const rel = (path: string) => relative(ROOT, path).split(sep).join('/');
const files = SOURCE_DIRS.flatMap((dir) => sourceFiles(join(ROOT, dir)));
const drawsDock = files
  // Line comments may name the dock (a usage example); only code counts.
  .filter((file) => /<FloatingActionBar\b/.test(readFileSync(file, 'utf8').replace(/^\s*\/\/.*$/gm, '')))
  .map(rel)
  .filter((file) => file !== 'src/design/components/FloatingActionBar.tsx');

describe('the dock rule', () => {
  it('draws the dock only on the talent profile and the applicant screen', () => {
    const outside = drawsDock.filter((file) => !DOCK_SCREENS.includes(file) && !MOVING.includes(file));
    expect(outside).toEqual([]);
  });

  it('keeps the list of screens still to move honest', () => {
    // A screen that has moved its action into the page leaves MOVING.
    expect(MOVING.filter((file) => !drawsDock.includes(file))).toEqual([]);
  });

  it('never draws a dock on a screen that keeps the tab bar', () => {
    const navScreens = [
      'app/my-applications/index.tsx',
      'app/saved.tsx',
      'app/saved-talent.tsx',
      'app/notifications/index.tsx',
    ];
    expect(drawsDock.filter((file) => navScreens.includes(file))).toEqual([]);
  });
});
