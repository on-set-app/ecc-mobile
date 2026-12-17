import {
  IDENTITY_REQUIREMENT_ID,
  effectiveProducerRequirements,
  isRequirementRequired,
  producerRequirements,
  unfileableMissingKinds,
} from './producer-requirements';
import { producerKindsFor } from './producer-verification';
import { ProducerEntityTypeValues } from '../shared/enums';

const COMPANY_FILEABLE = producerKindsFor('COMPANY');
const INDIVIDUAL_FILEABLE = producerKindsFor('INDIVIDUAL');

describe('producer requirements: national ID only', () => {
  it.each(ProducerEntityTypeValues)('%s: exactly one required need, listed first', (entityType) => {
    const reqs = producerRequirements(entityType);
    expect(reqs.filter((r) => r.required)).toHaveLength(1);
    expect(reqs[0].required).toBe(true);
  });

  it('company: the representative\'s national ID; registry, tax ID, licence and credentials optional', () => {
    expect(producerRequirements('COMPANY')).toEqual([
      { id: 'REPRESENTATIVE_ID', kinds: ['REPRESENTATIVE_ID'], required: true },
      { id: 'COMMERCIAL_REGISTRY', kinds: ['COMMERCIAL_REGISTRY'], required: false },
      { id: 'TAX_ID', kinds: ['TAX_ID'], required: false },
      { id: 'BUSINESS_LICENSE', kinds: ['BUSINESS_LICENSE'], required: false },
      { id: 'AGENCY_CREDENTIALS', kinds: ['AGENCY_CREDENTIALS'], required: false },
    ]);
  });

  it('individual: their own national ID, a passport no longer counts', () => {
    expect(producerRequirements('INDIVIDUAL')).toEqual([
      { id: IDENTITY_REQUIREMENT_ID, kinds: ['NATIONAL_ID'], required: true },
    ]);
  });

  it('a passport is not something a producer account can file', () => {
    expect(COMPANY_FILEABLE).not.toContain('PASSPORT');
    expect(INDIVIDUAL_FILEABLE).not.toContain('PASSPORT');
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
  const flags = (reqs: { id: string; required: boolean }[]) => reqs.map((r) => [r.id, r.required]);

  it('fallback (the server names nothing): company needs only the representative ID', () => {
    expect(flags(effectiveProducerRequirements('COMPANY', [], COMPANY_FILEABLE))).toEqual([
      ['REPRESENTATIVE_ID', true],
      ['COMMERCIAL_REGISTRY', false],
      ['TAX_ID', false],
      ['BUSINESS_LICENSE', false],
      ['AGENCY_CREDENTIALS', false],
    ]);
  });

  it('fallback (the server names nothing): individual needs only the national ID', () => {
    expect(effectiveProducerRequirements('INDIVIDUAL', [], INDIVIDUAL_FILEABLE)).toEqual([
      { id: IDENTITY_REQUIREMENT_ID, kinds: ['NATIONAL_ID'], required: true },
    ]);
  });

  it('a server on the new rule: no company paper is required', () => {
    expect(flags(effectiveProducerRequirements('COMPANY', ['REPRESENTATIVE_ID'], COMPANY_FILEABLE))).toEqual([
      ['REPRESENTATIVE_ID', true],
      ['COMMERCIAL_REGISTRY', false],
      ['TAX_ID', false],
      ['BUSINESS_LICENSE', false],
      ['AGENCY_CREDENTIALS', false],
    ]);
  });

  it('a server still on the old rule: what it names is required, in the table\'s order', () => {
    const reqs = effectiveProducerRequirements(
      'COMPANY',
      ['TAX_ID', 'COMMERCIAL_REGISTRY', 'REPRESENTATIVE_ID'],
      COMPANY_FILEABLE,
    );
    expect(flags(reqs)).toEqual([
      ['REPRESENTATIVE_ID', true],
      ['COMMERCIAL_REGISTRY', true],
      ['TAX_ID', true],
      ['BUSINESS_LICENSE', false],
      ['AGENCY_CREDENTIALS', false],
    ]);
  });

  it('an older server naming "national ID or passport": one need, the national ID; the passport is not offered', () => {
    expect(effectiveProducerRequirements('INDIVIDUAL', ['NATIONAL_ID', 'PASSPORT'], INDIVIDUAL_FILEABLE)).toEqual([
      { id: IDENTITY_REQUIREMENT_ID, kinds: ['NATIONAL_ID'], required: true },
    ]);
  });

  it('a named kind the table does not list is a required need of its own, after the table', () => {
    expect(flags(effectiveProducerRequirements('COMPANY', ['FILM_SYNDICATE', 'FILM_SYNDICATE'], COMPANY_FILEABLE))).toEqual([
      ['REPRESENTATIVE_ID', true],
      ['COMMERCIAL_REGISTRY', false],
      ['TAX_ID', false],
      ['BUSINESS_LICENSE', false],
      ['AGENCY_CREDENTIALS', false],
      ['FILM_SYNDICATE', true],
    ]);
  });

  it('does not change the table itself', () => {
    effectiveProducerRequirements('COMPANY', ['TAX_ID'], COMPANY_FILEABLE);
    expect(producerRequirements('COMPANY').find((r) => r.id === 'TAX_ID')?.required).toBe(false);
  });
});

describe('unfileableMissingKinds', () => {
  it('names what the server asks for that the account cannot file, once each', () => {
    expect(unfileableMissingKinds(['NATIONAL_ID', 'PASSPORT', 'PASSPORT'], INDIVIDUAL_FILEABLE)).toEqual(['PASSPORT']);
    expect(unfileableMissingKinds(['TAX_ID'], INDIVIDUAL_FILEABLE)).toEqual(['TAX_ID']);
    expect(unfileableMissingKinds(['REPRESENTATIVE_ID', 'TAX_ID'], COMPANY_FILEABLE)).toEqual([]);
  });
});
