import { CreateProducerProfileInput } from '../shared/dto/producer';
import { PRODUCER_ACCOUNT_TYPE_TAXONOMY_SEED } from '../shared/taxonomy/producer-account-types';
import {
  asksContactPerson,
  buildCreateProducerProfile,
  invalidProducerSocialPlatforms,
  isOptionalWebsiteValid,
  linkGivesOutPhone,
  producerProfileIssues,
  toProducerSocialLinks,
  type ProducerProfileDraft,
} from './producer-profile-form';

const SEED = PRODUCER_ACCOUNT_TYPE_TAXONOMY_SEED;

const VALID: ProducerProfileDraft = {
  group: 'PRODUCTION_COMPANY',
  accountTypeKey: null,
  companyName: 'Studio Misr',
  contactName: 'Mona Adel',
  jobTitle: 'Head of casting',
  governorate: 'Cairo',
  city: 'Nasr City',
  website: '',
  phone: '1012345678',
  about: '',
  socialRaw: {},
  portfolioLink: '',
};

describe('producerProfileIssues', () => {
  it('has nothing to say about a complete profile', () => {
    expect(producerProfileIssues(VALID, { contactPerson: true })).toEqual({});
  });

  it('names every field that is missing or wrong, each under its own key', () => {
    expect(
      producerProfileIssues(
        {
          ...VALID,
          companyName: ' a ',
          contactName: 'M',
          jobTitle: 'x'.repeat(81),
          city: null,
          website: 'nope',
          phone: '12',
          about: 'x'.repeat(1001),
          socialRaw: { INSTAGRAM: 'https://tiktok.com/@a' },
          group: null,
          portfolioLink: 'nope',
        },
        { contactPerson: true },
      ),
    ).toEqual({
      accountType: 'setup.producer.errors.accountType',
      companyName: 'producerWizard.errors.companyName',
      contactName: 'producerWizard.errors.contactName',
      jobTitle: 'producerWizard.errors.jobTitle',
      location: 'producerWizard.errors.location',
      website: 'producerWizard.errors.website',
      phone: 'validation.phone.invalidFormat',
      about: 'producerWizard.errors.about',
      socialLinks: 'producerWizard.errors.socialLinks',
      portfolioLink: 'setup.producer.errors.portfolio',
    });
  });

  it('does not ask an individual (or a set-2 server) for a contact person', () => {
    expect(producerProfileIssues({ ...VALID, contactName: '', jobTitle: '' }, { contactPerson: false })).toEqual({});
  });
});

describe('asksContactPerson', () => {
  it('organisations on a set-3 server only', () => {
    expect(asksContactPerson('current', SEED, 'AGENCY')).toBe(true);
    expect(asksContactPerson('current', SEED, 'BRAND')).toBe(true);
    expect(asksContactPerson('current', SEED, 'INDEPENDENT')).toBe(false);
    expect(asksContactPerson('legacy', SEED, 'AGENCY')).toBe(false);
    expect(asksContactPerson('current', SEED, null)).toBe(false);
  });
});

describe('producer social links', () => {
  it('turns handles and links into canonical URLs, LinkedIn included, never WEBSITE', () => {
    expect(
      toProducerSocialLinks({
        INSTAGRAM: '@nilepictures',
        LINKEDIN: 'linkedin.com/company/nile-pictures',
        WEBSITE: 'https://nile.example',
      }),
    ).toEqual([
      { platform: 'INSTAGRAM', url: 'https://instagram.com/nilepictures' },
      { platform: 'LINKEDIN', url: 'https://linkedin.com/company/nile-pictures' },
    ]);
  });

  it('flags a value that is not a link for its platform', () => {
    expect(invalidProducerSocialPlatforms({ LINKEDIN: 'just-a-handle', X: '@ok' })).toEqual(['LINKEDIN']);
  });
});

describe('buildCreateProducerProfile', () => {
  it('set 3: the group, its only type, the contact person and the filled extras', () => {
    const body = buildCreateProducerProfile(
      { ...VALID, about: '  We make ads.  ', socialRaw: { INSTAGRAM: '@studio' }, website: 'https://s.example' },
      { mode: 'current', taxonomy: SEED },
    );
    expect(body).toEqual({
      companyName: 'Studio Misr',
      governorate: 'Cairo',
      city: 'Nasr City',
      website: 'https://s.example',
      accountGroup: 'PRODUCTION_COMPANY',
      accountTypeKey: 'MEDIA_PRODUCTION_HOUSE',
      contactName: 'Mona Adel',
      jobTitle: 'Head of casting',
      about: 'We make ads.',
      socialLinks: [{ platform: 'INSTAGRAM', url: 'https://instagram.com/studio' }],
    });
    expect(CreateProducerProfileInput.safeParse(body).success).toBe(true);
  });

  it('set 3: an independent professional sends no contact person', () => {
    const body = buildCreateProducerProfile({ ...VALID, group: 'INDEPENDENT' }, { mode: 'current', taxonomy: SEED });
    expect(body).not.toHaveProperty('contactName');
    expect(body).not.toHaveProperty('jobTitle');
    expect(body).not.toHaveProperty('companyType');
    expect(body.accountTypeKey).toBe('PRODUCER');
  });

  it('never resends a refused type: with no other choice the server applies its default', () => {
    const body = buildCreateProducerProfile(VALID, {
      mode: 'current',
      taxonomy: SEED,
      refusedTypeKey: 'MEDIA_PRODUCTION_HOUSE',
    });
    expect(body).not.toHaveProperty('accountTypeKey');
    expect(body.accountGroup).toBe('PRODUCTION_COMPANY');
    expect(CreateProducerProfileInput.safeParse(body).success).toBe(true);
  });

  it('set 2 server: companyType and none of the new fields (§5.4)', () => {
    const body = buildCreateProducerProfile(
      { ...VALID, group: 'BRAND', about: 'x', socialRaw: { INSTAGRAM: '@a' } },
      { mode: 'legacy', taxonomy: SEED },
    );
    expect(body).toEqual({ companyName: 'Studio Misr', governorate: 'Cairo', city: 'Nasr City', companyType: 'brand' });
    expect(CreateProducerProfileInput.safeParse(body).success).toBe(true);
  });
});

describe('isOptionalWebsiteValid (B3b)', () => {
  it('takes empty, and https (or http) links with a host', () => {
    expect(isOptionalWebsiteValid('  ')).toBe(true);
    expect(isOptionalWebsiteValid('https://example.com')).toBe(true);
    expect(isOptionalWebsiteValid('http://example.com')).toBe(true);
    expect(isOptionalWebsiteValid('example')).toBe(false);
    expect(isOptionalWebsiteValid('ftp://example.com')).toBe(false);
    expect(isOptionalWebsiteValid('https://localhost')).toBe(false);
  });
});

describe('linkGivesOutPhone (B3b)', () => {
  it('WhatsApp and Viber links, their subdomains, any case', () => {
    expect(linkGivesOutPhone('https://wa.me/201001234567')).toBe(true);
    expect(linkGivesOutPhone('https://api.whatsapp.com/send?phone=201001234567')).toBe(true);
    expect(linkGivesOutPhone('HTTPS://WWW.WhatsApp.com/channel/x')).toBe(true);
    expect(linkGivesOutPhone('https://viber.com/x')).toBe(true);
    expect(linkGivesOutPhone('https://invite.viber.click/abc')).toBe(true);
    expect(linkGivesOutPhone('http://wa.me/1')).toBe(true);
  });

  it('Telegram number links only', () => {
    expect(linkGivesOutPhone('https://t.me/+201001234567')).toBe(true);
    expect(linkGivesOutPhone('https://t.me/nilepictures')).toBe(false);
    expect(linkGivesOutPhone('https://t.me/+AbCdEf')).toBe(false);
  });

  it('other links, and look-alike hosts, pass', () => {
    expect(linkGivesOutPhone('https://vimeo.com/123456789')).toBe(false);
    expect(linkGivesOutPhone('https://notwa.me/x')).toBe(false);
    expect(linkGivesOutPhone('https://whatsapp.com.example.org/x')).toBe(false);
    expect(linkGivesOutPhone('nile')).toBe(false);
  });

  it('a sign-up website that gives out a phone is refused with its own copy', () => {
    expect(producerProfileIssues({ ...VALID, website: 'https://wa.me/201001234567' }, { contactPerson: true })).toEqual({
      website: 'producerWizard.errors.linkPhone',
    });
  });
});

describe('the setup form\'s portfolio link', () => {
  it('is sent as a one-link portfolioLinks only when filled, and the body passes the schema', () => {
    const filled = buildCreateProducerProfile(
      { ...VALID, portfolioLink: ' https://vimeo.com/studio ' },
      { mode: 'current', taxonomy: SEED },
    );
    expect(filled.portfolioLinks).toEqual(['https://vimeo.com/studio']);
    expect(CreateProducerProfileInput.safeParse(filled).success).toBe(true);
    const empty = buildCreateProducerProfile(VALID, { mode: 'current', taxonomy: SEED });
    expect(empty).not.toHaveProperty('portfolioLinks');
    expect(CreateProducerProfileInput.safeParse(empty).success).toBe(true);
  });

  it('is never sent to a set-2 server', () => {
    const legacy = buildCreateProducerProfile(
      { ...VALID, portfolioLink: 'https://vimeo.com/studio' },
      { mode: 'legacy', taxonomy: SEED },
    );
    expect(legacy).not.toHaveProperty('portfolioLinks');
    expect(CreateProducerProfileInput.safeParse(legacy).success).toBe(true);
  });

  it('refuses a link that gives out a phone number, under the portfolio field', () => {
    expect(
      producerProfileIssues({ ...VALID, portfolioLink: 'https://wa.me/201001234567' }, { contactPerson: true }),
    ).toEqual({ portfolioLink: 'producerWizard.errors.linkPhone' });
  });
});
