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
// The design has no illustrations. Empty lists say so in an EmptyState card,
// success screens show the SuccessMark, and headers lead with their title.
// The old page art is kept only for the screens that are still to be
// rewritten on their own; this list shrinks to nothing, and then the
// illustrations folder goes.
// =============================================================================

const ROOT = join(__dirname, '..', '..', '..');
const SOURCE_DIRS = ['app', 'src', 'components', 'hooks'];
const ILLUSTRATIONS = 'src/design/illustrations/';

const STILL_ILLUSTRATED = [
  'app/auth/forgot.tsx',
  'app/auth/name.tsx',
  'app/auth/reset.tsx',
  'app/auth/signin.tsx',
  'app/plan/updated.tsx',
  'app/verify-email.tsx',
];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const importers = SOURCE_DIRS.flatMap((dir) => sourceFiles(join(ROOT, dir)))
  .map((path) => relative(ROOT, path).split(sep).join('/'))
  .filter((path) => !path.startsWith(ILLUSTRATIONS))
  .filter((path) => /from '[^']*design\/illustrations\//.test(readFileSync(join(ROOT, path), 'utf8')))
  .sort();

describe('old illustrations', () => {
  it('are drawn only by the screens still to be rewritten', () => {
    expect(importers).toEqual(STILL_ILLUSTRATED);
  });
});
