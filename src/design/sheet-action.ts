import type { Scheme } from './theme';
import { MIN_TOUCH_TARGET, color } from './tokens';

// =============================================================================
// Sheet actions (round 4, E4 — PLAN decision 10).
// -----------------------------------------------------------------------------
// A sheet's primary action is a filled pill in the brand colour: iOS 26 tints
// only the primary action, and amber *text* on a light sheet fails contrast,
// so it is a fill. The fill and label are the primary Button's (accent +
// accentContrast), not a new style.
//
//   confirm            accent pill, ink label (pressed: accentPressed)
//   destructive        danger pill, dangerContrast label
//   disabled           muted pill (chip + tertiary label) — never hidden
//   busy               the same pill with a spinner in the label colour; the
//                      label keeps its space so the pill does not resize
//   cancel / other     plain text, never a pill
//
// HeaderTextButton (`prominent`), FormSheet, SheetHeader and the chat
// SendButton all read this one table, so every sheet changes together.
// =============================================================================

/** Visual height of the pill and the send disc. HIG's 44 pt minimum. */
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
}

export function sheetActionLook({
  prominent,
  tone = 'primary',
  disabled = false,
  busy = false,
}: SheetActionInput): SheetActionLook {
  const pressable = !disabled && !busy;
  if (!prominent) {
    const ink: SheetInkToken = disabled ? 'textTertiary' : tone === 'danger' ? 'danger' : 'textPrimary';
    return { shape: 'text', fill: null, pressedFill: null, ink, weight: '400', spinner: busy, pressable };
  }
  if (disabled) {
    return { shape: 'pill', fill: 'chip', pressedFill: 'chip', ink: 'textTertiary', weight: '600', spinner: busy, pressable };
  }
  if (tone === 'danger') {
    return { shape: 'pill', fill: 'danger', pressedFill: 'danger', ink: 'dangerContrast', weight: '600', spinner: busy, pressable };
  }
  return { shape: 'pill', fill: 'accent', pressedFill: 'accentPressed', ink: 'accentContrast', weight: '600', spinner: busy, pressable };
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
 * verb's). A busy verb keeps its colour; only a real `disabled` mutes it.
 */
export function formSheetVerbState(
  verb: { disabled?: boolean; busy?: boolean },
  sheetLocked: boolean,
): { disabled: boolean; busy: boolean } {
  const busy = verb.busy ?? sheetLocked;
  return { busy, disabled: Boolean(verb.disabled) || (sheetLocked && !busy) };
}

/**
 * The chat send button: the same filled primary as a sheet verb. Muted when
 * there is nothing to send, never hidden; while sending it keeps the fill and
 * shows a spinner.
 */
export function sendButtonLook({ canSend, sending }: { canSend: boolean; sending: boolean }): SheetActionLook {
  return sheetActionLook({ prominent: true, disabled: !canSend && !sending, busy: sending });
}

/** A sheet bar side never takes more than this share of the row. */
export const SHEET_BAR_SIDE_MAX = '40%';

/**
 * Width both sides of a sheet bar take: the wider side's content, so the
 * title between them stays centred. Never below one touch target.
 */
export function sheetBarSideWidth(leading: number, trailing: number): number {
  return Math.max(leading, trailing, MIN_TOUCH_TARGET);
}
