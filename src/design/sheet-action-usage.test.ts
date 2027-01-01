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
}
declare const __dirname: string;
declare function require(id: 'fs'): FsLike;
declare function require(id: 'path'): PathLike;
const { readFileSync, readdirSync } = require('fs');
const { join } = require('path');

// E4 (decision 10): every sheet's confirming verb is the filled pill from
// src/design/sheet-action.ts. The shared bars do it for their callers; a
// sheet that draws its own bar inside a <Modal> must ask for `prominent`,
// not the plain-text `emphasized` verb of a pushed screen's header.

const ROOT = join(__dirname, '..', '..');

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : tsxFiles(path);
    return entry.name.endsWith('.tsx') ? [path] : [];
  });
}

function headerTextButtons(source: string): string[] {
  return source.match(/<HeaderTextButton\b[\s\S]*?\/>/g) ?? [];
}

const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

describe('sheet primary action usage', () => {
  test('FormSheet draws its verb as the prominent pill', () => {
    const verb = headerTextButtons(read('src/design/components/FormSheet.tsx')).filter((b) => /label=\{verb\.label\}/.test(b));
    expect(verb).toHaveLength(1);
    expect(verb[0]).toMatch(/\bprominent\b/);
  });

  test('SheetHeader draws an emphasized trailing verb as the pill, Cancel as the round close button', () => {
    const source = read('src/design/components/SheetHeader.tsx');
    expect(source).toMatch(/<HeaderTextButton \{\.\.\.rightAction\} prominent=\{rightAction\.emphasized\} \/>/);
    expect(source).toMatch(/<SheetCloseButton label=\{leftAction\.label\}/);
    expect(headerTextButtons(source)).toHaveLength(1);
  });

  test('FormSheet draws its leading Cancel or Back as the round close button, labelled', () => {
    const source = read('src/design/components/FormSheet.tsx');
    expect(source).toMatch(/<SheetCloseButton\s+label=\{leadingAction\?\.label \?\? cancelText\}/);
    expect(headerTextButtons(source).filter((b) => /cancelText/.test(b))).toEqual([]);
  });

  test('the composer uses the shared SendButton', () => {
    const source = read('app/threads/[id].tsx');
    expect(source).toMatch(/<SendButton\b/);
    expect(source).not.toMatch(/function SendButton\b/);
  });

  const sheetFiles = [...tsxFiles(join(ROOT, 'app')), ...tsxFiles(join(ROOT, 'src'))].filter((file) =>
    /<Modal\b/.test(readFileSync(file, 'utf8')),
  );

  // What this covers: every <HeaderTextButton> in a file that renders a
  // <Modal>. A way out (Cancel, Back) is the round SheetCloseButton, never
  // text, so each text button left there must be the verb, drawn
  // `prominent`. A verb left as text (with `emphasized` or with neither
  // prop) fails, and so does a Cancel drawn as text. It does not see bars
  // built from other components or a Modal rendered from another file.
  test.each(sheetFiles.map((file) => [file.slice(ROOT.length + 1), file]))(
    '%s: every bar action in a drawn sheet is the round close button or the prominent verb',
    (_name, file) => {
      for (const button of headerTextButtons(readFileSync(file, 'utf8'))) {
        expect(button).not.toMatch(/\bemphasized\b/);
        expect(button).toMatch(/\bprominent\b/);
      }
    },
  );
});
