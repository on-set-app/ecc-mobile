import { createInstance, type TFunction } from 'i18next';

import ar from '../i18n/locales/ar.json';
import en from '../i18n/locales/en.json';
import type { BookingView } from '../shared/dto/booking';
import type { DiscoverRoleView } from '../shared/dto/discovery';
import type { HubInvitation, HubNextDeadline, HubNextShoot } from '../shared/dto/hub';

import { pendingOffersOf } from './pending-offers';
import {
  homeRoleSuggestions,
  homeSamples,
  isTalentHomeEmpty,
  offerCard,
  sampleOffer,
  sampleRole,
  sampleUpNextRow,
  todayLayout,
  upNextRows,
  type UpNextInput,
} from './talent-home';

// Saturday 2 Jan 2027, midday in Cairo: January dates print without a year.
const NOW = new Date('2027-01-02T10:00:00.000Z');

/** Bidi isolates, marks and no-break spaces are invisible: compare the words. */
function plain(text: string): string {
  return text.replace(/[\u2066-\u2069\u200e\u200f\u061c]/g, '').replace(/\u00a0/g, ' ');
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

beforeAll(() => {
  jest.useFakeTimers({ now: NOW });
});
afterAll(() => {
  jest.useRealTimers();
});

function offer(id: string, issuedAt: string, over: Partial<BookingView> = {}): BookingView {
  return {
    id,
    status: 'ISSUED',
    issuedAt,
    agreedPayStatus: 'PAID',
    agreedPayAmountEgp: 4000,
    role: {
      id: `role-${id}`,
      title: 'Lead',
      projectId: 'p1',
      projectTitle: 'Summer juice ad',
      category: 'ACTOR',
      city: 'Giza',
      governorate: 'Giza',
      addressLine: null,
      lat: null,
      lng: null,
      shootStart: '2027-01-12T10:00:00.000Z',
      shootEnd: '2027-01-14T10:00:00.000Z',
      shootMode: 'RANGE',
      shootDays: [],
    },
    ...over,
  } as BookingView;
}

const SHOOT: HubNextShoot = {
  bookingId: 'b-shoot',
  roleId: 'r-extra',
  roleTitle: 'Extra',
  projectId: 'p2',
  projectTitle: 'Phone launch',
  producerName: 'Nile Studio',
  city: 'Cairo',
  governorate: 'Cairo',
  addressLine: 'Zamalek',
  lat: null,
  lng: null,
  shootStart: '2027-01-04T06:00:00.000Z',
  shootEnd: null,
  shootMode: 'RANGE',
  shootDays: [],
};

function invitation(id: string, projectTitle: string): HubInvitation {
  return {
    id,
    roleId: `role-${id}`,
    roleTitle: 'Mother',
    projectId: `p-${id}`,
    projectTitle,
    producerName: 'Studio',
    createdAt: '2026-12-30T10:00:00.000Z',
    conflict: { status: 'NONE' },
  } as HubInvitation;
}

const DEADLINE: HubNextDeadline = {
  roleId: 'r-dl',
  roleTitle: 'Lead',
  projectTitle: 'Summer juice ad',
  applyDeadline: '2027-01-08T10:00:00.000Z',
};

const NOTHING: UpNextInput = { nextShoot: null, invitations: [], nextDeadline: null, profile: null };

// ---------------------------------------------------------------------------

describe('offerCard', () => {
  it('puts the offer waiting longest first and keeps the rest behind it', () => {
    const offers = pendingOffersOf([
      offer('newer', '2027-01-01T10:00:00.000Z'),
      offer('accepted', '2026-12-20T10:00:00.000Z', { status: 'ACCEPTED' }),
      offer('oldest', '2026-12-31T10:00:00.000Z'),
      offer('middle', '2026-12-31T12:00:00.000Z'),
    ]);
    const card = offerCard(offers, 'en', tEn);
    expect(card?.bookingId).toBe('oldest');
    expect(card?.others.map((o) => o.bookingId)).toEqual(['middle', 'newer']);
  });

  it('is null when no offer waits', () => {
    expect(offerCard([], 'en', tEn)).toBeNull();
    const declined = offer('a', '2026-12-31T10:00:00.000Z', { status: 'DECLINED' });
    expect(offerCard(pendingOffersOf([declined]), 'en', tEn)).toBeNull();
  });

  it('writes the card in English', () => {
    const card = offerCard([offer('o', '2026-12-31T10:00:00.000Z')], 'en', tEn);
    expect(plain(card!.label)).toBe('Offer · sent Thu 31 Dec');
    expect(plain(card!.title)).toBe('Lead in Summer juice ad');
    expect(plain(card!.terms)).toBe('EGP 4,000 · 12–14 Jan · Giza');
  });

  it('writes the card in Arabic, with Latin digits', () => {
    const card = offerCard([offer('o', '2026-12-31T10:00:00.000Z')], 'ar', tAr);
    expect(plain(card!.label)).toBe('عرض · أُرسل الخميس، 31 ديسمبر');
    expect(plain(card!.title)).toBe('Lead في Summer juice ad');
    expect(plain(card!.terms)).toBe('4,000 ج.م. · 12–14 يناير · الجيزة');
  });

  it('names the reply-by day when the producer set one', () => {
    const withReply = offer('o', '2026-12-31T10:00:00.000Z', { replyBy: '2027-01-08' });
    expect(plain(offerCard([withReply], 'en', tEn)!.label)).toBe('Offer · answer by Fri 8 Jan');
    expect(plain(offerCard([withReply], 'ar', tAr)!.label)).toBe('عرض · الرد قبل الجمعة، 8 يناير');
  });

  it('leaves out what the offer does not carry', () => {
    const bare = offer('o', '2026-12-31T10:00:00.000Z', {
      role: null,
      agreedPayStatus: 'UNPAID',
      agreedPayAmountEgp: null,
    });
    const card = offerCard([bare], 'en', tEn);
    expect(card!.title).toBe('Booking offer');
    expect(plain(card!.terms)).toBe('Unpaid');
  });
});

describe('upNextRows', () => {
  it('has no rows when nothing is up next, so the card is not drawn', () => {
    expect(upNextRows(NOTHING, 'en', tEn, NOW)).toEqual([]);
    const done = { ...NOTHING, profile: { completeness: 100, missingItems: [] } };
    expect(upNextRows(done, 'en', tEn, NOW)).toEqual([]);
  });

  it('orders shoot, invitations, saved deadline, profile', () => {
    const rows = upNextRows(
      {
        nextShoot: SHOOT,
        invitations: [invitation('a', 'Ramadan series')],
        nextDeadline: DEADLINE,
        profile: { completeness: 80, missingItems: ['bio'] },
      },
      'en',
      tEn,
      NOW,
    );
    expect(rows.map((row) => row.kind)).toEqual(['shoot', 'invitations', 'deadline', 'profile']);
  });

  it('omits only the rows with nothing to say', () => {
    const rows = upNextRows(
      {
        ...NOTHING,
        invitations: [invitation('a', 'Ramadan series')],
        profile: { completeness: 100, missingItems: [] },
      },
      'en',
      tEn,
      NOW,
    );
    expect(rows.map((row) => row.kind)).toEqual(['invitations']);
  });

  it('drops a saved deadline that has passed', () => {
    const past = { ...DEADLINE, applyDeadline: '2026-12-30T10:00:00.000Z' };
    expect(upNextRows({ ...NOTHING, nextDeadline: past }, 'en', tEn, NOW)).toEqual([]);
  });

  it('writes the rows in English', () => {
    const rows = upNextRows(
      {
        nextShoot: SHOOT,
        invitations: [
          invitation('a', 'Ramadan series'),
          invitation('b', 'Music video'),
          invitation('c', 'Music video'),
        ],
        nextDeadline: DEADLINE,
        profile: { completeness: 60, missingItems: ['headshot', 'bio', 'full_body'] },
      },
      'en',
      tEn,
      NOW,
    ).map((row) => [plain(row.title), plain(row.subtitle)]);
    expect(rows).toEqual([
      ['Shoot Mon 4 Jan', 'Extra · Phone launch · Zamalek'],
      ['Invitations to apply', 'Ramadan series, Music video'],
      ['Saved role closes Fri 8 Jan', 'Lead · Summer juice ad'],
      ['Add 2 photos to your profile', 'Complete profiles appear first to producers.'],
    ]);
  });

  it('writes the rows in Arabic', () => {
    const rows = upNextRows(
      {
        nextShoot: SHOOT,
        invitations: [invitation('a', 'Ramadan series'), invitation('b', 'Music video')],
        nextDeadline: DEADLINE,
        profile: { completeness: 60, missingItems: ['headshot', 'full_body', 'three_quarter'] },
      },
      'ar',
      tAr,
      NOW,
    ).map((row) => [plain(row.title), plain(row.subtitle)]);
    expect(rows).toEqual([
      ['تصوير الاثنين، 4 يناير', 'Extra · Phone launch · Zamalek'],
      ['دعوات التقديم', 'Ramadan series، Music video'],
      ['يُغلق التقديم لدور محفوظ الجمعة، 8 يناير', 'Lead · Summer juice ad'],
      ['أضف 3 صور إلى ملفك', 'تظهر الملفات المكتملة للمنتجين أولًا.'],
    ]);
  });

  it('says today and tomorrow inside 48 hours', () => {
    const rows = upNextRows(
      {
        ...NOTHING,
        nextShoot: { ...SHOOT, shootStart: '2027-01-03T06:00:00.000Z' },
        nextDeadline: { ...DEADLINE, applyDeadline: '2027-01-02T20:00:00.000Z' },
      },
      'en',
      tEn,
      NOW,
    );
    expect(rows.map((row) => row.title)).toEqual(['Shoot tomorrow', 'Saved role closes today']);
  });

  it('gives a multi-day shoot its span and falls back to the city', () => {
    const [row] = upNextRows(
      {
        ...NOTHING,
        nextShoot: { ...SHOOT, addressLine: null, shootEnd: '2027-01-06T06:00:00.000Z' },
      },
      'en',
      tEn,
      NOW,
    );
    expect(plain(row.title)).toBe('Shoot 4–6 Jan');
    expect(plain(row.subtitle)).toBe('Extra · Phone launch · Cairo');
  });

  it('decides a shoot with listed days by the days alone', () => {
    const oneListedDay = {
      ...SHOOT,
      shootMode: 'DAYS' as const,
      shootDays: ['2027-01-04'],
      shootEnd: '2027-01-09T06:00:00.000Z',
    };
    const [single] = upNextRows({ ...NOTHING, nextShoot: oneListedDay }, 'en', tEn, NOW);
    expect(plain(single.title)).toBe('Shoot Mon 4 Jan');
    const twoDays = { ...oneListedDay, shootDays: ['2027-01-04', '2027-01-05'], shootEnd: null };
    const [multi] = upNextRows({ ...NOTHING, nextShoot: twoDays }, 'en', tEn, NOW);
    expect(plain(multi.title)).toBe('Shoot 4–5 Jan');
  });

  it('names the one missing item when fewer than two photos are missing', () => {
    const one = upNextRows(
      { ...NOTHING, profile: { completeness: 90, missingItems: ['bio', 'headshot'] } },
      'en',
      tEn,
      NOW,
    );
    expect(one[0].title).toBe('Add a short bio');
    const unknown = upNextRows(
      { ...NOTHING, profile: { completeness: 90, missingItems: ['new_item'] } },
      'en',
      tEn,
      NOW,
    );
    expect(unknown[0].title).toBe('Finish your profile');
  });

  describe('the profile row opens the editor that adds what it names', () => {
    const routeFor = (missingItems: string[]) => {
      const rows = upNextRows({ ...NOTHING, profile: { completeness: 60, missingItems } }, 'en', tEn, NOW);
      const row = rows[0];
      if (row?.kind !== 'profile') throw new Error('no profile row');
      return { title: row.title, route: row.route };
    };

    it('"Add 2 photos" opens Manage media', () => {
      expect(routeFor(['headshot', 'bio', 'full_body'])).toEqual({
        title: 'Add 2 photos to your profile',
        route: '/profile-media',
      });
    });

    it.each([
      [['showreel', 'bio'], 'Add a showreel', '/profile-media'],
      [['headshot', 'bio'], 'Add a headshot', '/profile-media'],
      [['primary_photo'], 'Pick a cover photo', '/profile-media'],
      [['skills', 'headshot'], 'Add your skills', '/profile-skills-languages?open=skills'],
      [['height'], 'Add your height', '/profile-look'],
      [['languages', 'height'], 'Add your languages', '/profile-skills-languages'],
      [['display_name'], 'Add your name', '/profile-basics'],
      [['categories'], 'Pick your categories', '/profile-work-types'],
      [['bio'], 'Add a short bio', '/profile-about'],
      [['social_links'], 'Add your social links', '/profile-about'],
      [['attributes'], 'Add your appearance details', '/profile-look'],
      [['new_item'], 'Finish your profile', '/profile-edit'],
    ])('%j: "%s" opens %s', (missing, title, route) => {
      expect(routeFor(missing)).toEqual({ title, route });
    });
  });
});

describe('roles for you', () => {
  function role(
    over: Partial<DiscoverRoleView> & { shootEnd?: string | null; applyDeadline?: string | null },
  ): DiscoverRoleView {
    const { shootEnd = null, applyDeadline = null, ...rest } = over;
    return {
      id: 'r',
      title: 'Mother',
      myApplicationStatus: null,
      closedAt: null,
      matchPct: 90,
      project: { title: 'Ramadan series', city: 'Cairo', shootEnd, applyDeadline } as DiscoverRoleView['project'],
      ...rest,
    } as DiscoverRoleView;
  }

  it('drops applied, closed and finished roles, keeps feed order and caps the list', () => {
    const picked = homeRoleSuggestions([
      role({ id: '1' }),
      role({ id: 'applied', myApplicationStatus: 'SUBMITTED' }),
      role({ id: 'closed', closedAt: '2026-12-01T00:00:00.000Z' }),
      role({ id: 'ended', shootEnd: '2020-01-01T00:00:00.000Z' }),
      role({ id: 'lapsed', applyDeadline: '2020-01-01T00:00:00.000Z' }),
      role({ id: '2' }),
      role({ id: '3' }),
      role({ id: '4' }),
      role({ id: '5' }),
    ]);
    expect(picked.map((r) => r.id)).toEqual(['1', '2', '3', '4']);
  });
});

describe('isTalentHomeEmpty', () => {
  it('is empty only when every section is', () => {
    const none = { offers: 0, upNext: 0, roles: 0, prompts: 0 };
    expect(isTalentHomeEmpty(none)).toBe(true);
    expect(isTalentHomeEmpty({ ...none, offers: 1 })).toBe(false);
    expect(isTalentHomeEmpty({ ...none, upNext: 1 })).toBe(false);
    expect(isTalentHomeEmpty({ ...none, roles: 2 })).toBe(false);
    expect(isTalentHomeEmpty({ ...none, prompts: 1 })).toBe(false);
  });
});

describe('todayLayout', () => {
  const ok = { hubFailed: false, offersFailed: false, rolesFailed: false };
  const none = { offers: 0, upNext: 0, roles: 0, prompts: 0 };

  it('shows the full-screen error only when every read failed', () => {
    expect(todayLayout({ hubFailed: true, offersFailed: true, rolesFailed: true }, none)).toEqual({
      kind: 'error',
    });
    expect(todayLayout({ hubFailed: true, offersFailed: false, rolesFailed: true }, none).kind).toBe(
      'list',
    );
  });

  it('puts an inline error where Up next would be when the hub read failed', () => {
    const layout = todayLayout({ ...ok, hubFailed: true }, { ...none, offers: 1, roles: 2 });
    expect(layout).toMatchObject({ kind: 'list', upNextError: true, footer: null });
    // Nothing else drawn: the inline retry is the only message.
    expect(todayLayout({ ...ok, hubFailed: true }, none)).toMatchObject({
      kind: 'list',
      upNextError: true,
      footer: null,
    });
  });

  it('draws an empty Today as its samples, with no footer, when nothing failed', () => {
    expect(todayLayout(ok, none)).toEqual({
      kind: 'list',
      upNextError: false,
      samples: { offer: true, upNext: true, roles: true },
      footer: null,
    });
    expect(todayLayout(ok, { ...none, upNext: 1 })).toEqual({
      kind: 'list',
      upNextError: false,
      samples: { offer: true, upNext: false, roles: true },
      footer: null,
    });
  });

  it('offers a retry line when nothing real is drawn and a side read failed', () => {
    expect(todayLayout({ ...ok, offersFailed: true }, none)).toMatchObject({ footer: 'retry' });
    expect(todayLayout({ ...ok, rolesFailed: true }, none)).toMatchObject({ footer: 'retry' });
    // Something is drawn: no footer, even with a failed side read.
    expect(todayLayout({ ...ok, rolesFailed: true }, { ...none, offers: 1 })).toMatchObject({
      footer: null,
    });
  });
});

describe('homeSamples', () => {
  const ok = { hubFailed: false, offersFailed: false, rolesFailed: false };
  const none = { offers: 0, upNext: 0, roles: 0, prompts: 0 };

  it('gives every empty section its sample', () => {
    expect(homeSamples(ok, none)).toEqual({ offer: true, upNext: true, roles: true });
  });

  it('drops a sample as soon as its section has something real', () => {
    expect(homeSamples(ok, { ...none, offers: 1 })).toEqual({ offer: false, upNext: true, roles: true });
    expect(homeSamples(ok, { ...none, upNext: 2 })).toEqual({ offer: true, upNext: false, roles: true });
    expect(homeSamples(ok, { ...none, roles: 4 })).toEqual({ offer: true, upNext: true, roles: false });
    expect(homeSamples(ok, { offers: 1, upNext: 1, roles: 1, prompts: 0 })).toEqual({
      offer: false,
      upNext: false,
      roles: false,
    });
  });

  it('shows no sample where the read failed: nothing is known there', () => {
    expect(homeSamples({ ...ok, offersFailed: true }, none)).toEqual({
      offer: false,
      upNext: true,
      roles: true,
    });
    expect(homeSamples({ ...ok, hubFailed: true }, none)).toEqual({
      offer: true,
      upNext: false,
      roles: true,
    });
    expect(homeSamples({ ...ok, rolesFailed: true }, none)).toEqual({
      offer: true,
      upNext: true,
      roles: false,
    });
  });

  it('is not changed by the one-time prompts', () => {
    expect(homeSamples(ok, { ...none, prompts: 2 })).toEqual({ offer: true, upNext: true, roles: true });
  });

  it('travels with the layout', () => {
    const layout = todayLayout({ ...ok, rolesFailed: true }, { ...none, offers: 1 });
    expect(layout).toMatchObject({ samples: { offer: false, upNext: true, roles: false } });
  });
});

describe('samples', () => {
  const ARABIC_INDIC_DIGIT = /[\u0660-\u0669]/;

  it('words a sample offer dated from today, never a real "View offer"', () => {
    const sample = sampleOffer('en', tEn, NOW);
    // Sat 2 Jan: answer in 3 days, shoot in 12.
    expect(plain(sample.label)).toBe('Offer · answer by Tue 5 Jan');
    expect(plain(sample.title)).toBe('Lead in Juice commercial');
    expect(plain(sample.terms)).toBe('EGP 5,000 · Thu 14 Jan · Giza');
    expect(plain(sample.accessibilityLabel)).toBe(
      'Example, Offer · answer by Tue 5 Jan, Lead in Juice commercial, EGP 5,000 · Thu 14 Jan · Giza',
    );
    expect(sample.accessibilityLabel).not.toContain(tEn('home.offers.cta'));
  });

  it('words the sample offer in formal Arabic with Latin digits', () => {
    const sample = sampleOffer('ar', tAr, NOW);
    expect(plain(sample.accessibilityLabel).startsWith('مثال, ')).toBe(true);
    expect(plain(sample.title)).toBe('دور رئيسي في إعلان عصير');
    expect(plain(sample.terms)).toContain('5,000');
    expect(plain(sample.terms)).toContain('الجيزة');
    expect(ARABIC_INDIC_DIGIT.test(sample.label + sample.terms)).toBe(false);
  });

  it('words the sample Up next row as a shoot, "Example" said first', () => {
    const en = sampleUpNextRow('en', tEn, NOW);
    expect(plain(en.title)).toBe('Shoot Thu 14 Jan');
    expect(plain(en.subtitle)).toBe('Lead · Juice commercial · Giza');
    expect(plain(en.accessibilityLabel)).toBe('Example, Shoot Thu 14 Jan, Lead · Juice commercial · Giza');
    const ar = sampleUpNextRow('ar', tAr, NOW);
    expect(plain(ar.accessibilityLabel).startsWith('مثال, ')).toBe(true);
    expect(ARABIC_INDIC_DIGIT.test(ar.title)).toBe(false);
  });

  it('words the sample role as a role tile', () => {
    const en = sampleRole('en', tEn);
    expect(plain(en.title)).toBe('Supporting role · Family drama series');
    expect(plain(en.subtitle)).toBe('Actor · Cairo');
    expect(plain(en.meta)).toBe('EGP 3,000');
    expect(plain(en.accessibilityLabel).startsWith('Example, ')).toBe(true);
    const ar = sampleRole('ar', tAr);
    expect(plain(ar.title)).toBe('دور مساعد · مسلسل درامي عائلي');
    expect(plain(ar.accessibilityLabel).startsWith('مثال, ')).toBe(true);
    expect(ARABIC_INDIC_DIGIT.test(ar.meta)).toBe(false);
  });
});
