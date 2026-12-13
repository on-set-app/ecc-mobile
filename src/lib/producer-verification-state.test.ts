import type { ProducerVerificationSummary } from './producer-verification';
import { producerVerificationBanner, producerVerificationState } from './producer-verification-state';

function summary(over: Partial<ProducerVerificationSummary> = {}): ProducerVerificationSummary {
  return { state: 'notSubmitted', approvedAt: null, expiresAt: null, missingKinds: [], unknownMissing: false, ...over };
}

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

describe('producerVerificationBanner (Projects tab)', () => {
  const pendingRows = [{ status: 'PENDING' as const }];

  it('in review with every document sent: nothing to do but wait', () => {
    expect(
      producerVerificationBanner({ summary: summary({ state: 'inReview' }), verified: false, verifications: pendingRows }),
    ).toBe('pending');
  });

  it('a document in review while required ones are still missing: verify, not "no need to send again"', () => {
    expect(
      producerVerificationBanner({
        summary: summary({ state: 'notSubmitted', missingKinds: ['TAX_ID', 'REPRESENTATIVE_ID'] }),
        verified: false,
        verifications: pendingRows,
      }),
    ).toBe('none');
    expect(
      producerVerificationBanner({
        summary: summary({ state: 'inReview', missingKinds: ['TAX_ID'] }),
        verified: false,
        verifications: pendingRows,
      }),
    ).toBe('none');
    expect(
      producerVerificationBanner({
        summary: summary({ state: 'inReview', unknownMissing: true }),
        verified: false,
        verifications: pendingRows,
      }),
    ).toBe('none');
  });

  it.each([['notSubmitted'], ['rejected'], ['expired']] as const)('%s: verify', (state) => {
    expect(producerVerificationBanner({ summary: summary({ state }), verified: false, verifications: [] })).toBe('none');
  });

  it('approved: no banner, whatever the rows say', () => {
    expect(
      producerVerificationBanner({ summary: summary({ state: 'approved' }), verified: false, verifications: pendingRows }),
    ).toBe('verified');
  });

  it('the summary wins over the profile flag', () => {
    expect(producerVerificationBanner({ summary: summary({ state: 'expired' }), verified: true, verifications: [] })).toBe(
      'none',
    );
  });

  it('a state this build cannot read: no banner', () => {
    expect(producerVerificationBanner({ summary: summary({ state: 'unknown' }), verified: false, verifications: [] })).toBeNull();
  });

  describe('old server (no summary): the set-1 rules', () => {
    it('reads the profile flag and the rows', () => {
      expect(producerVerificationBanner({ summary: null, verified: false, verifications: pendingRows })).toBe('pending');
      expect(producerVerificationBanner({ summary: null, verified: false, verifications: [] })).toBe('none');
      expect(producerVerificationBanner({ summary: null, verified: true, verifications: [] })).toBe('verified');
    });

    it('without the rows, only a verified profile is known', () => {
      expect(producerVerificationBanner({ summary: null, verified: true, verifications: null })).toBe('verified');
      expect(producerVerificationBanner({ summary: null, verified: false, verifications: null })).toBeNull();
      expect(producerVerificationBanner({ summary: null, verified: null, verifications: pendingRows })).toBeNull();
    });
  });
});
