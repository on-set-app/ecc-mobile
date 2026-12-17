import {
  IDENTITY_REQUIREMENT_ID,
  effectiveProducerRequirements,
  isRequirementRequired,
  producerRequirements,
  requiredProducerKinds,
} from './producer-requirements';
import { ProducerEntityTypeValues, VERIFICATION_TALENT_KINDS } from '../shared/enums';

describe('producer requirements: only the national ID is required', () => {
  it.each(ProducerEntityTypeValues)('%s: exactly one required need, and it is a national ID', (entityType) => {
    const required = producerRequirements(entityType).filter((r) => r.required);
    expect(required).toHaveLength(1);
    expect(required[0].kinds.some((kind) => kind === 'NATIONAL_ID' || kind === 'REPRESENTATIVE_ID')).toBe(true);
  });

  it.each(ProducerEntityTypeValues)('%s: the required need is listed first', (entityType) => {
    expect(producerRequirements(entityType)[0].required).toBe(true);
  });

  it('company: the representative\'s national ID; registry, tax ID, licence and credentials optional', () => {
    expect(requiredProducerKinds('COMPANY')).toEqual(['REPRESENTATIVE_ID']);
    expect(
      producerRequirements('COMPANY')
        .filter((r) => !r.required)
        .map((r) => r.id),
    ).toEqual(['COMMERCIAL_REGISTRY', 'TAX_ID', 'BUSINESS_LICENSE', 'AGENCY_CREDENTIALS']);
  });

  it('individual: their own ID, national ID first, a passport accepted in its place', () => {
    expect(producerRequirements('INDIVIDUAL')).toEqual([
      { id: IDENTITY_REQUIREMENT_ID, kinds: ['NATIONAL_ID', 'PASSPORT'], required: true },
    ]);
    expect(requiredProducerKinds('INDIVIDUAL')[0]).toBe('NATIONAL_ID');
  });

  it('no company document is required of an individual, no personal ID of a company', () => {
    const companyKinds = producerRequirements('COMPANY').flatMap((r) => r.kinds);
    expect(companyKinds.some((kind) => (VERIFICATION_TALENT_KINDS as readonly string[]).includes(kind))).toBe(false);
    const individualKinds = producerRequirements('INDIVIDUAL').flatMap((r) => r.kinds);
    expect(individualKinds.every((kind) => (VERIFICATION_TALENT_KINDS as readonly string[]).includes(kind))).toBe(
      true,
    );
  });
});

describe('isRequirementRequired', () => {
  const registry = producerRequirements('COMPANY').find((r) => r.id === 'COMMERCIAL_REGISTRY')!;
  const representative = producerRequirements('COMPANY').find((r) => r.id === 'REPRESENTATIVE_ID')!;
  const identity = producerRequirements('INDIVIDUAL')[0];

  it('an optional document stays optional while the server does not name it', () => {
    expect(isRequirementRequired(registry, [])).toBe(false);
    expect(isRequirementRequired(registry, ['REPRESENTATIVE_ID'])).toBe(false);
  });

  it('the server naming a kind in missingKinds makes it required', () => {
    expect(isRequirementRequired(registry, ['COMMERCIAL_REGISTRY'])).toBe(true);
  });

  it('the national ID is required whatever the server names', () => {
    expect(isRequirementRequired(representative, [])).toBe(true);
    expect(isRequirementRequired(identity, [])).toBe(true);
  });
});

describe('effectiveProducerRequirements', () => {
  it('a server on the same rule: only the national ID is required', () => {
    const reqs = effectiveProducerRequirements('COMPANY', ['REPRESENTATIVE_ID']);
    expect(reqs.filter((r) => r.required).map((r) => r.id)).toEqual(['REPRESENTATIVE_ID']);
  });

  it('a server still on the old rule: what it names is required, in the table\'s order', () => {
    const reqs = effectiveProducerRequirements('COMPANY', ['TAX_ID', 'COMMERCIAL_REGISTRY', 'REPRESENTATIVE_ID']);
    expect(reqs.map((r) => [r.id, r.required])).toEqual([
      ['REPRESENTATIVE_ID', true],
      ['COMMERCIAL_REGISTRY', true],
      ['TAX_ID', true],
      ['BUSINESS_LICENSE', false],
      ['AGENCY_CREDENTIALS', false],
    ]);
  });

  it('does not change the table itself', () => {
    effectiveProducerRequirements('COMPANY', ['TAX_ID']);
    expect(producerRequirements('COMPANY').find((r) => r.id === 'TAX_ID')?.required).toBe(false);
  });
});

describe('API list and local fallback agree on the new rule', () => {
  it('fallback (no API list): company needs only the representative ID', () => {
    const reqs = effectiveProducerRequirements('COMPANY', []);
    expect(reqs.filter((r) => r.required).map((r) => r.kinds)).toEqual([['REPRESENTATIVE_ID']]);
  });

  it('fallback (no API list): individual needs one ID, national ID or passport', () => {
    const reqs = effectiveProducerRequirements('INDIVIDUAL', []);
    expect(reqs.filter((r) => r.required).map((r) => r.kinds)).toEqual([['NATIONAL_ID', 'PASSPORT']]);
  });

  it('API list (new server): company names only the representative ID, no company paper is required', () => {
    const reqs = effectiveProducerRequirements('COMPANY', ['REPRESENTATIVE_ID']);
    for (const id of ['COMMERCIAL_REGISTRY', 'TAX_ID', 'BUSINESS_LICENSE', 'AGENCY_CREDENTIALS']) {
      expect(reqs.find((r) => r.id === id)?.required).toBe(false);
    }
  });

  it('API list (new server): individual names both ID kinds, still one need', () => {
    const reqs = effectiveProducerRequirements('INDIVIDUAL', ['NATIONAL_ID', 'PASSPORT']);
    expect(reqs).toEqual([{ id: IDENTITY_REQUIREMENT_ID, kinds: ['NATIONAL_ID', 'PASSPORT'], required: true }]);
  });
});
