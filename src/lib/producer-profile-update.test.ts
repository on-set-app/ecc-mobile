import { UpdateProducerProfileInput, type ProducerOwnView } from '../shared/dto/producer';
import {
  PRODUCER_ACCOUNT_TYPE_TAXONOMY_SEED,
  type ProducerAccountTypeTaxonomyView,
} from '../shared/taxonomy/producer-account-types';
import {
  buildProducerUpdate,
  canAddPortfolioLink,
  editAccountTypeMissing,
  editAsksContactPerson,
  editPlaceIsFreeText,
  editPlaceIssues,
  editRequiresContactPerson,
  issuesAtPortfolioBoxes,
  portfolioLinksToSend,
  producerEditDraftOf,
  withEditCountry,
  withEditGroup,
} from './producer-profile-update';

const SEED = PRODUCER_ACCOUNT_TYPE_TAXONOMY_SEED;

const PROFILE: ProducerOwnView = {
  id: 'p1',
  companyName: 'Nile Pictures',
  companyType: 'agency',
  governorate: 'Cairo',
  website: null,
  verified: false,
  logoUrl: null,
  foundedYear: null,
  ratingAvg: null,
  ratingCount: 0,
  referenceNumber: null,
  verifiedAt: null,
  projectsCount: 0,
  paidOnTimePct: null,
  accountGroup: 'AGENCY',
  accountTypeKey: 'ADVERTISING_AGENCY',
  about: null,
  socialLinks: [{ platform: 'INSTAGRAM', url: 'https://instagram.com/nile' }],
  entityType: 'COMPANY',
  city: 'Zamalek',
  memberSince: '2026-01-01T00:00:00.000Z',
  contactName: 'Mona Adel',
  jobTitle: 'Producer',
};

const MANY: ProducerAccountTypeTaxonomyView = {
  revision: 2,
  groups: SEED.groups.map((g) =>
    g.group === 'BRAND'
      ? {
          ...g,
          types: [...g.types, { id: 'b2', key: 'DIRECT_CLIENT', label: { en: 'Direct client', ar: 'عميل مباشر' }, archived: false }],
        }
      : g,
  ),
};

describe('producerEditDraftOf', () => {
  it('reads the set-3 fields, social links as handles', () => {
    const draft = producerEditDraftOf(PROFILE);
    expect(draft.group).toBe('AGENCY');
    expect(draft.accountTypeKey).toBe('ADVERTISING_AGENCY');
    expect(draft.socialRaw).toEqual({ INSTAGRAM: '@nile' });
    expect(draft.contactName).toBe('Mona Adel');
  });

  it('derives the group from companyType on an older server', () => {
    const { accountGroup: _g, ...old } = PROFILE;
    expect(producerEditDraftOf({ ...old, companyType: 'freelance' }).group).toBe('INDEPENDENT');
  });
});

describe('buildProducerUpdate', () => {
  const original = producerEditDraftOf(PROFILE);

  it('set 3: sends the group (not companyType), not the unchanged type, and clears about', () => {
    const body = buildProducerUpdate({ ...original, companyName: ' Nile ' }, original, {
      mode: 'current',
      taxonomy: SEED,
    });
    expect(body).toEqual({
      companyName: 'Nile',
      governorate: 'Cairo',
      city: 'Zamalek',
      foundedYear: null,
      accountGroup: 'AGENCY',
      contactName: 'Mona Adel',
      jobTitle: 'Producer',
      about: null,
      socialLinks: [{ platform: 'INSTAGRAM', url: 'https://instagram.com/nile' }],
    });
    expect(UpdateProducerProfileInput.safeParse(body).success).toBe(true);
  });

  it('a group change sends the new group with its type', () => {
    const body = buildProducerUpdate({ ...original, group: 'PRODUCTION_COMPANY', accountTypeKey: null }, original, {
      mode: 'current',
      taxonomy: SEED,
    });
    expect(body.accountGroup).toBe('PRODUCTION_COMPANY');
    expect(body.accountTypeKey).toBe('MEDIA_PRODUCTION_HOUSE');
  });

  it('becoming an independent professional clears the contact person', () => {
    const body = buildProducerUpdate({ ...original, group: 'INDEPENDENT', accountTypeKey: null }, original, {
      mode: 'current',
      taxonomy: SEED,
    });
    expect(body.contactName).toBeNull();
    expect(body.jobTitle).toBeNull();
    expect(UpdateProducerProfileInput.safeParse(body).success).toBe(true);
  });

  it('set 2 server: the set-2 body with companyType', () => {
    const body = buildProducerUpdate({ ...original, about: 'x' }, original, { mode: 'legacy', taxonomy: SEED });
    expect(body).toEqual({
      companyName: 'Nile Pictures',
      companyType: 'agency',
      governorate: 'Cairo',
      city: 'Zamalek',
      foundedYear: null,
    });
  });
});

describe('contact person in Edit (older organisations)', () => {
  const opts = { mode: 'current' as const, taxonomy: SEED };
  const older = producerEditDraftOf({ ...PROFILE, contactName: null, jobTitle: null });

  it('does not force an organisation that never had one, and leaves both out', () => {
    expect(editRequiresContactPerson(older, older, opts)).toBe(false);
    const body = buildProducerUpdate(older, older, opts);
    expect(body).not.toHaveProperty('contactName');
    expect(body).not.toHaveProperty('jobTitle');
  });

  it('requires it once one was saved, once one is typed, or on becoming an organisation', () => {
    const had = producerEditDraftOf(PROFILE);
    expect(editRequiresContactPerson(had, had, opts)).toBe(true);
    expect(editRequiresContactPerson({ ...older, jobTitle: 'Head' }, older, opts)).toBe(true);
    const independent = producerEditDraftOf({ ...PROFILE, accountGroup: 'INDEPENDENT', companyType: 'freelance', contactName: null, jobTitle: null });
    expect(editRequiresContactPerson({ ...independent, group: 'BRAND' }, independent, opts)).toBe(true);
  });
});

describe('withEditGroup', () => {
  const original = producerEditDraftOf(PROFILE);

  it('back to the original group restores its type, so nothing reads as changed', () => {
    const away = withEditGroup(original, original, 'BRAND', SEED);
    expect(away.accountTypeKey).toBeNull();
    expect(away.companyType).toBe('brand');
    const back = withEditGroup(away, original, 'AGENCY', SEED);
    expect(back).toEqual(original);
    expect(buildProducerUpdate(back, original, { mode: 'current', taxonomy: SEED })).not.toHaveProperty(
      'accountTypeKey',
    );
  });
});

describe('Edit profile checks', () => {
  const original = producerEditDraftOf(PROFILE);

  it('asks organisations only for a contact person, on a set-3 server', () => {
    expect(editAsksContactPerson('current', SEED, 'AGENCY')).toBe(true);
    expect(editAsksContactPerson('current', SEED, 'INDEPENDENT')).toBe(false);
    expect(editAsksContactPerson('legacy', SEED, 'AGENCY')).toBe(false);
  });

  it('wants a type only when the group changed into one with a choice', () => {
    expect(editAccountTypeMissing({ ...original, group: 'BRAND', accountTypeKey: null }, original, MANY)).toBe(true);
    expect(editAccountTypeMissing({ ...original, group: 'BRAND', accountTypeKey: 'DIRECT_CLIENT' }, original, MANY)).toBe(
      false,
    );
    expect(editAccountTypeMissing(original, original, MANY)).toBe(false);
  });
});

describe('B3b: website, country and portfolio links', () => {
  const options = { mode: 'current' as const, taxonomy: SEED };
  const B3B: ProducerOwnView = { ...PROFILE, website: 'www.old-site.com', country: 'EG', portfolioLinks: [] };

  it('reads the country (a code this build does not know as it came) and the links', () => {
    expect(producerEditDraftOf(B3B)).toMatchObject({ country: 'EG', portfolioLinks: [] });
    expect(producerEditDraftOf({ ...B3B, country: 'XX', portfolioLinks: ['https://a.com'] })).toMatchObject({
      country: 'XX',
      portfolioLinks: ['https://a.com'],
    });
    expect(producerEditDraftOf(PROFILE).country).toBeNull();
  });

  it('keeps an unchanged website out (an old one predates the https rule); emptied is null', () => {
    const original = producerEditDraftOf(B3B);
    expect(buildProducerUpdate(original, original, options)).not.toHaveProperty('website');
    expect(buildProducerUpdate({ ...original, website: ' ' }, original, options).website).toBeNull();
    expect(buildProducerUpdate({ ...original, website: 'http://nile.tv' }, original, options).website).toBe(
      'http://nile.tv',
    );
  });

  it('sends the country and the filled links to a server that has them', () => {
    const original = producerEditDraftOf(B3B);
    const body = buildProducerUpdate(
      { ...original, country: 'AE', portfolioLinks: [' https://vimeo.com/nile ', ''] },
      original,
      options,
    );
    expect(body).toMatchObject({ country: 'AE', portfolioLinks: ['https://vimeo.com/nile'] });
    const parsed = UpdateProducerProfileInput.safeParse(body);
    expect(parsed.success).toBe(true);
    expect(buildProducerUpdate(producerEditDraftOf(PROFILE), producerEditDraftOf(PROFILE), options)).not.toHaveProperty(
      'country',
    );
  });

  it('sends the country only when the producer changed it', () => {
    const unknown = producerEditDraftOf({ ...B3B, country: 'XX' });
    expect(buildProducerUpdate(unknown, unknown, options)).not.toHaveProperty('country');
    expect(buildProducerUpdate({ ...unknown, country: 'EG' }, unknown, options)).toMatchObject({ country: 'EG' });
    const known = producerEditDraftOf(B3B);
    expect(buildProducerUpdate(known, known, options)).not.toHaveProperty('country');
  });

  it('the website and links must be https with a host (http is upgraded by the schema)', () => {
    const original = producerEditDraftOf(B3B);
    const bad = buildProducerUpdate({ ...original, website: 'nile', portfolioLinks: ['ftp://x.com'] }, original, options);
    const parsed = UpdateProducerProfileInput.safeParse(bad);
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues.map((issue) => issue.path.join('.')).sort()).toEqual(['portfolioLinks.0', 'website']);
    const upgraded = UpdateProducerProfileInput.parse(
      buildProducerUpdate({ ...original, website: 'http://nile.tv' }, original, options),
    );
    expect(upgraded.website).toBe('https://nile.tv');
  });

  it('room for up to five links', () => {
    expect(canAddPortfolioLink(['a', 'b', 'c', 'd'])).toBe(true);
    expect(canAddPortfolioLink(['a', 'b', 'c', 'd', 'e'])).toBe(false);
    expect(portfolioLinksToSend([' a ', '', '  ']).links).toEqual(['a']);
  });
});

describe('B3b: governorate and city by country', () => {
  const options = { mode: 'current' as const, taxonomy: SEED };
  const IN_EG: ProducerOwnView = { ...PROFILE, country: 'EG', portfolioLinks: [] };
  const ABROAD: ProducerOwnView = { ...PROFILE, country: 'AE', governorate: 'Dubai', city: 'Al Quoz', portfolioLinks: [] };

  it('the effective country: the picked one, else the stored one, else EG', () => {
    expect(editPlaceIsFreeText(producerEditDraftOf(PROFILE))).toBe(false);
    expect(editPlaceIsFreeText(producerEditDraftOf(IN_EG))).toBe(false);
    expect(editPlaceIsFreeText(producerEditDraftOf(ABROAD))).toBe(true);
    expect(editPlaceIsFreeText({ ...producerEditDraftOf(IN_EG), country: 'sa' })).toBe(true);
  });

  it('in EG the governorate is a listed one and the city is required', () => {
    const draft = producerEditDraftOf(IN_EG);
    expect(editPlaceIssues(draft)).toEqual({});
    expect(editPlaceIssues({ ...draft, governorate: 'Dubai' })).toEqual({ governorate: 'governorateMissing' });
    expect(editPlaceIssues({ ...draft, city: ' ' })).toEqual({ city: 'cityMissing' });
  });

  it('elsewhere both are free text, 1 to 80 characters once cleaned', () => {
    const draft = producerEditDraftOf(ABROAD);
    expect(editPlaceIssues(draft)).toEqual({});
    expect(editPlaceIssues({ ...draft, governorate: '\u200f \u202e', city: 'x'.repeat(81) })).toEqual({
      governorate: 'governorateLength',
      city: 'cityLength',
    });
    expect(editPlaceIssues({ ...draft, city: 'x'.repeat(80) })).toEqual({});
  });

  it('sends free text cleaned, and passes the shared schema', () => {
    const draft = producerEditDraftOf(ABROAD);
    const body = buildProducerUpdate({ ...draft, governorate: ' Dubai\u202e ', city: 'Al\u200b Quoz' }, draft, options);
    expect(body).toMatchObject({ governorate: 'Dubai', city: 'Al Quoz' });
    expect(body).not.toHaveProperty('country');
    expect(UpdateProducerProfileInput.safeParse(body).success).toBe(true);
  });

  it('moving to EG keeps a listed governorate and clears any other', () => {
    const abroad = producerEditDraftOf(ABROAD);
    expect(withEditCountry(abroad, abroad, 'EG')).toMatchObject({ country: 'EG', governorate: '', city: '' });
    const listed = producerEditDraftOf({ ...ABROAD, governorate: 'Giza', city: 'Dokki' });
    expect(withEditCountry(listed, listed, 'EG')).toMatchObject({ governorate: 'Giza', city: 'Dokki' });
    // The cleared picker blocks Save, and the body is refused at governorate by the schema too.
    const moved = withEditCountry(abroad, abroad, 'EG');
    expect(editPlaceIssues(moved)).toEqual({ governorate: 'governorateMissing' });
    const refused = UpdateProducerProfileInput.safeParse({ country: 'EG', governorate: 'Dubai' });
    expect(refused.error?.issues.map((i) => i.path.join('.'))).toEqual(['governorate']);
  });

  it('moving away from EG keeps the values, as text', () => {
    const eg = producerEditDraftOf(IN_EG);
    expect(withEditCountry(eg, eg, 'AE')).toMatchObject({ country: 'AE', governorate: 'Cairo', city: 'Zamalek' });
    // Back and forth: a picker cleared on the way in gets the stored values back on the way out.
    const abroad = producerEditDraftOf(ABROAD);
    const roundTrip = withEditCountry(withEditCountry(abroad, abroad, 'EG'), abroad, 'SA');
    expect(roundTrip).toMatchObject({ country: 'SA', governorate: 'Dubai', city: 'Al Quoz' });
  });

  it('moving away from EG names an untouched listed governorate in the UI language', () => {
    const eg = producerEditDraftOf(IN_EG);
    const labels = { governorate: (key: string) => (key === 'Cairo' ? 'القاهرة' : key), city: (v: string) => (v === 'Zamalek' ? 'الزمالك' : v) };
    expect(withEditCountry(eg, eg, 'AE', labels)).toMatchObject({ governorate: 'القاهرة', city: 'الزمالك' });
    // Text the producer typed is never rewritten.
    const typed = { ...eg, country: 'AE', governorate: 'Dubai' };
    expect(withEditCountry(typed, eg, 'SA', labels)).toMatchObject({ governorate: 'Dubai' });
  });

  it('a country change within the same rule changes nothing else', () => {
    const abroad = producerEditDraftOf(ABROAD);
    expect(withEditCountry(abroad, abroad, 'SA')).toEqual({ ...abroad, country: 'SA' });
  });
});

describe('B3b: a refused portfolio link lands under its own box', () => {
  it('the sent list leaves out empty boxes and repeats, and remembers each box', () => {
    expect(
      portfolioLinksToSend(['', ' https://a.example/x ', 'http://a.example/x', 'https://b.example', 'https://b.example']),
    ).toEqual({ links: ['https://a.example/x', 'https://b.example'], boxOf: [1, 3] });
  });

  it('a server error at portfolioLinks.0 shows under box 1 when box 0 is empty', () => {
    const issues = issuesAtPortfolioBoxes([{ path: ['portfolioLinks', 0], message: 'phone' }], ['', 'https://x.example/a']);
    expect(issues).toEqual([{ path: ['portfolioLinks', 1], message: 'phone' }]);
    // A string index from the wire too; other paths stay as they are.
    expect(
      issuesAtPortfolioBoxes(
        [
          { path: ['portfolioLinks', '1'], message: 'x' },
          { path: ['website'], message: 'y' },
        ],
        ['', 'https://a.example', '', 'https://b.example'],
      ).map((issue) => issue.path),
    ).toEqual([['portfolioLinks', 3], ['website']]);
  });

  it("the client schema's issues map the same way", () => {
    const original = producerEditDraftOf({ ...PROFILE, country: 'EG', portfolioLinks: [] });
    const draft = { ...original, portfolioLinks: ['', '  ', 'ftp://x.example'] };
    const parsed = UpdateProducerProfileInput.safeParse(buildProducerUpdate(draft, original, { mode: 'current', taxonomy: SEED }));
    expect(parsed.success).toBe(false);
    const paths = issuesAtPortfolioBoxes(parsed.error?.issues ?? [], draft.portfolioLinks).map((issue) => issue.path.join('.'));
    expect(paths).toEqual(['portfolioLinks.2']);
  });
});
