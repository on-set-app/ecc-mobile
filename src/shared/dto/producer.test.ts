import {
  CreateProducerProfileInput,
  PRODUCER_EDITABLE_SOCIAL_PLATFORMS,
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
