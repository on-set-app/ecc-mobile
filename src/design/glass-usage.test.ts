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
  dirname(path: string): string;
  relative(from: string, to: string): string;
  sep: string;
}
declare const __dirname: string;
declare function require(id: 'fs'): FsLike;
declare function require(id: 'path'): PathLike;
const { existsSync, readFileSync, readdirSync } = require('fs');
const { join, dirname, relative, sep } = require('path');

// =============================================================================
// Glass is chrome, never content (DESIGN.md, Materials; simplification step 6;
// talent profile phase, M1 chrome kit).
// -----------------------------------------------------------------------------
// Liquid Glass and blur belong to the floating navigation layer only: the tab
// bar capsule, the round buttons at the top of a screen, the floating action
// bar and the controls laid over photos. Cards, rows, the offer, status tags,
// the in-page amber button, chips, segmented controls and sheet content are
// solid design-system surfaces, and glass never sits on glass. System bars,
// sheets and menus get their glass from iOS itself and need no code here.
//
// This test is the guard, in two strict allowlists:
//   1. Only the chrome material files import a glass module or draw a glass
//      view: components/ui/chrome-material.tsx (Liquid Glass, with its solid
//      twin) and the tab bar background (which adds the older-iOS blur).
//   2. Only named floating chrome imports those files.
// Adding a file to either list is a design decision (floating chrome over
// scrolling content only), and the file must fall back to a solid surface
// under Reduce Transparency, Increase Contrast, on older iOS (kit) and on
// Android: the decision is src/lib/floating-chrome.ts, tested there.
// =============================================================================

const ROOT = join(__dirname, '..', '..');
const SOURCE_DIRS = ['app', 'src', 'components', 'hooks', 'modules', 'constants'];
const SOURCE_EXTENSIONS = ['.ts', '.tsx'];
const TEST_FILE = /\.test\.tsx?$/;

/** Native packages that draw glass or blur. */
const GLASS_MODULES = [
  'expo-glass-effect',
  'expo-blur',
  '@react-native-community/blur',
  '@callstack/liquid-glass',
] as const;

/**
 * Glass and blur views, by name, wherever they were imported from, and the
 * app's own bare glass fill (ChromeGlass), which has no solid twin by itself.
 */
const GLASS_COMPONENT =
  /<\s*(GlassView|GlassContainer|BlurView|LiquidGlassView|LiquidGlassContainerView|ChromeGlass)\b/;

const CHROME_MATERIAL = 'components/ui/chrome-material.tsx';
const TAB_BAR_BACKGROUND = 'components/ui/tab-bar-background.tsx';

/** The only files that may import a glass module or draw a glass view. */
const GLASS_SOURCE_ALLOWLIST = [CHROME_MATERIAL, TAB_BAR_BACKGROUND];

/** The chrome kit: floating controls drawn on the chrome material. */
const CHROME_KIT = [
  'src/design/components/FloatingActionBar.tsx',
  'src/design/components/OverlayChip.tsx',
  'src/design/components/RoundButton.tsx',
];

/** Each glass wrapper, and the only floating chrome that may import it. */
const GLASS_WRAPPER_ALLOWLIST: Record<string, readonly string[]> = {
  [CHROME_MATERIAL]: [TAB_BAR_BACKGROUND, ...CHROME_KIT],
  [TAB_BAR_BACKGROUND]: ['app/(tabs)/_layout.tsx'],
};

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

function importsModule(source: string, moduleName: string): boolean {
  const quoted = moduleName.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  return new RegExp(`(from\\s*|require\\(\\s*|import\\(\\s*|import\\s+)['"]${quoted}['"]`).test(source);
}

/** Every module specifier a file imports, requires or lazy-imports. */
function specifiers(source: string): string[] {
  const pattern = /(?:from\s*|require\(\s*|import\(\s*|import\s+)['"]([^'"]+)['"]/g;
  return [...source.matchAll(pattern)].map((m) => m[1]);
}

/**
 * True when `file` imports the repo file `target` (repo-relative, with
 * extension) by the `@/` alias or by a relative path.
 */
function importsFile(file: { path: string; code: string }, target: string): boolean {
  const wanted = target.replace(/\.tsx?$/, '');
  return specifiers(file.code).some((spec) => {
    let resolved: string | undefined;
    if (spec.startsWith('@/')) resolved = spec.slice(2);
    else if (spec.startsWith('.')) resolved = rel(join(ROOT, dirname(file.path), spec));
    return resolved?.replace(/\.tsx?$/, '') === wanted;
  });
}

interface ImportStatement {
  readonly statement: string;
  /** False for `import type …` and for braces holding only `type` names. */
  readonly importsValue: boolean;
}

/** Static `import … from '…'` statements (enough for the kit's own files). */
function importStatements(source: string): ImportStatement[] {
  const pattern = /\bimport\s+(type\s+)?([^'";]*?)\s*from\s*['"][^'"]+['"]/g;
  return [...source.matchAll(pattern)].map(([statement, typeOnly, names]) => {
    if (typeOnly) return { statement, importsValue: false };
    const braced = /\{([\s\S]*)\}/.exec(names);
    const before = braced ? names.slice(0, braced.index) : names;
    const hasDefaultOrNamespace = before.replace(/[\s,]/g, '') !== '';
    const valueNames = (braced?.[1] ?? '')
      .split(',')
      .map((name) => name.trim())
      .filter((name) => name !== '' && !name.startsWith('type '));
    return { statement, importsValue: hasDefaultOrNamespace || valueNames.length > 0 };
  });
}

function usesGlass(source: string): boolean {
  return GLASS_MODULES.some((name) => importsModule(source, name)) || GLASS_COMPONENT.test(source);
}

const files = SOURCE_DIRS.flatMap((dir) => sourceFiles(join(ROOT, dir))).map((path) => ({
  path: rel(path),
  code: stripComments(readFileSync(path, 'utf8')),
}));

function codeOf(path: string): string {
  return files.find((f) => f.path === path)?.code ?? '';
}

const wrapperEntries = Object.entries(GLASS_WRAPPER_ALLOWLIST);

describe('glass stays on floating chrome', () => {
  test('the scan sees the app (guards against an empty walk)', () => {
    expect(files.length).toBeGreaterThan(100);
    expect(files.map((f) => f.path)).toEqual(
      expect.arrayContaining([
        ...GLASS_SOURCE_ALLOWLIST,
        ...wrapperEntries.flatMap(([, consumers]) => consumers),
      ]),
    );
  });

  test('glass and blur are imported or drawn only in the chrome allowlist', () => {
    const offenders = files
      .filter((f) => usesGlass(f.code))
      .map((f) => f.path)
      .filter((path) => !GLASS_SOURCE_ALLOWLIST.includes(path));
    expect(offenders).toEqual([]);
  });

  test.each(wrapperEntries)('%s is imported only by its floating chrome', (wrapper, allowed) => {
    const offenders = files
      .filter((f) => f.path !== wrapper && importsFile(f, wrapper))
      .map((f) => f.path)
      .filter((path) => !allowed.includes(path));
    expect(offenders).toEqual([]);
  });

  test('the import check resolves the alias and relative paths alike', () => {
    const probe = (code: string) =>
      importsFile({ path: 'src/design/components/Probe.tsx', code }, CHROME_MATERIAL);
    expect(probe("import { X } from '@/components/ui/chrome-material';")).toBe(true);
    expect(probe("import { X } from '../../../components/ui/chrome-material';")).toBe(true);
    expect(probe("import { X } from '@/components/ui/chrome-material-extra';")).toBe(false);
  });

  test('no stale allowlist entries: each one still draws or uses glass', () => {
    for (const path of GLASS_SOURCE_ALLOWLIST) {
      expect(usesGlass(codeOf(path))).toBe(true);
    }
    for (const [wrapper, consumers] of wrapperEntries) {
      for (const path of consumers) {
        expect({ path, imports: importsFile({ path, code: codeOf(path) }, wrapper) }).toEqual({
          path,
          imports: true,
        });
      }
    }
  });

  // Every glass surface turns solid under Reduce Transparency, Increase
  // Contrast and on Android (the decision is floatingChromeKind /
  // tabBarBackgroundKind, tested in src/lib); the drawing files must route
  // through it and draw the solid `surface` twin.
  test('the chrome material reads the live settings and has a solid twin', () => {
    const code = codeOf(CHROME_MATERIAL);
    expect(code).toMatch(/\buseReduceTransparency\(\)/);
    expect(code).toMatch(/\buseIncreaseContrast\(\)/);
    expect(code).toMatch(/\bplatform: Platform\.OS/);
    expect(code).toMatch(/\bfloatingChromeKind\(useFloatingChromeSettings\(\)\)/);
    expect(code).toMatch(/\btheme\.surface\b/);
    // iOS 27 clear glass: labels sit on the translucent veil, not on glass.
    expect(code).toMatch(/\btheme\.chromeVeil\b/);
    // Nested glass composes in one container instead of stacking.
    expect(code).toMatch(/<GlassContainer\b/);
  });

  test('the tab bar background uses the same settings and has a solid twin', () => {
    const code = codeOf(TAB_BAR_BACKGROUND);
    expect(code).toMatch(/\btabBarBackgroundKind\(useFloatingChromeSettings\(\)\)/);
    expect(code).toMatch(/backgroundColor: theme\.surface/);
  });

  // The kit never draws bare glass (GLASS_COMPONENT covers ChromeGlass); it
  // draws ChromeSurface in the live kind, which carries the solid twin. No
  // file but the decision and the material may name the glass kind, so no
  // ChromeSurface can be forced onto glass past the settings.
  test.each(CHROME_KIT)('%s reads the live chrome kind', (path) => {
    expect(codeOf(path)).toMatch(/\buseFloatingChromeKind\(\)/);
  });

  test('only the decision and the material name the glass kind', () => {
    const owners = ['src/lib/floating-chrome.ts', 'src/lib/tab-bar-layout.ts', CHROME_MATERIAL];
    const offenders = files
      .filter((f) => !owners.includes(f.path))
      .filter((f) => /\bFloatingChromeKinds\.Glass\b|['"]glass['"]/.test(f.code))
      .map((f) => f.path);
    expect(offenders).toEqual([]);
  });

  // The bar holds the amber primary's glass inside its own: it must group them.
  test('the floating action bar groups its nested glass', () => {
    expect(codeOf('src/design/components/FloatingActionBar.tsx')).toMatch(/<ChromeSurface\b[\s\S]*?\bgroupsGlass\b/);
  });

  // A kit file that rendered another kit component would put glass on glass
  // (a RoundButton inside the bar). Types may be shared; values may not.
  test.each(CHROME_KIT)('%s imports no value from another kit file', (path) => {
    const others = CHROME_KIT.filter((kit) => kit !== path);
    const offenders = importStatements(codeOf(path))
      .filter((imp) => imp.importsValue)
      .filter((imp) => others.some((kit) => importsFile({ path, code: imp.statement }, kit)))
      .map((imp) => imp.statement);
    expect(offenders).toEqual([]);
  });

  test('the value-import check tells type imports from value imports', () => {
    const values = (code: string) => importStatements(code).map((imp) => imp.importsValue);
    expect(values("import type { A } from './RoundButton';")).toEqual([false]);
    expect(values("import { type A, type B } from './RoundButton';")).toEqual([false]);
    expect(values("import { RoundButton } from './RoundButton';")).toEqual([true]);
    expect(values("import { type A, RoundButton } from './RoundButton';")).toEqual([true]);
    expect(values("import RoundButton from './RoundButton';")).toEqual([true]);
  });
});
