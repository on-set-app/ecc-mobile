import { createInstance, type TFunction } from 'i18next';

import ar from '../i18n/locales/ar.json';
import en from '../i18n/locales/en.json';
import type { TalentSearchRow } from '../shared/dto/talent';
import {
  ageBucketText,
  cardCategory,
  placeLine,
  reelBadge,
  showsPhoto,
  talentCardA11yLabel,
  talentGridCardWidth,
  talentGridColumns,
  TALENT_GRID_COLUMNS,
  TALENT_GRID_SINGLE_COLUMN_FONT_SCALE,
  typeLine,
  typeParts,
} from './talent-card';

const LTR = '⁦';
const FSI = '⁨';
const PDI = '⁩';

/** Strip the bidi fences so assertions read as the text a person sees. */
function plain(value: string | null): string | null {
  return value === null ? null : value.replace(/[⁦⁨⁩]/g, '');
}

const ROW: TalentSearchRow = {
  id: 't1',
  displayName: 'Nour Hassan',
  primaryPhotoUrl: 'https://cdn.example.com/nour.webp',
  categories: ['ACTOR', 'MODEL'],
  ageBucket: '25-34',
  governorate: 'Cairo',
  city: null,
  heightCm: 170,
  lastActiveBucket: 'today',
  verified: true,
  ratingAvg: 4.8,
  ratingCount: 3,
};

let tEn: TFunction;
let tAr: TFunction;

beforeAll(async () => {
  const make = async (lng: 'en' | 'ar', resources: object) => {
    const instance = createInstance();
    await instance.init({
      lng,
      resources: { [lng]: { translation: resources } },
      interpolation: { escapeValue: false },
    });
    return instance.t.bind(instance) as TFunction;
  };
  tEn = await make('en', en);
  tAr = await make('ar', ar);
});

describe('talentGridColumns', () => {
  it('shows two columns at default and large text', () => {
    expect(talentGridColumns(1)).toBe(TALENT_GRID_COLUMNS);
    expect(talentGridColumns(1.35)).toBe(2);
    expect(talentGridColumns(TALENT_GRID_SINGLE_COLUMN_FONT_SCALE - 0.01)).toBe(2);
  });

  it.each([1.6, 2, 3.1])('drops to one column at accessibility text size (%s)', (scale) => {
    expect(talentGridColumns(scale)).toBe(1);
  });
});

describe('talentGridCardWidth', () => {
  it('splits the row after gutters and the gap', () => {
    // 393 − 2×16 − 12 = 349 → 174 each (floored, never wider than the row).
    expect(talentGridCardWidth({ windowWidth: 393, columns: 2, gutter: 16, gap: 12 })).toBe(174);
  });

  it('gives one column the full width inside the gutters', () => {
    expect(talentGridCardWidth({ windowWidth: 393, columns: 1, gutter: 16, gap: 12 })).toBe(361);
  });

  it('never goes negative', () => {
    expect(talentGridCardWidth({ windowWidth: 10, columns: 2, gutter: 16, gap: 12 })).toBe(0);
  });
});

describe('reelBadge', () => {
  it('shows no badge without a reel', () => {
    expect(reelBadge(null)).toBeNull();
  });

  it('shows the length as m:ss', () => {
    expect(reelBadge({ durationMs: 48_000 })).toEqual({ duration: '0:48' });
    expect(reelBadge({ durationMs: 80_400 })).toEqual({ duration: '1:20' });
  });

  it('keeps the badge without a length when none was stored', () => {
    expect(reelBadge({ durationMs: null })).toEqual({ duration: null });
    expect(reelBadge({ durationMs: 0 })).toEqual({ duration: null });
    expect(reelBadge({ durationMs: Number.NaN })).toEqual({ duration: null });
  });
});

describe('cardCategory', () => {
  it('names the first category by default', () => {
    expect(cardCategory(['ACTOR', 'MODEL'], undefined)).toBe('ACTOR');
  });

  it('prefers the filtered category when the talent has it', () => {
    expect(cardCategory(['ACTOR', 'MODEL'], 'MODEL')).toBe('MODEL');
  });

  it('falls back to the first when the filter is not among them', () => {
    expect(cardCategory(['ACTOR'], 'EXTRA')).toBe('ACTOR');
  });

  it('is null for a talent with no category', () => {
    expect(cardCategory([], undefined)).toBeNull();
  });
});

describe('ageBucketText', () => {
  it('fences a range left-to-right with an en dash', () => {
    expect(ageBucketText('25-34')).toBe(`${LTR}25–34${PDI}`);
    expect(ageBucketText(' 18 – 24 ')).toBe(`${LTR}18–24${PDI}`);
  });

  it('passes other shapes through, isolated', () => {
    expect(ageBucketText('45+')).toBe(`${FSI}45+${PDI}`);
  });

  it('is null when there is no bucket', () => {
    expect(ageBucketText(null)).toBeNull();
    expect(ageBucketText('  ')).toBeNull();
  });
});

describe('typeLine', () => {
  it('reads "Actor · 25–34"', () => {
    expect(plain(typeLine({ row: ROW, reel: null }, tEn))).toBe('Actor · 25–34');
    expect(plain(typeLine({ row: ROW, reel: null }, tAr))).toBe('ممثل · 25–34');
  });

  it('follows the category filter', () => {
    expect(plain(typeLine({ row: ROW, reel: null, filterCategory: 'MODEL' }, tEn))).toBe(
      'Model · 25–34',
    );
  });

  it('drops a missing part, and is null with neither', () => {
    expect(plain(typeLine({ row: { ...ROW, ageBucket: null }, reel: null }, tEn))).toBe('Actor');
    expect(typeLine({ row: { ...ROW, categories: [], ageBucket: null }, reel: null }, tEn)).toBeNull();
  });
});

describe('typeParts', () => {
  it('keeps the category and the age apart so the age can stay whole', () => {
    const row = { ...ROW, categories: ['CONTENT_CREATOR' as const] };
    const en = typeParts({ row, reel: null }, tEn);
    expect(en.category).toBe('Content Creator / UGC');
    expect(plain(en.age)).toBe('25–34');
    const ar = typeParts({ row, reel: null }, tAr);
    expect(ar.category).toBe('صانع محتوى / UGC');
    expect(plain(ar.age)).toBe('25–34');
  });

  it('is null on each side that is missing', () => {
    expect(typeParts({ row: { ...ROW, categories: [], ageBucket: null }, reel: null }, tEn)).toEqual(
      { category: null, age: null },
    );
  });
});

describe('showsPhoto', () => {
  const URL_A = 'https://cdn.example.com/a.webp';
  const URL_B = 'https://cdn.example.com/b.webp';

  it('draws a photo that has not failed', () => {
    expect(showsPhoto('t1', URL_A, null)).toBe(true);
  });

  it('falls back to the avatar once that photo fails', () => {
    expect(showsPhoto('t1', URL_A, { rowId: 't1', url: URL_A })).toBe(false);
  });

  it('tries again when the recycled cell shows another talent', () => {
    expect(showsPhoto('t2', URL_B, { rowId: 't1', url: URL_A })).toBe(true);
    expect(showsPhoto('t2', URL_A, { rowId: 't1', url: URL_A })).toBe(true);
  });

  it('tries again when the same talent has a new photo', () => {
    expect(showsPhoto('t1', URL_B, { rowId: 't1', url: URL_A })).toBe(true);
  });

  it('has nothing to draw without a URL', () => {
    expect(showsPhoto('t1', null, null)).toBe(false);
  });
});

describe('placeLine', () => {
  it('reads "Cairo · Active today" in the UI language', () => {
    expect(plain(placeLine({ row: ROW, reel: null }, tEn, 'en'))).toBe('Cairo · Active today');
    expect(plain(placeLine({ row: ROW, reel: null }, tAr, 'ar'))).toBe(
      'القاهرة · آخر نشاط النهارده',
    );
  });

  it('keeps the activity when the governorate is blank', () => {
    const row = { ...ROW, governorate: ' ', lastActiveBucket: 'this_week' as const };
    expect(placeLine({ row, reel: null }, tEn, 'en')).toBe('Active this week');
  });
});

describe('talentCardA11yLabel', () => {
  it('speaks name, verified, type and place', () => {
    expect(plain(talentCardA11yLabel({ row: ROW, reel: null }, tEn, 'en'))).toBe(
      'Nour Hassan, Verified, Actor · 25–34, Cairo · Active today',
    );
  });

  it('adds the reel and its length when there is one', () => {
    const label = talentCardA11yLabel({ row: ROW, reel: { durationMs: 48_000 } }, tEn, 'en');
    expect(plain(label)).toMatch(/, Reel, 0:48$/);
    const noLength = talentCardA11yLabel({ row: ROW, reel: { durationMs: null } }, tEn, 'en');
    expect(plain(noLength)).toMatch(/, Reel$/);
  });

  it('leaves out verified for an unverified talent', () => {
    const label = talentCardA11yLabel({ row: { ...ROW, verified: false }, reel: null }, tEn, 'en');
    expect(label).not.toContain('Verified');
  });

  it('uses the Arabic comma and Latin digits in Arabic', () => {
    const label = talentCardA11yLabel({ row: ROW, reel: { durationMs: 48_000 } }, tAr, 'ar');
    expect(plain(label)).toBe(
      'Nour Hassan، موثّق، ممثل · 25–34، القاهرة · آخر نشاط النهارده، شوريل، 0:48',
    );
    expect(label).not.toMatch(/[٠-٩]/);
  });
});
