// The app's tsconfig has no Node types; Jest runs this under Node, so the
// modules it reads files with are typed here, narrowly (as in glass-usage.test).
interface DirentLike {
  name: string;
  isDirectory(): boolean;
}
interface FsLike {
  existsSync(path: string): boolean;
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
const { existsSync, readFileSync, readdirSync } = require('fs');
const { join, relative, sep } = require('path');

// =============================================================================
// The design has no illustrations. Empty lists say so in an EmptyState card,
// success screens show the SuccessMark, headers lead with their title, and
// the sign-in and sign-up screens are a title, one line and a form card. The
// old page art is gone; this keeps it from coming back.
// =============================================================================

const ROOT = join(__dirname, '..', '..');
const SOURCE_DIRS = ['app', 'src', 'components', 'hooks'];
const OLD_ART = /\b(?:PageIllustration|WithPageIllustration|StateIllustration|pageArtwork)\b|design\/illustrations\/|page-artwork/;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

describe('old illustrations', () => {
  it('have no folder', () => {
    expect(existsSync(join(ROOT, 'src', 'design', 'illustrations'))).toBe(false);
  });

  it('are drawn by no screen', () => {
    const users = SOURCE_DIRS.flatMap((dir) => sourceFiles(join(ROOT, dir)))
      .filter((path) => OLD_ART.test(readFileSync(path, 'utf8')))
      .map((path) => relative(ROOT, path).split(sep).join('/'));
    expect(users).toEqual([]);
  });
});
