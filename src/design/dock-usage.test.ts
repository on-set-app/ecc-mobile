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
// is drawn only on the talent profile, on the applicant screen and, in select
// mode, on the project board (its SelectToolbar). Everywhere
// else the committing action is a button in the page: a screen not listed
// below that renders <FloatingActionBar fails.
// =============================================================================

const ROOT = join(__dirname, '..', '..');
const SOURCE_DIRS = ['app', 'src', 'components'];

/** Where the design draws the dock. */
const DOCK_SCREENS = [
  'app/profiles/talent/[id]/index.tsx',
  'app/applications/[id].tsx',
  'src/screens/projects/board/BoardRows.tsx',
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
  it('draws the dock only on the talent profile, the applicant screen and the board in select mode', () => {
    const outside = drawsDock.filter((file) => !DOCK_SCREENS.includes(file));
    expect(outside).toEqual([]);
  });

});
