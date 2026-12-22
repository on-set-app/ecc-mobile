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
  const fade = code('src/design/components/QuietFadeIn.tsx');
  // Every screen built on it, and the other success moments.
  const SUCCESS_SCREENS = [
    'app/roles/[id]/applied.tsx',
    'app/bookings/[id]/accepted.tsx',
    'app/projects/[id]/submitted.tsx',
    'app/setup-done.tsx',
  ];
  const MOMENTS = [
    'src/screens/verification/VerificationStateIcon.tsx',
    'src/screens/referral/SeatEarnedNote.tsx',
  ];
  const MOVING = /\b(scale|withSpring|withRepeat|withDelay|strokeDash\w*|useAnimatedProps|ZoomIn|BounceIn|FadeIn)\b/;

  it('has one action and says the result once: the centred title is the heading, with no header above it', () => {
    expect(screen.match(/<Button\b/g)).toHaveLength(1);
    expect(screen.match(/accessibilityRole="header"/g)).toHaveLength(1);
    expect(screen).toMatch(/<Text variant="hero"[^>]*accessibilityRole="header"/);
    expect(screen).not.toMatch(/\bheading\b/);
    for (const path of SUCCESS_SCREENS) {
      const source = code(path);
      expect(source).toMatch(/<SuccessScreen\b/);
      expect(source).not.toMatch(/\bheading=/);
    }
  });

  it('stands on the plain canvas: no moving backdrop or texture behind a success', () => {
    for (const source of [screen, mark, ...SUCCESS_SCREENS.map(code), ...MOMENTS.map(code)]) {
      expect(source).not.toMatch(/MotionBackdrop|TextureBackdrop|DriftView/);
    }
    expect(screen).toMatch(/backgroundColor: theme\.bg/);
  });

  it('fades the mark and the title in once through QuietFadeIn, and nothing else moves', () => {
    expect(screen).toMatch(/<QuietFadeIn\b[\s\S]*<SuccessMark \/>[\s\S]*\{title\}[\s\S]*<\/QuietFadeIn>/);
    // The mark itself is still: no pop, no spring, no check drawing itself.
    expect(mark).not.toMatch(/react-native-reanimated/);
    expect(mark).not.toMatch(MOVING);
    // The fade animates opacity alone, from success-moment's rule.
    expect(fade).toMatch(/SUCCESS_ENTRANCE/);
    expect(fade).toMatch(/animations: \{ opacity: withTiming\(/);
    expect(fade).not.toMatch(MOVING);
    expect(fade).not.toMatch(/transform/);
  });

  it('decides the fade from the system Reduce Motion setting alone', () => {
    expect(fade).toMatch(/const allowed = useMotionAllowed\(\);/);
    expect(fade).toMatch(/entering=\{allowed && play \? quietFade : undefined\}/);
    expect(fade).not.toMatch(/use-motion-effects|motionEffects/);
  });

  it('brings the other success moments to the same fade', () => {
    for (const path of MOMENTS) {
      const source = code(path);
      expect(source).toMatch(/<QuietFadeIn\b/);
      expect(source).not.toMatch(/AnimatedIcon|react-native-reanimated/);
    }
  });

  it('draws the mark’s solid twin under Reduce Transparency and Increase Contrast', () => {
    expect(mark).toMatch(/const solid = reduceTransparency \|\| increaseContrast;/);
  });
});

describe('MotionBackdrop (Welcome, Sign out)', () => {
  const backdrop = code('src/design/components/MotionBackdrop.tsx');

  it('is still under the system Reduce Motion setting alone', () => {
    expect(backdrop).toMatch(/const allowed = useMotionAllowed\(\);/);
    expect(backdrop).not.toMatch(/use-motion-effects/);
    expect(backdrop).toMatch(/source=\{allowed \? source : \(stillSource \?\? source\)\}/);
    expect(backdrop).toMatch(/autoplay=\{allowed\}/);
  });
});
