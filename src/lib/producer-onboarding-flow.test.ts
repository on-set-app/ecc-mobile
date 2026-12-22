import {
  PRODUCER_GROUP_ORDER,
  editableProducerGroups,
  isCompanyTypeRequiredError,
  isProducerProfileExistsError,
  producerCreateMode,
} from './producer-onboarding-flow';

describe('the producer setup\'s create body', () => {
  it('the create switches to set 2 on a later 404, and never upgrades a settled set 2', () => {
    expect(producerCreateMode('current', 'unsupported')).toBe('legacy');
    expect(producerCreateMode(null, 'unsupported')).toBe('legacy');
    expect(producerCreateMode(null, 'unknown')).toBe('current');
    expect(producerCreateMode('current', 'supported')).toBe('current');
    expect(producerCreateMode('legacy', 'supported')).toBe('legacy');
  });

  it('recognises a set-2 server asking for companyType', () => {
    const refusal = (path: unknown[]) => ({
      code: 'VALIDATION_FAILED',
      params: { issues: [{ path, message: 'Required' }] },
    });
    expect(isCompanyTypeRequiredError(refusal(['companyType']))).toBe(true);
    expect(isCompanyTypeRequiredError(refusal(['companyName']))).toBe(false);
    expect(isCompanyTypeRequiredError({ code: 'PRODUCER_ACCOUNT_TYPE_INVALID' })).toBe(false);
    expect(isCompanyTypeRequiredError(null)).toBe(false);
  });

  it('offers the four groups, the independent professional last', () => {
    expect(PRODUCER_GROUP_ORDER).toEqual(['studio', 'brand', 'agency', 'freelance']);
  });
});

describe('editableProducerGroups (profile edit)', () => {
  it('a company can move between the company groups only', () => {
    expect(editableProducerGroups('COMPANY')).toEqual(['studio', 'brand', 'agency']);
  });

  it('an individual stays an independent professional', () => {
    expect(editableProducerGroups('INDIVIDUAL')).toEqual(['freelance']);
  });

  it('an old server that sends no entity type: every group, as before', () => {
    expect(editableProducerGroups(null)).toEqual(['studio', 'brand', 'agency', 'freelance']);
  });
});

describe('isProducerProfileExistsError', () => {
  it('reads the code of a retried create', () => {
    expect(isProducerProfileExistsError({ code: 'PRODUCER_PROFILE_EXISTS' })).toBe(true);
  });

  it.each([[{ code: 'VALIDATION_FAILED' }], [{}], [null], [undefined], ['PRODUCER_PROFILE_EXISTS'], [new Error('x')]])(
    'is false for %j',
    (err) => {
      expect(isProducerProfileExistsError(err)).toBe(false);
    },
  );
});
