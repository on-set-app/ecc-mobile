import type { Scheme } from './theme';
import { MIN_TOUCH_TARGET, color, space } from './tokens';

// =============================================================================
// Sheet actions (round 4, E4 — PLAN decision 10).
// -----------------------------------------------------------------------------
// A sheet's primary action is a filled pill in the brand colour: iOS 26 tints
// only the primary action, and amber *text* on a light sheet fails contrast,
// so it is a fill. It is the primary Button itself (AccentSurface: gold glass,
// the gold gradient where glass is off, accentContrast label), not a new
// style; the `accent` fill names it.
//
//   confirm            the gold primary, ink label (pressed: accentPressed)
//   destructive        danger pill, dangerContrast label
//   disabled           muted pill (chip + tertiary label) — never hidden
//   busy               the same pill with a spinner in the label colour; the
//                      label keeps its space so the pill does not resize
//   other              plain text, never a pill
//
// A sheet's Cancel (or Back) is not text: it is the round close (or back)
// button at the leading edge, SheetCloseButton. A sheet's verb is the round
// gold check (SheetConfirmButton) or, for what sends or ends something, a
// full-width Button at its foot (DESIGN.md, Sheets).
//
// The chat SendButton reads the pill rows of this table (its one difference:
// dimmed gold, not the muted chip, when there is nothing to send), and
// HeaderTextButton its plain-text rows.
// =============================================================================

/** Visual height of the pill, the send disc and the round close button. HIG's 44 pt minimum. */
export const SHEET_PILL_HEIGHT = 44;

export type SheetActionTone = 'primary' | 'danger';

export interface SheetActionInput {
  /** The sheet's confirming verb: drawn as a filled pill. */
  prominent: boolean;
  tone?: SheetActionTone;
  disabled?: boolean;
  busy?: boolean;
}

export type SheetFillToken = 'accent' | 'accentPressed' | 'danger' | 'chip';
export type SheetInkToken = 'accentContrast' | 'dangerContrast' | 'danger' | 'textPrimary' | 'textTertiary';

export interface SheetActionLook {
  shape: 'pill' | 'text';
  /** Fill at rest; null for plain text. */
  fill: SheetFillToken | null;
  /** Fill while pressed; null for plain text. */
  pressedFill: SheetFillToken | null;
  /** Label (and spinner) colour. */
  ink: SheetInkToken;
  weight: '400' | '600';
  /** A spinner replaces the label's ink; the label keeps its width. */
  spinner: boolean;
  /** Whether a press does anything. */
  pressable: boolean;
  /** Scale while pressed (the primary Button's press feedback); 1 = none. */
  pressedScale: number;
}

/** Press feedback of a pill: the primary Button's 0.97 scale. */
export const SHEET_PILL_PRESSED_SCALE = 0.97;

export function sheetActionLook({
  prominent,
  tone = 'primary',
  disabled = false,
  busy = false,
}: SheetActionInput): SheetActionLook {
  const pressable = !disabled && !busy;
  // Busy wins over disabled: a verb in flight keeps its colour (callers
  // often disable while sending), only a real disabled state mutes it.
  const muted = disabled && !busy;
  if (!prominent) {
    const ink: SheetInkToken = muted ? 'textTertiary' : tone === 'danger' ? 'danger' : 'textPrimary';
    return { shape: 'text', fill: null, pressedFill: null, ink, weight: '400', spinner: busy, pressable, pressedScale: 1 };
  }
  const pill = { shape: 'pill', weight: '600', spinner: busy, pressable, pressedScale: SHEET_PILL_PRESSED_SCALE } as const;
  if (muted) return { ...pill, fill: 'chip', pressedFill: 'chip', ink: 'textTertiary' };
  // No darker danger token exists, so a destructive pill's press is the
  // scale alone; the fill (and so its AA contrast) does not change.
  if (tone === 'danger') return { ...pill, fill: 'danger', pressedFill: 'danger', ink: 'dangerContrast' };
  return { ...pill, fill: 'accent', pressedFill: 'accentPressed', ink: 'accentContrast' };
}

const FILLS: Record<SheetFillToken, { light: string; dark: string }> = {
  accent: color.accent,
  accentPressed: color.accentPressed,
  danger: color.danger,
  chip: color.chip,
};

const INKS: Record<SheetInkToken, { light: string; dark: string }> = {
  accentContrast: color.accentContrast,
  dangerContrast: color.dangerContrast,
  danger: color.danger,
  textPrimary: color.text.primary,
  textTertiary: color.text.tertiary,
};

export function sheetFillColor(token: SheetFillToken, scheme: Scheme): string {
  return FILLS[token][scheme];
}

export function sheetInkColor(token: SheetInkToken, scheme: Scheme): string {
  return INKS[token][scheme];
}

/**
 * FormSheet's verb: in flight while the verb says so, or — when the verb
 * does not say — while the sheet itself is busy (its one request is the
 * verb's). A locked sheet also disables the verb; sheetActionLook keeps a
 * busy verb's colour anyway, so only a real disabled state mutes it.
 */
export function formSheetVerbState(
  verb: { disabled?: boolean; busy?: boolean },
  sheetLocked: boolean,
): { disabled: boolean; busy: boolean } {
  const busy = verb.busy ?? sheetLocked;
  return { busy, disabled: Boolean(verb.disabled) || sheetLocked };
}

/** The send disc with nothing to send: the gold disc, dimmed (the design). */
export const SEND_DIMMED_OPACITY = 0.45;

export interface SendButtonLook extends SheetActionLook {
  /** Nothing to send: the gold disc drawn at SEND_DIMMED_OPACITY. */
  dimmed: boolean;
}

/**
 * The chat send button: the same filled primary as a sheet verb. With
 * nothing to send it stays the gold disc, dimmed and inert, never hidden
 * (the design's disabled disc); while sending it keeps the fill and shows a
 * spinner.
 */
export function sendButtonLook({ canSend, sending }: { canSend: boolean; sending: boolean }): SendButtonLook {
  const look = sheetActionLook({ prominent: true, busy: sending });
  if (!canSend && !sending) {
    return { ...look, fill: 'accent', pressedFill: 'accent', ink: 'accentContrast', pressable: false, dimmed: true };
  }
  return { ...look, pressable: look.pressable && canSend, dimmed: false };
}

/** Horizontal padding and gap of a sheet bar (SheetBar). */
export const SHEET_BAR_PADDING = space[4];
export const SHEET_BAR_GAP = space[2];
/** Share of the bar's inner width the title always keeps. */
export const SHEET_BAR_TITLE_MIN_SHARE = 0.34;

export interface SheetBarLayout {
  /** Width both sides take at least, so the title stays centred. */
  side: number;
  /** Width a side may grow to; its content truncates beyond. Undefined until the bar is measured. */
  cap: number | undefined;
}

/**
 * Sheet bar widths: both sides take the wider side's content (never below a
 * touch target), so the title between them is centred; but the title keeps
 * at least SHEET_BAR_TITLE_MIN_SHARE of the bar, so on a narrow phone the
 * sides are capped and truncate first. `barWidth` is the whole row; 0 means
 * not measured yet.
 */
export function sheetBarLayout(barWidth: number, leading: number, trailing: number): SheetBarLayout {
  const wanted = Math.max(leading, trailing, MIN_TOUCH_TARGET);
  if (barWidth <= 0) return { side: wanted, cap: undefined };
  const inner = barWidth - 2 * SHEET_BAR_PADDING - 2 * SHEET_BAR_GAP;
  const cap = Math.max(MIN_TOUCH_TARGET, Math.floor((inner * (1 - SHEET_BAR_TITLE_MIN_SHARE)) / 2));
  return { side: Math.min(wanted, cap), cap };
}
