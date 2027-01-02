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
// Glass on what you tap, through the material component (DESIGN.md, Materials).
// -----------------------------------------------------------------------------
// You tap it and it sits on the page or floats: glass (round buttons, the
// dock's pieces, sheets, the controls over a photo, the gold
// primary, the toast, and on the page the secondary buttons, chips and the
// search field). You tap it inside a card or a sheet: solid (the gold
// primary excepted). You read it: solid (cards, tiles, list groups, tags,
// fields, plain tones, opaque everywhere). Glass is the system's regular
// Liquid Glass, interactive where it is a touch target, under a thin veil
// that keeps our inks at a minimum contrast. Every glass surface turns
// solid under Reduce Transparency and Increase Contrast, on iOS before 26,
// on Android and on web. The decision is src/lib/material.ts, tested there.
//
// This test is the guard:
//   1. Only the material file imports a glass module or draws a glass view.
//   2. Only the shared design components import the material file, so a
//      screen gets glass by using RoundButton, SheetPanel… never by
//      hand.
//   3. The material reads the live settings (once, at the root, through the
//      accessibility settings provider), decides through materialKind, and
//      draws the regular variant (never clear), the system touch response
//      for touch targets, the veil from the tokens and the solid fallback,
//      in ONE tree whose view never changes with a setting.
//   4. The content parts draw only plain tones; the chrome parts draw glass
//      tones.
//   5. Only the decision and the material name the Glass kind, and only the
//      material reads the tones.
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
/** Where the shared parts live: the only importers of the material. */
const DESIGN_COMPONENTS = 'src/design/components/';

/** The content layer: drawn in plain tones only, never glass. */
const CONTENT_PARTS = [
  'src/design/components/ConfirmSheetProvider.tsx',
  'src/design/components/FormCard.tsx',
  'src/design/components/ListGroup.tsx',
  'src/design/components/Segment.tsx',
  'src/design/components/Surface.tsx',
  'src/design/components/Tag.tsx',
  'src/design/components/Tile.tsx',
];
/** The chrome, each with the glass tone it draws and whether it holds a touch target of its own. */
const CHROME_PARTS: [path: string, tone: string, interactive: boolean][] = [
  ['src/design/components/RoundButton.tsx', 'roundButton', true],
  ['src/design/components/FloatingActionBar.tsx', 'roundButton', true],
  ['src/design/components/SearchField.tsx', 'searchField', false],
  ['src/design/components/Toast.tsx', 'toast', false],
  ['src/design/components/SheetPanel.tsx', 'sheet', false],
  ['src/design/components/OverlayChip.tsx', 'overlay', true],
  ['src/design/components/MediaRoundButton.tsx', 'mediaPill', true],
  ['src/design/components/ComposerCapsule.tsx', 'composer', false],
];
/** The glass tones, by name (src/design/tokens.ts GLASS_TONES). */
const GLASS_TONE_NAMES = [
  'roundButton',
  'sheet',
  'overlay',
  'mediaPanel',
  'mediaButton',
  'mediaPill',
  'goldButton',
  'pageButton',
  'pageChip',
  'pageChipOn',
  'searchField',
  'toast',
  'composer',
];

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

describe('glass only on chrome, through the material component', () => {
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
    expect(code).toMatch(/\bglassTone: isGlassTone\(tone\)/);
  });

  test('the glass is the regular variant, never clear', () => {
    const code = codeOf(MATERIAL);
    expect(code).toMatch(/glassEffectStyle: onOwnGlass \? \('regular' as const\) : \('none' as const\)/);
    expect(code).not.toMatch(/['"]clear['"]/);
  });

  test('a touch target on its own glass gets the system touch response, not the pressed fill', () => {
    const code = codeOf(MATERIAL);
    expect(code).toMatch(/\bisInteractive: interactive\b/);
    expect(code).toMatch(/pressed && !systemPressResponse\(kind, interactive\)/);
  });

  test('every glass surface has its solid fallback and its veil from the tokens', () => {
    const code = codeOf(MATERIAL);
    // The solid fallback: the tone's opaque fill when the kind is Solid.
    expect(code).toMatch(/kind === MaterialKinds\.Solid[\s\S]*?\bspec\.solid\b/);
    // Text on glass sits on the veil, which holds the minimum contrast.
    expect(code).toMatch(/colors=\{spec\.veil\}/);
    // Glass on glass is never drawn: children learn they sit on glass.
    expect(code).toMatch(/<InsideGlassContext value=\{putsChildrenOnGlass\(kind\)\}>/);
  });

  // Changing material (Reduce Transparency on) must not remount what the
  // surface holds: one return, layers swapped for nulls, and a frame view
  // chosen from fixed facts only (platform, tone, ownGlass), never the kind.
  test('the material surface keeps one tree in every material', () => {
    const code = codeOf(MATERIAL);
    const start = code.indexOf('export function MaterialSurface(');
    const end = code.indexOf('export interface AccentSurfaceProps');
    expect(start).toBeGreaterThan(-1);
    const body = code.slice(start, end);
    expect(body.match(/\breturn\b/g)).toHaveLength(1);
    const frame = /const Frame = ([^;]+);/.exec(body)?.[1] ?? '';
    expect(frame).toMatch(/GlassView : View/);
    expect(frame).not.toMatch(/\bkind\b|\bsettings\b|\bsolid\b/);
  });

  test.each(CONTENT_PARTS)('%s draws only plain tones', (path) => {
    const code = codeOf(path);
    expect(code).toMatch(/<(MaterialSurface|Surface)\b/);
    for (const tone of GLASS_TONE_NAMES) expect(code).not.toMatch(new RegExp(`['"]${tone}['"]`));
  });

  test("Button: secondary and outline are page controls; tinted stays plain; the primary is gold glass", () => {
    const code = codeOf('src/design/components/Button.tsx');
    expect(code).toMatch(/secondary: 'pageButton'/);
    expect(code).toMatch(/outline: 'pageButton'/);
    expect(code).toMatch(/<AccentSurface\b[^>]*\binteractive\b/);
    expect(code).toMatch(/tinted: 'chipAccent'/);
    expect(code).toMatch(/media: 'mediaButton'/);
    expect(code).toMatch(/mediaPill: 'mediaPill'/);
  });

  test.each(CHROME_PARTS)('%s draws the %s glass tone', (path, tone, interactive) => {
    const surfaces = codeOf(path).match(/<MaterialSurface\b[^>]*>/g) ?? [];
    const own = surfaces.filter((surface) => surface.includes(`tone="${tone}"`));
    expect(own.length).toBeGreaterThan(0);
    // A touch target says so (OverlayChip's read-only label beside its pill
    // does not); a surface that only holds controls never does.
    expect(own.some((surface) => /\binteractive\b/.test(surface))).toBe(interactive);
  });

  test('a chip is a page control: glass on the page, solid inside a card or a sheet', () => {
    const code = codeOf('src/design/components/Chip.tsx');
    expect(code).toMatch(/selected \? 'pageChipOn' : 'pageChip'/);
    expect(code).toMatch(/<MaterialSurface\b[^>]*\binteractive=/);
    // Rows of chips on the page share one glass group.
    expect(code).toMatch(/<GlassGroup\b/);
  });

  test('the page controls are glass only on the page (the decision knows them)', () => {
    const code = codeOf(MATERIAL);
    expect(code).toMatch(/\bpageControl: isPageControlTone\(tone\)/);
    expect(code).toMatch(/\binsideContent: use\(InsideContentContext\)/);
    expect(code).toMatch(/<InsideContentContext value=\{holdsContent\(tone\) \|\| insideContent\}>/);
  });

  test('the gold primary is glass, its gold gradient the solid twin, in one tree', () => {
    const code = codeOf(MATERIAL);
    const start = code.indexOf('export function AccentSurface(');
    const body = code.slice(start);
    expect(start).toBeGreaterThan(-1);
    expect(body.match(/\breturn\b/g)).toHaveLength(1);
    expect(body).toMatch(/useMaterialKind\('goldButton'\)/);
    expect(body).toMatch(/const Frame = GLASS_PLATFORM_VIEWS \? GlassView : View;/);
    expect(body).toMatch(/colors=\{\[theme\.accentGradient\.start, theme\.accentGradient\.end\]\}/);
    expect(body).toMatch(/colors=\{spec\.veil\}/);
  });

  test('the dock has no bar behind its buttons: each is its own glass, in one group', () => {
    const code = codeOf('src/design/components/FloatingActionBar.tsx');
    expect(code).not.toMatch(/tone="bar"/);
    expect(code).toMatch(/<GlassGroup\b/);
    expect(code).toMatch(/<AccentSurface\b[^>]*\binteractive\b/);
    // Lifted by the page's scroll edge effect (iOS 26+) or a soft fade that
    // takes no touch, never by a fill beneath the buttons.
    expect(code).toMatch(/NativeScrollEdgeElementsView/);
    expect(code).toMatch(/<LinearGradient\s+(?:\/\/[^\n]*\n\s*)*pointerEvents="none"/);
    expect(code).not.toMatch(/backgroundColor: theme\.bg/);
  });

  test('every switch is the shared gold one', () => {
    const offenders = files
      .filter((f) => f.path !== 'src/design/components/ToggleSwitch.tsx')
      .filter((f) => /<Switch\b/.test(f.code))
      .map((f) => f.path);
    expect(offenders).toEqual([]);
    expect(codeOf('src/design/components/ToggleSwitch.tsx')).toMatch(/true: theme\.accent\b/);
  });

  test('only the decision and the material name the Glass kind', () => {
    const owners = [MATERIAL_DECISION, MATERIAL];
    const offenders = files
      .filter((f) => !owners.includes(f.path))
      .filter((f) => /\bMaterialKinds\.Glass\b/.test(f.code))
      .map((f) => f.path);
    expect(offenders).toEqual([]);
  });

  test('the tones are read only by the material', () => {
    const offenders = files
      .filter((f) => f.path !== MATERIAL && f.path !== 'src/design/theme.ts')
      .filter((f) => /\btheme\.material\b|\bcolor\.material\b/.test(f.code))
      .map((f) => f.path);
    expect(offenders).toEqual([]);
  });

  test('a card takes its corner radius as a prop, never as borderRadius in its style', () => {
    // The material draws the fill and the rim from cornerRadius; a different
    // borderRadius in style leaves the canvas in the corners.
    const offenders = files
      .filter((f) => /<(Surface|MaterialSurface)\b[^>]*\bstyle=\{[^>]*\bborderRadius\b/.test(f.code))
      .map((f) => f.path);
    expect(offenders).toEqual([]);
  });
});
