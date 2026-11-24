import AsyncStorage from '@react-native-async-storage/async-storage';

import { isolateLines } from './isolate-lines';

// =============================================================================
// Sides & brief reader (pilot T-08): text size and paragraph direction.
// -----------------------------------------------------------------------------
// Text size is one of four steps of the type ramp (as in Books), stored on the
// device so it survives a relaunch. It is a reading preference for this phone,
// so it does not sync to the backend.
//
// Direction is decided per paragraph from its first strong character: an
// English paragraph on an Arabic screen reads left to right and sits flush
// left, an Arabic one the other way round. The UI direction is only the
// fallback for a paragraph with no letters at all.
// =============================================================================

/** Reading sizes, smallest first. Names are Text variants. */
export const READER_TEXT_SIZES = ['callout', 'body', 'title3', 'title2'] as const;
export type ReaderTextSize = (typeof READER_TEXT_SIZES)[number];

/** Index into READER_TEXT_SIZES: `body`, the reading size of the app. */
export const READER_DEFAULT_SIZE_INDEX = 1;
export const READER_TEXT_SIZE_STORAGE_KEY = 'ecc.readerTextSize.v1';

export function clampReaderSizeIndex(index: number): number {
  if (!Number.isFinite(index)) return READER_DEFAULT_SIZE_INDEX;
  return Math.max(0, Math.min(READER_TEXT_SIZES.length - 1, Math.round(index)));
}

/** A stored value back to an index. Missing or corrupt → the default. */
export function parseReaderSizeIndex(raw: string | null): number {
  if (raw === null || !/^\d+$/.test(raw)) return READER_DEFAULT_SIZE_INDEX;
  return clampReaderSizeIndex(Number(raw));
}

export async function getReaderSizeIndex(): Promise<number> {
  try {
    return parseReaderSizeIndex(await AsyncStorage.getItem(READER_TEXT_SIZE_STORAGE_KEY));
  } catch {
    return READER_DEFAULT_SIZE_INDEX;
  }
}

/** Best effort: a storage failure keeps the size for this session only. */
export async function setReaderSizeIndex(index: number): Promise<void> {
  try {
    await AsyncStorage.setItem(READER_TEXT_SIZE_STORAGE_KEY, String(clampReaderSizeIndex(index)));
  } catch {
    // The in-memory size already changed; persistence is a convenience.
  }
}

export type TextDirection = 'ltr' | 'rtl';

const STRONG_RTL = /[֐-ࣿיִ-﷿ﹰ-﻿]/;
const LETTER = /\p{L}/u;

/** Direction of the first strong character, or null when there is none. */
export function firstStrongDirection(text: string): TextDirection | null {
  for (const char of text) {
    if (STRONG_RTL.test(char)) return 'rtl';
    if (LETTER.test(char)) return 'ltr';
  }
  return null;
}

export interface ReaderParagraph {
  /** Display text, each line isolated so punctuation stays at its own end. */
  readonly text: string;
  readonly direction: TextDirection;
}

/** Split on blank lines; each paragraph carries its own direction. */
export function readerParagraphs(text: string, fallback: TextDirection): ReaderParagraph[] {
  return text
    .split(/\n[ \t]*\n/)
    .map((block) => block.replace(/^\n+|\n+$/g, ''))
    .filter((block) => block.trim().length > 0)
    .map((block) => ({
      text: isolateLines(block),
      direction: firstStrongDirection(block) ?? fallback,
    }));
}

/**
 * The `textAlign` that puts a paragraph flush with its own start edge.
 *
 * Native text resolves left and right against the text's own layout
 * direction (Fabric: RCTResolveTextAlignment on iOS, TextLayoutManager on
 * Android), so in an RTL layout the value passed there is mirrored;
 * react-native-web does not swap, so it gets the physical side.
 */
export function readerTextAlign(
  direction: TextDirection,
  platform: { readonly web: boolean; readonly layoutRtl: boolean },
): 'left' | 'right' {
  const physical = direction === 'rtl' ? 'right' : 'left';
  if (platform.web || !platform.layoutRtl) return physical;
  return physical === 'left' ? 'right' : 'left';
}

/** Non-empty lines, for "12 lines" on the row that opens the sides. */
export function countTextLines(text: string): number {
  return text.split('\n').filter((line) => line.trim().length > 0).length;
}
