import {
  FIELD_MAX_BORDER,
  FIELD_MIN_HEIGHT,
  inputTextLayout,
  tallestSingleLine,
} from './input-text';
import { typography } from './tokens';

// The app's tsconfig has no Node types; Jest runs this under Node, so the
// modules it reads files with are typed here, narrowly.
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
// The keyboard rule and the field text rule (DESIGN.md, Keyboard and fields).
// -----------------------------------------------------------------------------
// This test is the guard:
//   1. Only the shared KeyboardAvoider (src/design/components/KeyboardAvoider.tsx)
//      uses a KeyboardAvoidingView, React Native's or the keyboard
//      controller's: every screen and sheet gets the one behaviour from
//      KeyboardAvoider and KeyboardScrollView.
//   2. Only the shared component and the root layout (its KeyboardProvider)
//      import react-native-keyboard-controller.
//   3. No screen hand-tunes a keyboardVerticalOffset.
//   4. A raw TextInput lives only in the shared fields (Input, SearchField)
//      and the chat composer; the shared fields set no line height of their
//      own, and the composer is multiline.
//   5. A single-line field carries no lineHeight and fills its box; a
//      multiline one keeps the language's line height and top alignment.
// =============================================================================

const ROOT = join(__dirname, '..', '..');
const SOURCE_DIRS = ['app', 'src', 'components', 'hooks', 'modules', 'constants'];
const SOURCE_EXTENSIONS = ['.ts', '.tsx'];
const TEST_FILE = /\.test\.tsx?$/;

const SHARED_AVOIDER = 'src/design/components/KeyboardAvoider.tsx';
const ROOT_LAYOUT = 'app/_layout.tsx';
const KEYBOARD_CONTROLLER = 'react-native-keyboard-controller';

/** Files allowed to render a raw TextInput. */
const SHARED_FIELDS = ['src/design/components/Input.tsx', 'src/design/components/SearchField.tsx'];
/** The chat composer: a multiline TextInput of its own (it grows in a pill). */
const MULTILINE_ONLY = ['app/threads/[id].tsx'];

function sourceFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === 'node_modules' || entry.name.startsWith('.') ? [] : sourceFiles(path);
    }
    if (TEST_FILE.test(entry.name)) return [];
    return SOURCE_EXTENSIONS.some((ext) => entry.name.endsWith(ext)) ? [path] : [];
  });
}

/** Repo-relative, forward slashes, so the allowlists read the same everywhere. */
function rel(path: string): string {
  return relative(ROOT, path).split(sep).join('/');
}

/** Comments may name the components; only code counts. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

const files = SOURCE_DIRS.flatMap((dir) => sourceFiles(join(ROOT, dir))).map((path) => ({
  path: rel(path),
  code: stripComments(readFileSync(path, 'utf8')),
}));

function codeOf(path: string): string {
  return files.find((f) => f.path === path)?.code ?? '';
}

/** The names a file imports from `moduleName` (named imports only). */
function namedImports(source: string, moduleName: string): string[] {
  const quoted = moduleName.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  const pattern = new RegExp(`import\\s*(?:type\\s*)?\\{([^}]*)\\}\\s*from\\s*['"]${quoted}['"]`, 'g');
  return [...source.matchAll(pattern)].flatMap((m) =>
    m[1]
      .split(',')
      .map((part) => part.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0])
      .filter(Boolean),
  );
}

function importsModule(source: string, moduleName: string): boolean {
  const quoted = moduleName.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  return new RegExp(`(from\\s*|require\\(\\s*|import\\(\\s*|import\\s+)['"]${quoted}['"]`).test(source);
}

/** Each `<TextInput …>` opening tag in a file, props included. */
function textInputTags(source: string): string[] {
  return [...source.matchAll(/<TextInput\b[\s\S]*?\/?>(?=\s*(?:\n|<|\{|\)))/g)].map((m) => m[0]);
}

describe('the keyboard rule goes through the shared KeyboardAvoider', () => {
  it('reads the source tree', () => {
    expect(files.length).toBeGreaterThan(100);
    expect(codeOf(SHARED_AVOIDER)).toContain('KeyboardAvoidingView');
  });

  it('imports KeyboardAvoidingView from react-native nowhere', () => {
    const offenders = files
      .filter(
        (f) =>
          namedImports(f.code, 'react-native').includes('KeyboardAvoidingView') ||
          /\bReactNative\.KeyboardAvoidingView\b|require\(\s*['"]react-native['"]\s*\)\.KeyboardAvoidingView/.test(
            f.code,
          ),
      )
      .map((f) => f.path);
    expect(offenders).toEqual([]);
  });

  it('uses a KeyboardAvoidingView only inside the shared component', () => {
    const offenders = files
      .filter((f) => f.path !== SHARED_AVOIDER && /\bKeyboardAvoidingView\b/.test(f.code))
      .map((f) => f.path);
    expect(offenders).toEqual([]);
  });

  it('imports the keyboard controller only in the shared component and the root layout', () => {
    const importers = files.filter((f) => importsModule(f.code, KEYBOARD_CONTROLLER)).map((f) => f.path);
    expect(importers.sort()).toEqual([ROOT_LAYOUT, SHARED_AVOIDER].sort());
    expect(namedImports(codeOf(ROOT_LAYOUT), KEYBOARD_CONTROLLER)).toEqual(['KeyboardProvider']);
    expect(codeOf(ROOT_LAYOUT)).toMatch(/<KeyboardProvider>/);
  });

  it('hand-tunes no keyboardVerticalOffset', () => {
    const offenders = files.filter((f) => /\bkeyboardVerticalOffset\b/.test(f.code)).map((f) => f.path);
    expect(offenders).toEqual([]);
  });
});

describe('text fields', () => {
  const rawInputFiles = files.filter((f) => /<TextInput\b/.test(f.code)).map((f) => f.path);

  it('draws a raw TextInput only in the shared fields and the chat composer', () => {
    expect(rawInputFiles.sort()).toEqual([...SHARED_FIELDS, ...MULTILINE_ONLY].sort());
  });

  it('sets no line height in the shared fields: it comes from inputTextLayout', () => {
    for (const path of SHARED_FIELDS) {
      const code = codeOf(path);
      expect({ path, lineHeight: /\blineHeight\b/.test(code) }).toEqual({ path, lineHeight: false });
      expect({ path, layout: /inputTextLayout\(/.test(code) }).toEqual({ path, layout: true });
    }
  });

  it('keeps the composer multiline', () => {
    for (const path of MULTILINE_ONLY) {
      const tags = textInputTags(codeOf(path));
      expect(tags.length).toBeGreaterThan(0);
      for (const tag of tags) expect({ path, multiline: /\bmultiline\b/.test(tag) }).toEqual({ path, multiline: true });
    }
  });

  it.each(['en', 'ar'] as const)('gives a single-line %s field no lineHeight, centred in its box', (locale) => {
    const layout = inputTextLayout(false, locale);
    expect(layout.lineHeight).toBeUndefined();
    expect('lineHeight' in layout).toBe(false);
    expect(layout.textAlignVertical).toBe('center');
    expect(layout.alignSelf).toBe('stretch');
  });

  it('gives a multiline field the language line height, from the top', () => {
    expect(inputTextLayout(true, 'en')).toEqual({
      lineHeight: typography.scale.callout.lineHeight,
      textAlignVertical: 'top',
    });
    expect(inputTextLayout(true, 'ar')).toEqual({
      lineHeight: typography.scale.callout.arLineHeight,
      textAlignVertical: 'top',
    });
  });

  it('holds the Arabic line at the largest text size inside a single-line field', () => {
    // The box is taller than Plex Sans Arabic's line box at the top text
    // scale, so the marks above and below are never clipped.
    expect(tallestSingleLine()).toBeLessThanOrEqual(FIELD_MIN_HEIGHT - 2 * FIELD_MAX_BORDER);
  });
});
