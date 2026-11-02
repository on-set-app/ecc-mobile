import { producerVerificationState } from './producer-verification-state';

describe('producerVerificationState', () => {
  it('is verified whenever the profile says so', () => {
    expect(producerVerificationState(true, [{ status: 'PENDING' }])).toBe('verified');
  });

  it('is pending when any request is waiting for review', () => {
    expect(
      producerVerificationState(false, [{ status: 'REJECTED' }, { status: 'PENDING' }]),
    ).toBe('pending');
  });

  it('is none with no requests or only finished ones', () => {
    expect(producerVerificationState(false, [])).toBe('none');
    expect(producerVerificationState(false, [{ status: 'REJECTED' }])).toBe('none');
  });
});
