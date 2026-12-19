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
// Glass is chrome, never content (DESIGN.md, Materials; simplification step 6).
// -----------------------------------------------------------------------------
// Liquid Glass and blur belong to the floating navigation layer only: today
// that is the tab bar capsule. Cards, rows, the offer, status tags, the amber
// button, chips, segmented controls and sheet content are solid design-system
// surfaces, and glass never sits on glass. System bars, sheets and menus get
// their glass from iOS itself and need no code here.
//
// This test is the guard: a glass or blur component imported anywhere but the
// chrome files below fails it. Adding a file to the allowlist is a design
// decision (floating chrome over scrolling content only), and the file must
// fall back to a solid surface under Reduce Transparency, Increase Contrast
// and on Android.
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

/** Glass and blur views, by name, wherever they were imported from. */
const GLASS_COMPONENT = /<\s*(GlassView|GlassContainer|BlurView|LiquidGlassView|LiquidGlassContainerView)\b/;

/** The app's own glass wrapper: its fill is the only glass the app draws. */
const GLASS_WRAPPER_MODULE = '@/components/ui/tab-bar-background';

/** The only files that may import a glass module or draw a glass view. */
const GLASS_SOURCE_ALLOWLIST = ['components/ui/tab-bar-background.tsx'];

/** The only floating chrome that may use the glass wrapper. */
const GLASS_WRAPPER_ALLOWLIST = ['app/(tabs)/_layout.tsx'];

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

function usesGlass(source: string): boolean {
  return GLASS_MODULES.some((name) => importsModule(source, name)) || GLASS_COMPONENT.test(source);
}

const files = SOURCE_DIRS.flatMap((dir) => sourceFiles(join(ROOT, dir))).map((path) => ({
  path: rel(path),
  code: stripComments(readFileSync(path, 'utf8')),
}));

describe('glass stays on floating chrome', () => {
  test('the scan sees the app (guards against an empty walk)', () => {
    expect(files.length).toBeGreaterThan(100);
    expect(files.map((f) => f.path)).toEqual(
      expect.arrayContaining([...GLASS_SOURCE_ALLOWLIST, ...GLASS_WRAPPER_ALLOWLIST]),
    );
  });

  test('glass and blur are imported or drawn only in the chrome allowlist', () => {
    const offenders = files
      .filter((f) => usesGlass(f.code))
      .map((f) => f.path)
      .filter((path) => !GLASS_SOURCE_ALLOWLIST.includes(path));
    expect(offenders).toEqual([]);
  });

  test('the glass wrapper is used only by floating chrome', () => {
    const offenders = files
      .filter((f) => importsModule(f.code, GLASS_WRAPPER_MODULE))
      .map((f) => f.path)
      .filter((path) => !GLASS_WRAPPER_ALLOWLIST.includes(path));
    expect(offenders).toEqual([]);
  });

  test('no stale allowlist entries: each one still draws or uses glass', () => {
    const byPath = new Map(files.map((f) => [f.path, f.code]));
    for (const path of GLASS_SOURCE_ALLOWLIST) {
      expect(usesGlass(byPath.get(path) ?? '')).toBe(true);
    }
    for (const path of GLASS_WRAPPER_ALLOWLIST) {
      expect(importsModule(byPath.get(path) ?? '', GLASS_WRAPPER_MODULE)).toBe(true);
    }
  });

  // Every glass surface turns solid under Reduce Transparency, Increase
  // Contrast and on Android (the decision itself is tabBarBackgroundKind,
  // tested in src/lib/tab-bar-layout.test.ts); the drawing file must route
  // through it.
  test.each(GLASS_SOURCE_ALLOWLIST)('%s falls back to a solid surface', (path) => {
    const code = files.find((f) => f.path === path)?.code ?? '';
    expect(code).toMatch(/\buseReduceTransparency\(\)/);
    expect(code).toMatch(/\buseIncreaseContrast\(\)/);
    expect(code).toMatch(/\btabBarBackgroundKind\(\{[\s\S]*?platform: Platform\.OS/);
    expect(code).toMatch(/backgroundColor: theme\.surface/);
  });
});
