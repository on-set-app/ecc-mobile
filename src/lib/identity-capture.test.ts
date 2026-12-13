import {
  checklistActionParam,
  identityCaptureControls,
  identitySessionFailure,
  producerIdentityRoute,
  type IdentityCaptureInput,
} from './identity-capture';

function input(over: Partial<IdentityCaptureInput> = {}): IdentityCaptureInput {
  return {
    audience: 'producer',
    latest: null,
    refused: false,
    unavailable: false,
    action: null,
    ...over,
  };
}

const APPROVED = { status: 'APPROVED', provider: 'DIDIT', providerStatus: 'Approved' };
const IN_PROGRESS = { status: 'PENDING', provider: 'DIDIT', providerStatus: 'In Progress' };
const IN_REVIEW = { status: 'PENDING', provider: 'DIDIT', providerStatus: 'In Review' };
const REJECTED = { status: 'REJECTED', provider: 'DIDIT', providerStatus: 'Declined' };

describe('checklistActionParam', () => {
  it.each([['add'], ['resubmit'], ['renew']] as const)('reads %s', (value) => {
    expect(checklistActionParam(value)).toBe(value);
    expect(checklistActionParam([value, 'add'])).toBe(value);
  });

  it.each([[undefined], [''], ['start'], ['RENEW']])('is null for %j', (value) => {
    expect(checklistActionParam(value)).toBeNull();
  });
});

describe('identityCaptureControls', () => {
  it('nothing filed: Start', () => {
    expect(identityCaptureControls(input())).toEqual({ start: 'start', offerUpload: false });
    expect(identityCaptureControls(input({ audience: 'talent' }))).toEqual({ start: 'start', offerUpload: false });
  });

  it('a capture never finished: Continue', () => {
    expect(identityCaptureControls(input({ latest: IN_PROGRESS })).start).toBe('resume');
  });

  it('waiting for a reviewer: nothing to start, nothing to upload', () => {
    expect(identityCaptureControls(input({ latest: IN_REVIEW, action: 'renew', refused: true }))).toEqual({
      start: null,
      offerUpload: false,
    });
  });

  it('rejected: Start again', () => {
    expect(identityCaptureControls(input({ latest: REJECTED, action: 'resubmit' })).start).toBe('start');
  });

  it('approved, opened with no checklist action: nothing to start', () => {
    expect(identityCaptureControls(input({ latest: APPROVED }))).toEqual({ start: null, offerUpload: false });
    expect(identityCaptureControls(input({ latest: APPROVED, refused: true, unavailable: true }))).toEqual({
      start: null,
      offerUpload: false,
    });
  });

  it.each([['renew'], ['add'], ['resubmit']] as const)(
    'approved, opened by the checklist to %s: Start over the approved identity',
    (action) => {
      expect(identityCaptureControls(input({ latest: APPROVED, action }))).toEqual({
        start: 'start',
        offerUpload: false,
      });
    },
  );

  it('approved, renewing, and the capture cannot run: Upload your ID instead', () => {
    expect(identityCaptureControls(input({ latest: APPROVED, action: 'renew', refused: true }))).toEqual({
      start: null,
      offerUpload: true,
    });
    expect(identityCaptureControls(input({ latest: APPROVED, action: 'renew', unavailable: true }))).toEqual({
      start: null,
      offerUpload: true,
    });
  });

  it('a producer whose capture cannot run gets the upload form', () => {
    expect(identityCaptureControls(input({ refused: true }))).toEqual({ start: null, offerUpload: true });
    expect(identityCaptureControls(input({ unavailable: true }))).toEqual({ start: null, offerUpload: true });
  });

  it('a talent is never offered the upload form, and never starts over an approval', () => {
    expect(identityCaptureControls(input({ audience: 'talent', unavailable: true }))).toEqual({
      start: 'start',
      offerUpload: false,
    });
    expect(identityCaptureControls(input({ audience: 'talent', latest: APPROVED, action: 'renew' }))).toEqual({
      start: null,
      offerUpload: false,
    });
  });
});

describe('identitySessionFailure', () => {
  it('a 409 with no code this build reads is the refusal: upload instead', () => {
    expect(identitySessionFailure('producer', { status: 409 })).toEqual({ type: 'refused' });
    expect(identitySessionFailure('producer', { status: 409, code: 'IDENTITY_PROVIDER_SANDBOX' })).toEqual({
      type: 'refused',
    });
  });

  it('already approved is said as that, with the day it can be renewed', () => {
    expect(
      identitySessionFailure('producer', {
        status: 409,
        code: 'VERIFICATION_ALREADY_APPROVED',
        params: { renewableFrom: '2027-01-05' },
      }),
    ).toEqual({ type: 'message', key: 'verifyProducer.errors.alreadyApprovedFrom', date: '2027-01-05' });
    expect(identitySessionFailure('producer', { status: 409, code: 'VERIFICATION_ALREADY_APPROVED' })).toEqual({
      type: 'message',
      key: 'verifyProducer.errors.alreadyApproved',
    });
  });

  it('already in review is said as that, not as "not available"', () => {
    expect(identitySessionFailure('producer', { status: 409, code: 'VERIFICATION_PENDING_EXISTS' })).toEqual({
      type: 'message',
      key: 'verifyProducer.errors.pending',
    });
  });

  it('anything else is left to the caller', () => {
    expect(identitySessionFailure('producer', { status: 500 })).toBeNull();
    expect(identitySessionFailure('producer', null)).toBeNull();
  });

  it('a talent is unchanged: the caller shows the server message', () => {
    expect(identitySessionFailure('talent', { status: 409 })).toBeNull();
    expect(identitySessionFailure('talent', { status: 409, code: 'VERIFICATION_PENDING_EXISTS' })).toBeNull();
  });
});

describe('producerIdentityRoute', () => {
  it('an individual captures their ID here', () => {
    expect(producerIdentityRoute({ companyType: 'freelance', entityType: 'INDIVIDUAL' })).toBe('capture');
    expect(producerIdentityRoute({ companyType: 'freelance' })).toBe('capture');
  });

  it('a company has no personal ID to capture: the status page', () => {
    expect(producerIdentityRoute({ companyType: 'studio', entityType: 'COMPANY' })).toBe('status');
    expect(producerIdentityRoute({ companyType: 'agency' })).toBe('status');
  });

  it('a profile that could not be read does not lock the screen: the server stays the judge', () => {
    expect(producerIdentityRoute(null)).toBe('capture');
  });
});
