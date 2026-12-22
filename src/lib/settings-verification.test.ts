import type { ProducerVerificationSummary } from './producer-verification';
import { settingsVerificationLineKey } from './settings-verification';
import { parseVerificationChecks } from './verification-checks';

const NOW = new Date('2026-12-13T09:00:00.000Z');

function summary(over: Partial<ProducerVerificationSummary> = {}): ProducerVerificationSummary {
  return { state: 'notSubmitted', approvedAt: null, expiresAt: null, missingKinds: [], unknownMissing: false, ...over };
}

function rows(...items: { kind: string; status: string }[]) {
  return parseVerificationChecks(
    items.map((item, index) => ({
      id: `v${index}`,
      createdAt: `2026-12-0${index + 1}T10:00:00.000Z`,
      rejectionReason: null,
      ...item,
    })),
  );
}

describe('settingsVerificationLineKey — producer', () => {
  it('follows the summary over the profile flag, as the Account tab does', () => {
    expect(
      settingsVerificationLineKey({
        audience: 'producer',
        rows: [],
        summary: summary({ state: 'inReview' }),
        verified: true,
        now: NOW,
      }),
    ).toBe('verification.status.states.inReview');
  });

  it('reads Verified for an approved summary and Not verified before anything is sent', () => {
    expect(
      settingsVerificationLineKey({ audience: 'producer', rows: [], summary: summary({ state: 'approved' }), verified: false, now: NOW }),
    ).toBe('settings.verified');
    expect(
      settingsVerificationLineKey({ audience: 'producer', rows: [], summary: summary(), verified: false, now: NOW }),
    ).toBe('settings.notVerified');
  });

  it('says an approval is about to run out, as the Account tab does', () => {
    expect(
      settingsVerificationLineKey({
        audience: 'producer',
        rows: [],
        summary: summary({ state: 'approved', expiresAt: '2026-12-20T09:00:00.000Z', missingKinds: ['TAX_ID'] }),
        verified: true,
        now: NOW,
      }),
    ).toBe('verification.row.expiresSoonValue');
  });

  it('without the summary route, falls back to the profile flag and the checks', () => {
    expect(
      settingsVerificationLineKey({ audience: 'producer', rows: [], summary: null, verified: true, now: NOW }),
    ).toBe('settings.verified');
    expect(
      settingsVerificationLineKey({
        audience: 'producer',
        rows: rows({ kind: 'COMMERCIAL_REGISTRY', status: 'REJECTED' }),
        summary: null,
        verified: false,
        now: NOW,
      }),
    ).toBe('verification.status.states.rejected');
  });
});

describe('settingsVerificationLineKey — talent', () => {
  it('reads the newest check', () => {
    expect(
      settingsVerificationLineKey({ audience: 'talent', rows: [], summary: null, verified: false, now: NOW }),
    ).toBe('settings.notVerified');
    expect(
      settingsVerificationLineKey({
        audience: 'talent',
        rows: rows({ kind: 'IDENTITY', status: 'PENDING' }),
        summary: null,
        verified: false,
        now: NOW,
      }),
    ).toBe('verification.status.states.inReview');
  });
});
