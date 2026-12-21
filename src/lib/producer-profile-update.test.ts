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
  editRequiresContactPerson,
  filledPortfolioLinks,
  producerEditDraftOf,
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
    expect(filledPortfolioLinks([' a ', '', '  '])).toEqual(['a']);
  });
});
