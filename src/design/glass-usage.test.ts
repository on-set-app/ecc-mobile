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
// Glass goes through the material component (DESIGN.md, Materials).
// -----------------------------------------------------------------------------
// The design draws frosted glass on cards, tiles, chips, segments, search,
// sheets, buttons, the tab bar and the floating dock. Every one of them is a
// MaterialSurface (components/ui/chrome-material.tsx) with a tone from the
// tokens, and every one has a solid twin: under Reduce Transparency and
// Increase Contrast, on iOS before 26 and on Android it is the tone's opaque
// fill. Glass never sits on glass: a surface inside a glass surface draws its
// veil alone. The decision is src/lib/material.ts, tested there.
//
// This test is the guard:
//   1. Only the material file imports a glass module or draws a glass view.
//   2. Only the shared design components import the material file, so a
//      screen gets glass by using Card, Chip, Segment… never by hand.
//   3. The material file reads the live settings (once, at the root, through
//      the accessibility settings provider), decides through materialKind,
//      and draws the solid twin and the veil from the tokens in ONE tree.
//   4. Only the decision and the material name the Glass kind.
//   5. Parts repeated per row never mount their own glass view.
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
const GLASS_COMPONENT =
  /<\s*(GlassView|GlassContainer|BlurView|LiquidGlassView|LiquidGlassContainerView)\b/;

const MATERIAL = 'components/ui/chrome-material.tsx';
const MATERIAL_DECISION = 'src/lib/material.ts';
const SETTINGS_PROVIDER = 'hooks/use-accessibility-settings.tsx';
/** Parts repeated per row: they must not own glass (or only on request). */
const PER_ROW_PARTS = [
  'src/design/components/Button.tsx',
  'src/design/components/Chip.tsx',
  'src/design/components/ListGroup.tsx',
  'src/design/components/Surface.tsx',
  'src/design/components/Tag.tsx',
  'src/design/components/Tile.tsx',
];
/** Where the shared parts live: the only importers of the material. */
const DESIGN_COMPONENTS = 'src/design/components/';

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

const materialUsers = files.filter((f) => f.path !== MATERIAL && importsFile(f, MATERIAL));

describe('glass goes through the material component', () => {
  test('the scan sees the app (guards against an empty walk)', () => {
    expect(files.length).toBeGreaterThan(100);
    expect(files.map((f) => f.path)).toEqual(expect.arrayContaining([MATERIAL, MATERIAL_DECISION]));
    expect(materialUsers.length).toBeGreaterThan(5);
  });

  test('glass and blur are imported or drawn only in the material file', () => {
    const offenders = files
      .filter((f) => usesGlass(f.code))
      .map((f) => f.path)
      .filter((path) => path !== MATERIAL);
    expect(offenders).toEqual([]);
    expect(usesGlass(codeOf(MATERIAL))).toBe(true);
  });

  test('only the shared design components import the material', () => {
    const offenders = materialUsers
      .map((f) => f.path)
      .filter((path) => !path.startsWith(DESIGN_COMPONENTS));
    expect(offenders).toEqual([]);
  });

  test('the import check resolves the alias and relative paths alike', () => {
    const probe = (code: string) =>
      importsFile({ path: 'src/design/components/Probe.tsx', code }, MATERIAL);
    expect(probe("import { X } from '@/components/ui/chrome-material';")).toBe(true);
    expect(probe("import { X } from '../../../components/ui/chrome-material';")).toBe(true);
    expect(probe("import { X } from '@/components/ui/chrome-material-extra';")).toBe(false);
  });

  // Every glass surface turns solid under Reduce Transparency, Increase
  // Contrast, on older iOS and on Android; the material reads those live and
  // decides through the tested function.
  test('the material reads the live settings and decides through materialKind', () => {
    const provider = codeOf(SETTINGS_PROVIDER);
    expect(provider).toMatch(/\buseReduceTransparency\(\)/);
    expect(provider).toMatch(/\buseIncreaseContrast\(\)/);
    const code = codeOf(MATERIAL);
    expect(code).toMatch(/\buseAccessibilitySettings\(\)/);
    expect(code).toMatch(/\bplatform: Platform\.OS/);
    expect(code).toMatch(/\bisLiquidGlassAvailable\(\)/);
    expect(code).toMatch(/\bmaterialKind\(/);
  });

  test('every glass surface has its solid twin and its veil from the tokens', () => {
    const code = codeOf(MATERIAL);
    // The solid twin: the tone's opaque fill when the kind is Solid.
    expect(code).toMatch(/kind === MaterialKinds\.Solid[\s\S]*?\bspec\.solid\b/);
    // iOS 27 clear glass: text sits on the veil, never on the glass alone.
    expect(code).toMatch(/colors=\{spec\.veil\}/);
    // Glass on glass is never drawn: children learn they sit on glass.
    expect(code).toMatch(/<InsideGlassContext value=\{putsChildrenOnGlass\(kind\)\}>/);
  });

  // Changing material (Reduce Transparency on, a sheet open) must not
  // remount what the surface holds: one return, layers swapped for nulls.
  test('the material surface keeps one tree in every material', () => {
    const code = codeOf(MATERIAL);
    const start = code.indexOf('export function MaterialSurface(');
    const end = code.indexOf('export interface AccentSurfaceProps');
    expect(start).toBeGreaterThan(-1);
    const body = code.slice(start, end);
    expect(body.match(/\breturn\b/g)).toHaveLength(1);
  });

  test.each(PER_ROW_PARTS)('%s never owns glass unless asked', (path) => {
    const code = codeOf(path);
    const surfaces = code.match(/<MaterialSurface\b[^>]*>/g) ?? [];
    expect(surfaces.length).toBeGreaterThan(0);
    for (const surface of surfaces) expect(surface).toMatch(/\bownGlass=\{(false|glass)\}/);
  });

  test('only the decision and the material name the Glass kind', () => {
    const owners = [MATERIAL_DECISION, MATERIAL];
    const offenders = files
      .filter((f) => !owners.includes(f.path))
      .filter((f) => /\bMaterialKinds\.Glass\b/.test(f.code))
      .map((f) => f.path);
    expect(offenders).toEqual([]);
  });

  test('the glass tones are read only by the material', () => {
    const offenders = files
      .filter((f) => f.path !== MATERIAL && f.path !== 'src/design/theme.ts')
      .filter((f) => /\btheme\.glass\b|\bcolor\.glass\b/.test(f.code))
      .map((f) => f.path);
    expect(offenders).toEqual([]);
  });

  test('a card takes its corner radius as a prop, never as borderRadius in its style', () => {
    // The material draws the fill, the veil and the glass from cornerRadius;
    // a different borderRadius in style leaves the canvas in the corners.
    const offenders = files
      .filter((f) => /<(Surface|MaterialSurface)\b[^>]*\bstyle=\{[^>]*\bborderRadius\b/.test(f.code))
      .map((f) => f.path);
    expect(offenders).toEqual([]);
  });
});
