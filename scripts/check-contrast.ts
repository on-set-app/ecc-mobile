/* eslint-disable no-console */
import { color } from '../src/design/tokens';

// =============================================================================
// WCAG 2.1 contrast verification for the ON-SET token system.
// -----------------------------------------------------------------------------
// Run with: pnpm exec tsx scripts/check-contrast.ts
// Exits non-zero if any required pair fails AA (4.5:1 normal text, 3:1 large).
// =============================================================================

type Hex = string;

function srgbToLinear(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function relativeLuminance(hex: Hex): number {
  const cleaned = hex.replace('#', '');
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  return (
    0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b)
  );
}

function contrast(a: Hex, b: Hex): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [light, dark] = la > lb ? [la, lb] : [lb, la];
  return (light + 0.05) / (dark + 0.05);
}

interface Pair {
  label: string;
  fg: Hex;
  bg: Hex;
  // 'normal' = AA 4.5, AAA 7. 'large' = AA 3, AAA 4.5. 'ui' = 3 (icons/borders).
  level: 'normal' | 'large' | 'ui';
}

// Every pair a token's usage note promises (mirrors the design system's
// tokens.mjs check), in both schemes.
type Scheme = 'light' | 'dark';
type Duo = { light: Hex; dark: Hex };
const grounds: Record<string, Duo> = {
  bg: color.bg,
  surface: color.surface,
  chip: color.chip,
};
const textOnGrounds: Record<string, Duo> = {
  'text.primary': color.text.primary,
  'text.secondary': color.text.secondary,
  'text.tertiary': color.text.tertiary,
  accentText: color.accentText,
};
const inkOnCanvas: Record<string, Duo> = {
  danger: color.danger,
  info: color.info,
  successInk: color.successInk,
  warningInk: color.warningInk,
  verified: color.verified,
  'booking.pending': color.booking.pending,
  'booking.active': color.booking.active,
  'booking.completed': color.booking.completed,
  'booking.cancelled': color.booking.cancelled,
};
const fixedPairs: [string, Duo, string, Duo, Pair['level']][] = [
  ['accentText', color.accentText, 'accentSoft', color.accentSoft, 'normal'],
  ['accentContrast', color.accentContrast, 'accent', color.accent, 'normal'],
  ['accentContrast', color.accentContrast, 'accentPressed', color.accentPressed, 'normal'],
  ['appleInk', color.appleInk, 'appleFill', color.appleFill, 'normal'],
  ['appleInk', color.appleInk, 'appleFillPressed', color.appleFillPressed, 'normal'],
  // The Apple button's edge must mark it against the canvas (3:1, like a control outline).
  ['appleEdge', color.appleEdge, 'bg', color.bg, 'ui'],
  ['appleEdge', color.appleEdge, 'surface', color.surface, 'ui'],
  ['dangerContrast', color.dangerContrast, 'danger', color.danger, 'normal'],
  ['successInk', color.successInk, 'successSoft', color.successSoft, 'normal'],
  ['warningInk', color.warningInk, 'warningSoft', color.warningSoft, 'normal'],
  ['danger', color.danger, 'dangerSoft', color.dangerSoft, 'normal'],
  ['info', color.info, 'infoSoft', color.infoSoft, 'normal'],
  // Project-type tiles: the icon on its own tint. Held to text contrast so
  // the same pair can carry a type label later.
  ...(Object.entries(color.projectType).map(
    ([group, sw]) =>
      [`projectType.${group}.icon`, sw.icon, `projectType.${group}.tint`, sw.tint, 'normal'] as [
        string,
        Duo,
        string,
        Duo,
        Pair['level'],
      ],
  )),
];

const schemes: Scheme[] = ['light', 'dark'];
const pairs: Pair[] = schemes.flatMap((sc) => [
  ...Object.entries(grounds).flatMap(([g, gv]) =>
    Object.entries(textOnGrounds).map(([f, fv]) => ({
      label: `${f} on ${g} (${sc})`, fg: fv[sc], bg: gv[sc], level: 'normal' as const,
    })),
  ),
  ...Object.entries(grounds).map(([g, gv]) => ({
    label: `borderControl on ${g} (${sc})`, fg: color.borderControl[sc], bg: gv[sc], level: 'ui' as const,
  })),
  ...Object.entries(grounds).map(([g, gv]) => ({
    label: `focusRing on ${g} (${sc})`, fg: color.focusRing[sc], bg: gv[sc], level: 'ui' as const,
  })),
  ...['bg', 'surface'].flatMap((g) =>
    Object.entries(inkOnCanvas).map(([f, fv]) => ({
      label: `${f} on ${g} (${sc})`, fg: fv[sc], bg: grounds[g][sc], level: 'normal' as const,
    })),
  ),
  ...fixedPairs.map(([f, fv, g, gv, level]) => ({
    label: `${f} on ${g} (${sc})`, fg: fv[sc], bg: gv[sc], level,
  })),
  { label: `slatePaper on slateInk (${sc})`, fg: color.slatePaper, bg: color.slateInk, level: 'normal' as const },
]);

const thresholds = { normal: 4.5, large: 3.0, ui: 3.0 };

let failed = 0;
const rows = pairs.map((p) => {
  const ratio = contrast(p.fg, p.bg);
  const need = thresholds[p.level];
  const pass = ratio >= need;
  if (!pass) failed++;
  return {
    label: p.label,
    fg: p.fg,
    bg: p.bg,
    ratio: ratio.toFixed(2),
    level: p.level,
    need: need.toFixed(1),
    status: pass ? 'PASS' : 'FAIL',
  };
});

const labelLen = Math.max(...rows.map((r) => r.label.length));
console.log(
  `${'label'.padEnd(labelLen)} | fg       | bg       | ratio | level  | need | status`,
);
console.log(
  `${'-'.repeat(labelLen)}-+----------+----------+-------+--------+------+--------`,
);
for (const r of rows) {
  console.log(
    `${r.label.padEnd(labelLen)} | ${r.fg.padEnd(8)} | ${r.bg.padEnd(8)} | ${r.ratio.padStart(5)} | ${r.level.padEnd(6)} | ${r.need.padStart(4)} | ${r.status}`,
  );
}

console.log();
console.log(`${pairs.length - failed}/${pairs.length} pairs pass.`);
if (failed > 0) {
  console.error(`✗ ${failed} contrast pair(s) below WCAG AA threshold`);
  process.exit(1);
} else {
  console.log('✓ All token pairs pass WCAG AA');
}
