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

const pairs: Pair[] = [
  // ---- Light scheme ----
  { label: 'text.primary on bg (light)', fg: color.text.primary.light, bg: color.bg.light, level: 'normal' },
  { label: 'text.secondary on bg (light)', fg: color.text.secondary.light, bg: color.bg.light, level: 'normal' },
  { label: 'text.tertiary on bg (light)', fg: color.text.tertiary.light, bg: color.bg.light, level: 'large' },
  { label: 'text.primary on surface (light)', fg: color.text.primary.light, bg: color.surface.light, level: 'normal' },
  { label: 'accent on bg (light)', fg: color.accent.light, bg: color.bg.light, level: 'large' },
  { label: 'accentContrast on accent (light)', fg: color.accentContrast.light, bg: color.accent.light, level: 'normal' },
  { label: 'success on bg (light)', fg: color.success.light, bg: color.bg.light, level: 'large' },
  { label: 'warning on bg (light)', fg: color.warning.light, bg: color.bg.light, level: 'large' },
  { label: 'danger on bg (light)', fg: color.danger.light, bg: color.bg.light, level: 'normal' },
  { label: 'verified on bg (light)', fg: color.verified.light, bg: color.bg.light, level: 'large' },
  { label: 'minor on bg (light)', fg: color.minor.light, bg: color.bg.light, level: 'normal' },
  // seasonHighlight rides the accent family and is used as banner/badge
  // accent (its text sits on accentSoft fills), same class as accent-on-bg.
  { label: 'seasonHighlight on bg (light)', fg: color.seasonHighlight.light, bg: color.bg.light, level: 'large' },
  { label: 'successInk on successSoft (light)', fg: color.successInk.light, bg: color.successSoft.light, level: 'normal' },
  { label: 'warningInk on warningSoft (light)', fg: color.warningInk.light, bg: color.warningSoft.light, level: 'normal' },
  { label: 'text.secondary on chip (light)', fg: color.text.secondary.light, bg: color.chip.light, level: 'normal' },
  { label: 'accent on accentSoft (light)', fg: color.accent.light, bg: color.accentSoft.light, level: 'large' },
  { label: 'info on bg (light)', fg: color.info.light, bg: color.bg.light, level: 'large' },
  { label: 'booking.pending on bg (light)', fg: color.booking.pending.light, bg: color.bg.light, level: 'large' },
  { label: 'booking.active on bg (light)', fg: color.booking.active.light, bg: color.bg.light, level: 'large' },
  { label: 'booking.completed on bg (light)', fg: color.booking.completed.light, bg: color.bg.light, level: 'large' },
  { label: 'booking.disputed on bg (light)', fg: color.booking.disputed.light, bg: color.bg.light, level: 'normal' },

  // ---- Dark scheme ----
  { label: 'text.primary on bg (dark)', fg: color.text.primary.dark, bg: color.bg.dark, level: 'normal' },
  { label: 'text.secondary on bg (dark)', fg: color.text.secondary.dark, bg: color.bg.dark, level: 'normal' },
  { label: 'text.tertiary on bg (dark)', fg: color.text.tertiary.dark, bg: color.bg.dark, level: 'large' },
  { label: 'text.primary on surface (dark)', fg: color.text.primary.dark, bg: color.surface.dark, level: 'normal' },
  { label: 'accent on bg (dark)', fg: color.accent.dark, bg: color.bg.dark, level: 'large' },
  { label: 'accentContrast on accent (dark)', fg: color.accentContrast.dark, bg: color.accent.dark, level: 'normal' },
  { label: 'success on bg (dark)', fg: color.success.dark, bg: color.bg.dark, level: 'large' },
  { label: 'warning on bg (dark)', fg: color.warning.dark, bg: color.bg.dark, level: 'large' },
  { label: 'danger on bg (dark)', fg: color.danger.dark, bg: color.bg.dark, level: 'normal' },
  { label: 'verified on bg (dark)', fg: color.verified.dark, bg: color.bg.dark, level: 'large' },
  { label: 'minor on bg (dark)', fg: color.minor.dark, bg: color.bg.dark, level: 'normal' },
  { label: 'seasonHighlight on bg (dark)', fg: color.seasonHighlight.dark, bg: color.bg.dark, level: 'large' },
  { label: 'successInk on successSoft (dark)', fg: color.successInk.dark, bg: color.successSoft.dark, level: 'normal' },
  { label: 'warningInk on warningSoft (dark)', fg: color.warningInk.dark, bg: color.warningSoft.dark, level: 'normal' },
  { label: 'text.secondary on chip (dark)', fg: color.text.secondary.dark, bg: color.chip.dark, level: 'normal' },
  { label: 'accent on accentSoft (dark)', fg: color.accent.dark, bg: color.accentSoft.dark, level: 'large' },
  { label: 'info on bg (dark)', fg: color.info.dark, bg: color.bg.dark, level: 'large' },
  { label: 'booking.pending on bg (dark)', fg: color.booking.pending.dark, bg: color.bg.dark, level: 'large' },
  { label: 'booking.active on bg (dark)', fg: color.booking.active.dark, bg: color.bg.dark, level: 'large' },
  { label: 'booking.completed on bg (dark)', fg: color.booking.completed.dark, bg: color.bg.dark, level: 'large' },
  { label: 'booking.disputed on bg (dark)', fg: color.booking.disputed.dark, bg: color.bg.dark, level: 'normal' },
];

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
