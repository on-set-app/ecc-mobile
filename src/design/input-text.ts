import { ARABIC_LINE_BOX_EM, typography, type FontLocale } from './tokens';

// =============================================================================
// How text sits in a text field (DESIGN.md, Keyboard and fields).
// -----------------------------------------------------------------------------
// Single line: NO lineHeight. On iOS a lineHeight on a single-line TextInput
// (a UITextField) moves the text off the vertical centre, lower in the box.
// Instead the input fills its box's height and the platform centres the
// font's own line in it (UITextField centres; Android gravity is
// center_vertical, with the font padding off). Because the box is taller
// than the line, Plex Sans Arabic's tall marks are never clipped, and at the
// largest Dynamic Type the box grows with the line.
//
// Multiline: the ramp's line height for the language (Arabic's taller line
// keeps marks inside it) and text from the top ('top' on Android; iOS
// always draws a text view from the top).
// =============================================================================

/** The largest text scale a field follows (Dynamic Type, font size). */
export const INPUT_MAX_FONT_SCALE = 1.6;

/** A single-line field's box, border included. */
export const FIELD_MIN_HEIGHT = 50;

/**
 * A form-card row's value box: one line of the callout style plus a little
 * room. A box height only: the row's input still sets no line height.
 */
export const ROW_VALUE_MIN_HEIGHT = typography.scale.callout.lineHeight + 4;

/** The thickest field border (focus and error). */
export const FIELD_MAX_BORDER = 2;

export interface InputTextLayout {
  /** Only multiline fields carry a line height. */
  readonly lineHeight?: number;
  readonly textAlignVertical: 'center' | 'top';
  /** A single-line input fills its box, so the platform centres its line. */
  readonly alignSelf?: 'stretch';
}

/** The text layout of a field's TextInput (callout size, the field face). */
export function inputTextLayout(multiline: boolean, locale: FontLocale): InputTextLayout {
  if (multiline) {
    const callout = typography.scale.callout;
    return {
      lineHeight: locale === 'en' ? callout.lineHeight : callout.arLineHeight,
      textAlignVertical: 'top',
    };
  }
  return { textAlignVertical: 'center', alignSelf: 'stretch' };
}

/**
 * The tallest line a single-line field must hold: the callout size at the
 * largest text scale, in Plex Sans Arabic's line box (the taller of the two
 * faces).
 */
export function tallestSingleLine(): number {
  return typography.scale.callout.size * INPUT_MAX_FONT_SCALE * ARABIC_LINE_BOX_EM;
}
