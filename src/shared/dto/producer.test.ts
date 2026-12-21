import {
  cleanProducerPlace,
  CreateProducerProfileInput,
  isHttpsUrlWithHost,
  PRODUCER_EDITABLE_SOCIAL_PLATFORMS,
  ProducerOwnView,
  UpdateProducerProfileInput,
} from './producer';
import { LINKEDIN_EDITABLE, SOCIAL_EDITABLE_PLATFORMS, SOCIAL_LINKS_MAX } from './talent';

const BASE = { companyName: 'Nile Pictures', governorate: 'Cairo', city: 'Zamalek' };

describe('CreateProducerProfileInput (round 4 set 3, contract §5.1)', () => {
  it('takes exactly one of companyType or accountGroup', () => {
    expect(CreateProducerProfileInput.safeParse({ ...BASE, companyType: 'studio' }).success).toBe(true);
    expect(CreateProducerProfileInput.safeParse({ ...BASE, accountGroup: 'AGENCY' }).success).toBe(true);
    expect(CreateProducerProfileInput.safeParse(BASE).success).toBe(false);
    expect(
      CreateProducerProfileInput.safeParse({ ...BASE, companyType: 'studio', accountGroup: 'AGENCY' }).success,
    ).toBe(false);
  });

  it('holds the contact person to 2..80 characters and about to 1000', () => {
    const ok = { ...BASE, accountGroup: 'AGENCY' as const };
    expect(CreateProducerProfileInput.safeParse({ ...ok, contactName: 'M' }).success).toBe(false);
    expect(CreateProducerProfileInput.safeParse({ ...ok, jobTitle: 'x'.repeat(81) }).success).toBe(false);
    expect(CreateProducerProfileInput.safeParse({ ...ok, about: 'x'.repeat(1001) }).success).toBe(false);
    expect(CreateProducerProfileInput.safeParse({ ...ok, accountTypeKey: 'x'.repeat(65) }).success).toBe(false);
  });

  it('takes LinkedIn but not WEBSITE among the social links', () => {
    const ok = { ...BASE, accountGroup: 'BRAND' as const };
    expect(
      CreateProducerProfileInput.safeParse({
        ...ok,
        socialLinks: [{ platform: 'LINKEDIN', url: 'https://www.linkedin.com/company/nile' }],
      }).success,
    ).toBe(true);
    expect(
      CreateProducerProfileInput.safeParse({
        ...ok,
        socialLinks: [{ platform: 'WEBSITE', url: 'https://nile.example' }],
      }).success,
    ).toBe(false);
  });
});

describe('UpdateProducerProfileInput', () => {
  it('lets null clear the contact person and about', () => {
    expect(UpdateProducerProfileInput.safeParse({ contactName: null, jobTitle: null, about: null }).success).toBe(true);
  });
});

describe('social platforms offered by the editors', () => {
  it('LinkedIn is editable (backend PR #21); the producer list has no WEBSITE row', () => {
    expect(LINKEDIN_EDITABLE).toBe(true);
    expect(SOCIAL_EDITABLE_PLATFORMS).toContain('LINKEDIN');
    expect(SOCIAL_LINKS_MAX).toBe(8);
    expect(PRODUCER_EDITABLE_SOCIAL_PLATFORMS).toContain('LINKEDIN');
    expect(PRODUCER_EDITABLE_SOCIAL_PLATFORMS).not.toContain('WEBSITE');
  });
});

describe('producer fields (UX phase B3b)', () => {
  it('holds the website to https with a host, taking http as https', () => {
    const parse = (website: unknown) => UpdateProducerProfileInput.safeParse({ website });
    expect(parse('https://studio.example').success).toBe(true);
    const upgraded = parse('  http://studio.example/reel ');
    expect(upgraded.success && upgraded.data.website).toBe('https://studio.example/reel');
    expect(parse('ftp://studio.example').success).toBe(false);
    expect(parse('https://localhost').success).toBe(false);
    expect(parse(`https://studio.example/${'x'.repeat(300)}`).success).toBe(false);
    expect(parse(null).success).toBe(true);
  });

  it('takes up to five portfolio links, drops repeats, and lets null clear them', () => {
    const links = (portfolioLinks: unknown) => UpdateProducerProfileInput.safeParse({ portfolioLinks });
    const deduped = links(['https://a.example', 'http://a.example', 'https://b.example']);
    expect(deduped.success && deduped.data.portfolioLinks).toEqual(['https://a.example', 'https://b.example']);
    expect(links(Array.from({ length: 6 }, (_, i) => `https://s${i}.example`)).success).toBe(false);
    expect(links(['not a link']).success).toBe(false);
    expect(links(null).success).toBe(true);
  });

  it('takes a known country code in any case and stores it upper case', () => {
    const parsed = UpdateProducerProfileInput.safeParse({ country: 'ae' });
    expect(parsed.success && parsed.data.country).toBe('AE');
    expect(UpdateProducerProfileInput.safeParse({ country: 'XX' }).success).toBe(false);
    expect(UpdateProducerProfileInput.safeParse({ country: null }).success).toBe(false);
  });

  it('reads an older server without the new keys', () => {
    expect(ProducerOwnView.safeParse(OWN_VIEW).success).toBe(true);
    expect(
      ProducerOwnView.safeParse({ ...OWN_VIEW, country: 'EG', portfolioLinks: [], phone: '+201001234567' }).success,
    ).toBe(true);
  });
});

const OWN_VIEW = {
  id: 'p1',
  companyName: 'Nile Studio',
  companyType: 'studio',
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
  city: 'Cairo',
  memberSince: '2026-01-01T00:00:00.000Z',
};

describe('isHttpsUrlWithHost', () => {
  it('takes the https scheme in any case, with a dotted host', () => {
    expect(isHttpsUrlWithHost('HTTPS://Studio.com')).toBe(true);
    expect(isHttpsUrlWithHost('https://studio.com')).toBe(true);
    expect(isHttpsUrlWithHost('https://vimeo.com/nile?x=1#top')).toBe(true);
    expect(isHttpsUrlWithHost('https://studio.com:8443/reel')).toBe(true);
    expect(isHttpsUrlWithHost('https://استوديو.مصر')).toBe(true);
  });

  it('refuses whitespace, userinfo, a host with no dot and other schemes', () => {
    expect(isHttpsUrlWithHost('https://my studio.com')).toBe(false);
    expect(isHttpsUrlWithHost('https://studio.com/a b')).toBe(false);
    expect(isHttpsUrlWithHost('https://user@studio.com')).toBe(false);
    expect(isHttpsUrlWithHost('https://user:pw@studio.com')).toBe(false);
    expect(isHttpsUrlWithHost('https://localhost')).toBe(false);
    expect(isHttpsUrlWithHost('https://.studio.com')).toBe(false);
    expect(isHttpsUrlWithHost('https://studio.')).toBe(false);
    expect(isHttpsUrlWithHost('http://studio.com')).toBe(false);
    expect(isHttpsUrlWithHost('ftp://studio.com')).toBe(false);
    expect(isHttpsUrlWithHost('studio.com')).toBe(false);
  });
});

describe('governorate and city by country (B3b)', () => {
  it('create: EG (the default) takes a listed governorate only', () => {
    expect(CreateProducerProfileInput.safeParse({ ...BASE, accountGroup: 'AGENCY' }).success).toBe(true);
    const abroadKey = CreateProducerProfileInput.safeParse({ ...BASE, accountGroup: 'AGENCY', governorate: 'Dubai' });
    expect(abroadKey.error?.issues.map((i) => i.path.join('.'))).toEqual(['governorate']);
    expect(
      CreateProducerProfileInput.safeParse({ ...BASE, accountGroup: 'AGENCY', country: 'ae', governorate: 'Dubai' })
        .success,
    ).toBe(true);
  });

  it('update: free text outside EG is 1 to 80 characters once cleaned', () => {
    expect(UpdateProducerProfileInput.safeParse({ country: 'AE', governorate: 'Dubai', city: 'Al Quoz' }).success).toBe(
      true,
    );
    const long = UpdateProducerProfileInput.safeParse({ country: 'AE', city: 'x'.repeat(81) });
    expect(long.error?.issues.map((i) => i.path.join('.'))).toEqual(['city']);
    const blank = UpdateProducerProfileInput.safeParse({ country: 'AE', governorate: '\u200f\u202e x'.slice(0, 2) });
    expect(blank.success).toBe(false);
  });

  it('update without a country leaves the rule to the server', () => {
    expect(UpdateProducerProfileInput.safeParse({ governorate: 'Dubai' }).success).toBe(true);
  });
});

describe('cleanProducerPlace', () => {
  it('strips every control and format character, then trims', () => {
    expect(cleanProducerPlace(' \u200eDubai\u2066\u00ad\u0007 ')).toBe('Dubai');
    expect(cleanProducerPlace('\u202e\u200b')).toBe('');
  });
});
