// =============================================================================
// How a Segment shares its track between its options (DESIGN.md, Shared
// parts). Kept free of React Native imports so the rule is unit-tested under
// plain Node.
//
//   - Even widths while every label fits its even share of the track.
//   - When one label would not ("Commercial" on a 320 pt phone, a long
//     Arabic word), each option takes its label's width and the room left
//     is shared out, so the long label borrows from the short ones.
//   - When even that is too tight, the side inset inside each option drops
//     to the tight one before any label is cut.
// =============================================================================

export const SegmentWidthModes = {
  Equal: 'equal',
  Content: 'content',
} as const;
export type SegmentWidthMode = (typeof SegmentWidthModes)[keyof typeof SegmentWidthModes];

export interface SegmentLayoutInput {
  /** The track's laid-out width; 0 before the first layout. */
  trackWidth: number;
  /** Each label's natural width, in option order; 0 where not measured yet. */
  labelWidths: readonly number[];
  /** The track's inner padding, on each side. */
  padding: number;
  /** The gap between options. */
  gap: number;
  /** The option's side inset around its label, on each side. */
  inset: number;
  /** The smaller inset used when the labels would not fit with `inset`. */
  tightInset: number;
  /** The least width of one option (its touch target). */
  minOption: number;
}

export interface SegmentLayout {
  widths: SegmentWidthMode;
  inset: number;
}

/** Room for rounding between a measured label and the box that draws it. */
const SLACK = 1;

export function segmentLayout({
  trackWidth,
  labelWidths,
  padding,
  gap,
  inset,
  tightInset,
  minOption,
}: SegmentLayoutInput): SegmentLayout {
  const count = labelWidths.length;
  const measured = count > 0 && trackWidth > 0 && labelWidths.every((w) => w > 0);
  if (!measured) return { widths: SegmentWidthModes.Equal, inset };

  const inner = trackWidth - padding * 2 - gap * (count - 1);
  const share = inner / count;
  const widest = Math.max(...labelWidths);
  if (widest + inset * 2 + SLACK <= share) return { widths: SegmentWidthModes.Equal, inset };

  const need = (side: number) =>
    labelWidths.reduce((sum, w) => sum + Math.max(minOption, w + side * 2 + SLACK), 0);
  return { widths: SegmentWidthModes.Content, inset: need(inset) <= inner ? inset : tightInset };
}

// -----------------------------------------------------------------------------
// The system segmented control (iOS, @expo/ui's segmented Picker) always
// splits its width evenly and cuts a label that does not fit its share; it
// cannot size its segments to their labels. So it is drawn only while every
// label fits an even share with room to spare, and the Segment falls back to
// its own drawn track otherwise (the rule above keeps every label whole).
// The labels are measured in the system face at a size a little above the
// control's own, so the check errs towards the fallback.
// -----------------------------------------------------------------------------

/** The system control's metrics, rounded up: its track padding and a segment's side inset. */
export const SYSTEM_SEGMENT = { padding: 2, inset: 12 } as const;

/**
 * Whether the system segmented control shows every label whole: `null` until
 * the track and every label have been measured.
 */
export function systemSegmentFits(trackWidth: number, labelWidths: readonly number[]): boolean | null {
  const measured = labelWidths.length > 0 && trackWidth > 0 && labelWidths.every((w) => w > 0);
  if (!measured) return null;
  const share = (trackWidth - SYSTEM_SEGMENT.padding * 2) / labelWidths.length;
  return Math.max(...labelWidths) + SYSTEM_SEGMENT.inset * 2 + SLACK <= share;
}

/**
 * Whether the Segment is the system segmented control: on iOS, in English
 * only. The system control draws its labels in the system face, and Arabic
 * keeps the app's own Arabic face (IBM Plex Sans Arabic), so in Arabic the
 * Segment draws its own track.
 */
export function usesSystemSegment(platform: string, language: string | undefined): boolean {
  return platform === 'ios' && language === 'en';
}
