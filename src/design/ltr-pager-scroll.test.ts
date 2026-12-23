// The app's tsconfig has no Node types; Jest runs this under Node, so the
// modules it reads files with are typed here, narrowly (as in dock-usage.test).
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
// A pager wrapped in a left-to-right view must scroll with a plain
// ScrollView.
// -----------------------------------------------------------------------------
// React Native's VirtualizedList (FlatList, SectionList) mirrors a horizontal
// scrollToOffset, scrollToIndex and initialScrollIndex whenever the native
// I18nManager.isRTL flag is on. It ignores a `direction: ltr` wrapper. The
// app keeps that flag off, but only from the next launch (native-baseline.ts),
// so the first run of a fresh install on an Arabic phone still has it on.
// The welcome pager is laid out left to right in both languages and works
// out left-to-right offsets itself (src/lib/intro-slides.ts). Through a
// FlatList, Continue on slide 2 in Arabic scrolled back to slide 1.
// A ScrollView takes the offset as given.
// =============================================================================

const ROOT = join(__dirname, '..', '..');
const SOURCE_DIRS = ['app', 'src', 'components'];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : sourceFiles(path);
    return /\.tsx$/.test(entry.name) && !/\.test\.tsx$/.test(entry.name) ? [path] : [];
  });
}

const ltrWrapped = SOURCE_DIRS.flatMap((dir) => sourceFiles(join(ROOT, dir)))
  .map((path) => ({ file: relative(ROOT, path).split(sep).join('/'), source: readFileSync(path, 'utf8') }))
  .filter(({ source }) => /direction:\s*LAYOUT_DIRECTIONS\.LTR/.test(source))
  .filter(({ file }) => !file.startsWith('src/i18n/'));

describe('left-to-right pagers', () => {
  test('the welcome pager is among the screens checked', () => {
    expect(ltrWrapped.map(({ file }) => file)).toContain('app/welcome.tsx');
  });

  test.each(ltrWrapped.map(({ file, source }) => [file, source]))(
    '%s pages without a VirtualizedList scroll',
    (_file, source) => {
      expect(source).not.toMatch(/<(FlatList|SectionList|VirtualizedList)\b/);
      expect(source).not.toMatch(/\.scrollToOffset\(|\.scrollToIndex\(|initialScrollIndex=/);
    },
  );
});
