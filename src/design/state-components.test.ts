// The app's tsconfig has no Node types; Jest runs this under Node, so the
// modules it reads files with are typed here, narrowly (as in glass-usage.test).
interface FsLike {
  readFileSync(path: string, encoding: 'utf8'): string;
}
interface PathLike {
  join(...parts: string[]): string;
}
declare const __dirname: string;
declare function require(id: 'fs'): FsLike;
declare function require(id: 'path'): PathLike;
const { readFileSync } = require('fs');
const { join } = require('path');

// =============================================================================
// EmptyState and SuccessScreen draw what the tested rules decide
// (empty-state.ts, success-moment.ts). Jest here runs under Node without a
// renderer, so this holds the wiring: the live settings go into the rules,
// and the views draw from their answers, not from rules of their own.
// =============================================================================

const ROOT = join(__dirname, '..', '..');
const code = (path: string) =>
  readFileSync(join(ROOT, path), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('EmptyState', () => {
  const source = code('src/design/components/EmptyState.tsx');

  it('lays out each variant from emptyStateLayout', () => {
    expect(source).toMatch(/emptyStateLayout\(variant\)/);
    expect(source).toMatch(/tone=\{layout\.tone\}/);
    expect(source).toMatch(/align=\{layout\.align\}/);
    expect(source).toMatch(/layout\.allowsAction/);
  });

  it('draws the card through Surface glass, which turns solid under Reduce Transparency and Increase Contrast', () => {
    expect(source).toMatch(/<Surface glass\b/);
    expect(source).not.toMatch(/backgroundColor:\s*theme\.(surface|bg)\b/);
  });

  it('keeps the inline variant free of an action, in its types', () => {
    expect(source).toMatch(/variant: typeof EmptyStateVariants\.Inline;[\s\S]*?action\?: never;/);
  });
});

describe('SuccessScreen', () => {
  const screen = code('src/screens/detail/SuccessScreen.tsx');
  const mark = code('src/design/components/SuccessMark.tsx');
  const backdrop = code('src/design/components/MotionBackdrop.tsx');

  it('has one action, and its header names the event', () => {
    expect(screen.match(/<Button\b/g)).toHaveLength(1);
    expect(screen).toMatch(/\{heading\}/);
  });

  it('decides the mark’s entrance from the system Reduce Motion setting alone', () => {
    expect(mark).toMatch(/successMarkEntrance\(\{ reduceMotion \}\)/);
    expect(mark).not.toMatch(/use-motion-effects|motionEffects/);
    // Without an entrance both values start at their end: nothing moves.
    expect(mark).toMatch(/useSharedValue\(entrance \? 0 : 1\)/);
  });

  it('draws the mark’s solid twin under Reduce Transparency and Increase Contrast', () => {
    expect(mark).toMatch(/const solid = reduceTransparency \|\| increaseContrast;/);
  });

  it('lays the texture from successBackdrop, still under the system Reduce Motion setting alone', () => {
    expect(screen).toMatch(/successBackdrop\(theme\.scheme\)/);
    expect(backdrop).toMatch(/const allowed = !useAccessibilitySettings\(\)\.reduceMotion;/);
    expect(backdrop).not.toMatch(/use-motion-effects/);
    expect(backdrop).toMatch(/source=\{allowed \? source : \(stillSource \?\? source\)\}/);
    expect(backdrop).toMatch(/autoplay=\{allowed\}/);
  });
});
