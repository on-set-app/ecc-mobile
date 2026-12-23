import { createInstance, type TFunction } from 'i18next';

import ar from '../i18n/locales/ar.json';
import en from '../i18n/locales/en.json';
import type { DiscoverRoleView } from '../shared/dto/discovery';

import { gridRows, inPairs, matchesQuery, roleTileText } from './role-tile';

const NOW = new Date('2027-01-02T10:00:00.000Z');

/** Bidi isolates and marks are invisible: compare the words. */
function plain(text: string): string {
  return text.replace(/[\u2066-\u2069\u200e\u200f\u061c]/g, '');
}

const i18n = createInstance();
void i18n.init({
  resources: { en: { translation: en }, ar: { translation: ar } },
  lng: 'en',
  fallbackLng: 'ar',
  interpolation: { escapeValue: false },
  compatibilityJSON: 'v4',
  initAsync: false,
});
const tEn: TFunction = i18n.getFixedT('en');
const tAr: TFunction = i18n.getFixedT('ar');

function role(
  over: Partial<DiscoverRoleView> & {
    shootEnd?: string | null;
    applyDeadline?: string | null;
  } = {},
): DiscoverRoleView {
  const { shootEnd = null, applyDeadline = null, ...rest } = over;
  return {
    id: 'r',
    title: 'Mother',
    category: 'ACTOR',
    myApplicationStatus: null,
    closedAt: null,
    matchPct: 90,
    project: {
      title: 'Ramadan series',
      city: 'Cairo',
      shootEnd,
      applyDeadline,
    } as DiscoverRoleView['project'],
    ...rest,
  } as DiscoverRoleView;
}

describe('roleTileText', () => {
  it('names the role and project, then the type and city', () => {
    const text = roleTileText(role(), 'en', tEn, 'EGP 4,000', NOW);
    expect(plain(text.title)).toBe('Mother · Ramadan series');
    expect(plain(text.subtitle)).toBe('Actor · Cairo');
    expect(plain(text.meta)).toBe('EGP 4,000 · Strong match');
  });

  it('says Open role when there is no fee or match to show', () => {
    expect(roleTileText(role({ matchPct: null }), 'en', tEn, null, NOW).meta).toBe('Open role');
    expect(roleTileText(role({ matchPct: null }), 'ar', tAr, null, NOW).meta).toBe(tAr('roleTile.open'));
  });

  it('says a near deadline in place of the match tier', () => {
    const soon = roleTileText(role({ applyDeadline: '2027-01-04T00:00:00.000Z' }), 'en', tEn, null, NOW);
    expect(soon.meta).toBe(tEn('search.deadline.daysLeft', { count: 2 }));
    const far = roleTileText(role({ applyDeadline: '2027-03-01T00:00:00.000Z' }), 'en', tEn, null, NOW);
    expect(far.meta).toBe('Strong match');
  });

  it('puts the application status before the fee', () => {
    const text = roleTileText(role({ myApplicationStatus: 'SHORTLISTED' }), 'en', tEn, 'EGP 4,000', NOW);
    expect(text.meta).toBe(tEn('applications.status.SHORTLISTED'));
  });

  it('says closed once the apply-by day has passed', () => {
    expect(roleTileText(role({ applyDeadline: '2027-01-01T00:00:00.000Z' }), 'en', tEn, null, NOW).meta).toBe('Closed');
    expect(roleTileText(role({ applyDeadline: '2027-01-01T00:00:00.000Z' }), 'ar', tAr, null, NOW).meta).toBe(
      tAr('search.closed'),
    );
  });

  it('says closed or ended first', () => {
    expect(
      roleTileText(
        role({
          closedAt: '2026-12-01T00:00:00.000Z',
          myApplicationStatus: 'SUBMITTED',
        }),
        'en',
        tEn,
        null,
        NOW,
      ).meta,
    ).toBe('Closed');
    expect(roleTileText(role({ shootEnd: '2026-12-01T00:00:00.000Z' }), 'en', tEn, null, NOW).meta).toBe(
      'Ended',
    );
  });

  it('writes the type and city in Arabic', () => {
    expect(plain(roleTileText(role(), 'ar', tAr, null, NOW).subtitle)).toBe(
      `${tAr('projects.role.categoryOptions.ACTOR')} · القاهرة`,
    );
  });
});

describe('inPairs', () => {
  it('puts items in rows of two and keeps an odd last one alone', () => {
    expect(inPairs([1, 2, 3])).toEqual([[1, 2], [3]]);
    expect(inPairs([1, 2])).toEqual([[1, 2]]);
    expect(inPairs([])).toEqual([]);
  });
});

describe('matchesQuery', () => {
  it('matches any field, ignoring case, and everything for an empty search', () => {
    expect(matchesQuery('', ['Lead'])).toBe(true);
    expect(matchesQuery('  ', [null])).toBe(true);
    expect(matchesQuery('juice', ['Lead', 'Summer Juice ad'])).toBe(true);
    expect(matchesQuery('أم', ['دور أم', undefined])).toBe(true);
    expect(matchesQuery('drama', ['Lead', null])).toBe(false);
  });
});

describe('gridRows', () => {
  it('pairs each run of tiles and gives every other item its own row', () => {
    const rows = gridRows(['a', 'b', 'c', 'H', 'd', 'U', 'e', 'f'], (x) => x === x.toLowerCase());
    expect(rows).toEqual([
      { kind: 'pair', items: ['a', 'b'] },
      { kind: 'pair', items: ['c'] },
      { kind: 'full', item: 'H' },
      { kind: 'pair', items: ['d'] },
      { kind: 'full', item: 'U' },
      { kind: 'pair', items: ['e', 'f'] },
    ]);
  });
});
