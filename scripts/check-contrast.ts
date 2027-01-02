/* eslint-disable no-console */
import { color, type GlassMaterialTone, type MaterialTone, type MediaGlassTone } from '../src/design/tokens';

// =============================================================================
// WCAG 2.1 contrast verification for the ON-SET token system.
// -----------------------------------------------------------------------------
// Run with: pnpm exec tsx scripts/check-contrast.ts
// Exits non-zero if any required pair fails AA (4.5:1 normal text, 3:1 large
// text, icons and borders).
//
// Materials (DESIGN.md, Materials):
//   - Every opaque fill is held to AA with the inks it carries: the plain
//     tones of the content layer and the solid twins of the glass tones (the
//     fallback under Reduce Transparency, Increase Contrast, Android, older
//     iOS and web).
//   - Glass cannot be measured: the regular variant adapts to what is behind
//     it, and iOS 26/27 let the person set it clear or tinted. So the inks
//     we draw on glass are held to a minimum over the tone's veil ALONE,
//     composited on a pure black and a pure white backdrop, as if the glass
//     were fully clear. Text needs AA (4.5:1); a glass tone that carries
//     only icons (round buttons) needs 3:1. The glass only adds to that.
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

/** An `rgba(r, g, b, a)` veil composited over an opaque backdrop, as hex (an opaque hex passes through). */
function over(rgba: string, backdrop: Hex): Hex {
  if (rgba.startsWith('#')) return rgba;
  const m = /rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)/.exec(rgba);
  if (!m) throw new Error(`not an rgba() colour: ${rgba}`);
  const a = Number(m[4]);
  const back = backdrop.replace('#', '');
  return (
    '#' +
    [1, 2, 3]
      .map((i) => {
        const b = parseInt(back.slice((i - 1) * 2, i * 2), 16);
        const v = Math.round(Number(m[i]) * a + b * (1 - a));
        return v.toString(16).padStart(2, '0');
      })
      .join('')
      .toUpperCase()
  );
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

/** The inks each plain (content) tone carries. Opaque in every material. */
const plainInks: Record<Exclude<MaterialTone, GlassMaterialTone>, string[]> = {
  // danger: a field's error inside a form card (FormCard), the one error ink.
  card: ['text.primary', 'text.secondary', 'accentText', 'danger'],
  control: ['text.primary', 'text.secondary'],
  chip: ['text.primary', 'text.secondary'],
  chipAccent: ['accentText'],
  chipSuccess: ['successInk'],
  button: ['text.primary', 'accentText'],
};

/**
 * The inks each themed glass tone carries: on its solid twin, and on its
 * glass (over the veil alone), with the level the glass inks must reach.
 * The media tones follow below.
 */
const glassInks: Record<
  Exclude<GlassMaterialTone, MediaGlassTone>,
  { solid: string[]; onGlass: string[]; level: Pair['level'] }
> = {
  // Icons only (back, settings, bell, the dock's save and share).
  roundButton: { solid: ['text.primary'], onGlass: ['text.primary'], level: 'ui' },
  // Forms, secondary text, amber links and a field's error straight on the
  // sheet. Its veil is the least these keep at AA (DESIGN.md, Sheets).
  sheet: {
    solid: ['text.primary', 'text.secondary', 'accentText', 'danger'],
    onGlass: ['text.primary', 'text.secondary', 'accentText', 'danger'],
    level: 'normal',
  },
  // A label over a photo.
  overlay: { solid: ['text.primary'], onGlass: ['text.primary'], level: 'normal' },
  // The tapped parts on the page.
  goldButton: { solid: ['accentContrast'], onGlass: ['accentContrast'], level: 'normal' },
  pageButton: { solid: ['text.primary'], onGlass: ['text.primary'], level: 'normal' },
  pageChip: { solid: ['text.primary'], onGlass: ['text.primary'], level: 'normal' },
  pageChipOn: { solid: ['accentText'], onGlass: ['accentText'], level: 'normal' },
  searchField: { solid: ['text.primary', 'text.secondary'], onGlass: ['text.primary', 'text.secondary'], level: 'normal' },
  toast: { solid: ['text.primary'], onGlass: ['text.primary'], level: 'normal' },
  // The chat composer floats over the conversation: the typed text, the
  // placeholder and the quoted reply, with its amber reply mark.
  composer: {
    solid: ['text.primary', 'text.secondary', 'accentText'],
    onGlass: ['text.primary', 'text.secondary', 'accentText'],
    level: 'normal',
  },
};
const inks: Record<string, Duo> = {
  ...textOnGrounds,
  successInk: color.successInk,
  danger: color.danger,
  accentContrast: color.accentContrast,
};
function inkOf(name: string): Duo {
  const ink = inks[name];
  if (!ink) throw new Error(`unknown ink: ${name}`);
  return ink;
}
const BACKDROPS = ['#000000', '#FFFFFF'] as const;
/** The glass tones drawn only straight on the page (see the glass pairs below). */
const ON_PAGE_ONLY: ReadonlySet<string> = new Set(['pageChip', 'pageChipOn', 'searchField']);

/** Each stop of a glass tone's veil over the given backdrops, as if the glass were fully clear. */
function veilFills(
  material: { veil: readonly [Duo, Duo] },
  sc: Scheme,
  backdrops: readonly { name: string; hex: Hex }[],
): [string, Hex][] {
  return material.veil.flatMap((stop, i) =>
    backdrops.map((b): [string, Hex] => [`veil[${i}] over ${b.name}`, over(stop[sc], b.hex)]),
  );
}

/** A glass tone's fills over the worst backdrops: its solid twin and each veil stop. */
function toneFills(
  material: { solid: Duo; veil: readonly [Duo, Duo] },
  sc: Scheme,
  backdrops: readonly { name: string; hex: Hex }[],
): [string, Hex][] {
  return [['solid', material.solid[sc]], ...veilFills(material, sc, backdrops)];
}

// The media tones sit on a photo, so they are held over a pure black and a
// pure white photo with the glass fully clear, like the themed tones. The
// panel carries the white title and the warm body ink; a media button sits
// on the panel, so it is held over every fill of the panel; the pill stands
// on the photo itself.
const PHOTO_BACKDROPS = BACKDROPS.map((hex) => ({ name: hex, hex }));
function mediaPairs(sc: Scheme): Pair[] {
  const panel = toneFills(color.material.mediaPanel, sc, PHOTO_BACKDROPS);
  const white = (fills: [string, Hex][], tone: string) =>
    fills.map(([ground, bg]) => ({
      label: `onMedia.primary on glass.${tone}.${ground} (${sc})`,
      fg: color.onMedia.primary,
      bg,
      level: 'normal' as const,
    }));
  return [
    ...white(panel, 'mediaPanel'),
    ...panel.map(([ground, bg]) => ({
      label: `onMedia.body on glass.mediaPanel.${ground} (${sc})`,
      fg: over(color.onMedia.body, bg),
      bg,
      level: 'normal' as const,
    })),
    ...white(
      toneFills(
        color.material.mediaButton,
        sc,
        panel.map(([name, hex]) => ({ name: `mediaPanel.${name}`, hex })),
      ),
      'mediaButton',
    ),
    ...white(toneFills(color.material.mediaPill, sc, PHOTO_BACKDROPS), 'mediaPill'),
  ];
}

// The sheet's one warm tint (`sheetTint`): its close button, chips at rest
// and secondary buttons, laid flat on the sheet. Their ink label (and the
// close button's icon) is held on the tint over every fill of the sheet: its
// solid twin, and each veil stop over pure black and white with the glass
// fully clear. A modal page draws the same close button straight on the page,
// so its icon is held on the tint over the page grounds too.
function sheetTintPairs(sc: Scheme): Pair[] {
  const tint = color.sheetTint[sc];
  const sheetFills = toneFills(color.material.sheet, sc, PHOTO_BACKDROPS);
  return [
    ...sheetFills.map(([ground, bg]) => ({
      label: `text.primary on sheetTint over material.sheet.${ground} (${sc})`,
      fg: color.text.primary[sc],
      bg: over(tint, bg),
      level: 'normal' as const,
    })),
    ...(['bg', 'surface'] as const).map((g) => ({
      label: `text.primary (close icon) on sheetTint over ${g} (${sc})`,
      fg: color.text.primary[sc],
      bg: over(tint, grounds[g][sc]),
      level: 'ui' as const,
    })),
  ];
}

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
  // Plain tones: opaque everywhere, AA like any ground.
  ...Object.entries(plainInks).flatMap(([tone, names]) =>
    names.map((ink) => ({
      label: `${ink} on material.${tone} (${sc})`,
      fg: inkOf(ink)[sc],
      bg: color.material[tone as keyof typeof plainInks].solid[sc],
      level: 'normal' as const,
    })),
  ),
  // Glass tones: the solid twin at AA; on glass, each veil stop alone over
  // pure black and pure white (glass fully clear) at the tone's level.
  // Chips and the search field are glass only on the page itself, never over
  // a photo, a bar or a scrolling row (src/lib/material.ts, DESIGN.md
  // Materials), so their veil is held over the page grounds the glass shows
  // through, still fully clear. Page buttons can sit in a bottom bar over the
  // content, so they keep the black-and-white floor.
  ...Object.entries(glassInks).flatMap(([tone, spec]) => {
    const material = color.material[tone as keyof typeof glassInks];
    const backdrops = ON_PAGE_ONLY.has(tone)
      ? (['bg', 'surface'] as const).map((g) => ({ name: g, hex: grounds[g][sc] as Hex }))
      : PHOTO_BACKDROPS;
    return [
      ...spec.solid.map((ink) => ({
        label: `${ink} on material.${tone}.solid (${sc})`,
        fg: inkOf(ink)[sc],
        bg: material.solid[sc],
        level: 'normal' as const,
      })),
      ...veilFills(material, sc, backdrops).flatMap(([ground, bg]) =>
        spec.onGlass.map((ink) => ({
          label: `${ink} on material.${tone}.${ground} (${sc})`,
          fg: inkOf(ink)[sc],
          bg,
          level: spec.level,
        })),
      ),
    ];
  }),
  // The amber primary: its label on both ends of the gradient.
  { label: `accentContrast on accentGradient.start (${sc})`, fg: color.accentContrast[sc], bg: color.accentGradient.start[sc], level: 'normal' as const },
  { label: `accentContrast on accentGradient.end (${sc})`, fg: color.accentContrast[sc], bg: color.accentGradient.end[sc], level: 'normal' as const },
  // A row's icon box; the selected segment's thumb.
  { label: `accentText on iconBox (${sc})`, fg: color.accentText[sc], bg: color.iconBox[sc], level: 'ui' as const },
  { label: `text.primary on segmentThumb (${sc})`, fg: color.text.primary[sc], bg: color.segmentThumb[sc], level: 'normal' as const },
  // Pressed neutral chrome (glass and solid) swaps to the pressed fill.
  { label: `text.primary on pressedFill (${sc})`, fg: color.text.primary[sc], bg: color.pressedFill[sc], level: 'normal' as const },
  { label: `accentText on pressedFill (${sc})`, fg: color.accentText[sc], bg: color.pressedFill[sc], level: 'normal' as const },
  { label: `successInk on pressedFill (${sc})`, fg: color.successInk[sc], bg: color.pressedFill[sc], level: 'normal' as const },
  // The gold unread pill and the viewer's amber chat bubble (the same in both themes).
  { label: `unreadInk on unread (${sc})`, fg: color.unreadInk, bg: color.unread, level: 'normal' as const },
  { label: `bubbleMineInk on bubbleMine (${sc})`, fg: color.bubbleMineInk, bg: color.bubbleMine, level: 'normal' as const },
  { label: `slatePaper on slateInk (${sc})`, fg: color.slatePaper, bg: color.slateInk, level: 'normal' as const },
  // The success moment: its header, title and body straight on the texture,
  // at its lightest and darkest point; the check on each stop of the circle
  // over both, and on the circle's solid twin.
  ...(['lightest', 'darkest'] as const).flatMap((point) => {
    const ground = color.successMoment.texture[point][sc];
    return [
      { label: `text.primary on successMoment.texture.${point} (${sc})`, fg: color.text.primary[sc], bg: ground, level: 'normal' as const },
      { label: `successMoment.body on successMoment.texture.${point} (${sc})`, fg: color.successMoment.body[sc], bg: ground, level: 'normal' as const },
      ...Object.entries(color.successMoment.circle).map(([stop, fill]) => ({
        label: `successMoment.check on successMoment.circle.${stop} over texture.${point} (${sc})`,
        fg: color.successMoment.check[sc],
        bg: over(fill, ground),
        level: 'ui' as const,
      })),
    ];
  }),
  { label: `successMoment.check on successMoment.circleSolid (${sc})`, fg: color.successMoment.check[sc], bg: color.successMoment.circleSolid[sc], level: 'ui' as const },
  ...mediaPairs(sc),
  ...sheetTintPairs(sc),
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
