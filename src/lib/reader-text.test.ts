import {
  READER_DEFAULT_SIZE_INDEX,
  READER_TEXT_SIZES,
  READER_TEXT_SIZE_STORAGE_KEY,
  clampReaderSizeIndex,
  countTextLines,
  firstStrongDirection,
  getReaderSizeIndex,
  parseReaderSizeIndex,
  readerParagraphs,
  readerTextAlign,
  setReaderSizeIndex,
} from './reader-text';

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (k: string) => store.get(k) ?? null),
      setItem: jest.fn(async (k: string, v: string) => {
        store.set(k, v);
      }),
    },
  };
});

const FSI = '⁨';
const PDI = '⁩';
const strip = (s: string) => s.replace(new RegExp(`[${FSI}${PDI}]`, 'g'), '');

describe('reader text size', () => {
  it('defaults to the body size', () => {
    expect(READER_TEXT_SIZES[READER_DEFAULT_SIZE_INDEX]).toBe('body');
    expect(parseReaderSizeIndex(null)).toBe(READER_DEFAULT_SIZE_INDEX);
  });

  it('ignores corrupt stored values', () => {
    expect(parseReaderSizeIndex('big')).toBe(READER_DEFAULT_SIZE_INDEX);
    expect(parseReaderSizeIndex('-1')).toBe(READER_DEFAULT_SIZE_INDEX);
  });

  it('clamps to the available steps', () => {
    expect(clampReaderSizeIndex(-3)).toBe(0);
    expect(clampReaderSizeIndex(99)).toBe(READER_TEXT_SIZES.length - 1);
    expect(parseReaderSizeIndex('99')).toBe(READER_TEXT_SIZES.length - 1);
    expect(clampReaderSizeIndex(Number.NaN)).toBe(READER_DEFAULT_SIZE_INDEX);
  });

  it('persists across reads (survives a relaunch)', async () => {
    expect(await getReaderSizeIndex()).toBe(READER_DEFAULT_SIZE_INDEX);
    await setReaderSizeIndex(3);
    expect(await getReaderSizeIndex()).toBe(3);
    await setReaderSizeIndex(7);
    expect(await getReaderSizeIndex()).toBe(READER_TEXT_SIZES.length - 1);
    expect(READER_TEXT_SIZE_STORAGE_KEY).toMatch(/reader/i);
  });
});

describe('firstStrongDirection', () => {
  it('reads Arabic as rtl and Latin as ltr', () => {
    expect(firstStrongDirection('مشهد ١٢')).toBe('rtl');
    expect(firstStrongDirection('Scene 12')).toBe('ltr');
  });

  it('skips digits, punctuation and isolates to the first letter', () => {
    expect(firstStrongDirection(`${FSI}12. — «مرحبا» hello`)).toBe('rtl');
    expect(firstStrongDirection('(1) Wardrobe: نعم')).toBe('ltr');
  });

  it('returns null when there is no letter', () => {
    expect(firstStrongDirection('12 — 14 ...')).toBeNull();
  });
});

describe('readerParagraphs', () => {
  it('gives an English paragraph in an Arabic UI its own ltr direction', () => {
    const out = readerParagraphs('اقرا المشهد بهدوء.\n\nWardrobe: plain top, no logos.', 'rtl');
    expect(out.map((p) => p.direction)).toEqual(['rtl', 'ltr']);
    expect(strip(out[1].text)).toBe('Wardrobe: plain top, no logos.');
  });

  it('keeps lines inside a paragraph and isolates each one', () => {
    const [p] = readerParagraphs('SARA\nWhere were you?', 'ltr');
    expect(p.text).toBe(`${FSI}SARA${PDI}\n${FSI}Where were you?${PDI}`);
  });

  it('falls back to the UI direction for a paragraph without letters, and drops blank ones', () => {
    const out = readerParagraphs('\n\n12 — 14\n\n   \n\n', 'rtl');
    expect(out).toHaveLength(1);
    expect(out[0].direction).toBe('rtl');
  });
});

describe('readerTextAlign', () => {
  it('uses the physical side on web', () => {
    expect(readerTextAlign('ltr', { web: true, layoutRtl: true })).toBe('left');
    expect(readerTextAlign('rtl', { web: true, layoutRtl: false })).toBe('right');
  });

  it('mirrors the value under a native RTL layout, which swaps it back', () => {
    expect(readerTextAlign('ltr', { web: false, layoutRtl: true })).toBe('right');
    expect(readerTextAlign('rtl', { web: false, layoutRtl: true })).toBe('left');
    expect(readerTextAlign('ltr', { web: false, layoutRtl: false })).toBe('left');
  });
});

describe('countTextLines', () => {
  it('counts non-empty lines', () => {
    expect(countTextLines('A\n\nB\n  \nC')).toBe(3);
    expect(countTextLines('')).toBe(0);
  });
});
