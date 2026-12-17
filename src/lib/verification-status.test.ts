import type { VerificationView } from '../shared/dto/verification';
import {
  identityVerificationStatusKey,
  latestIdentityVerification,
  latestProducerIdentityVerification,
  watchIdentityVerification,
} from './verification-status';

const row = (extra: Partial<VerificationView> = {}): VerificationView => ({
  id: 'id-check', kind: 'NATIONAL_ID', provider: 'DIDIT', providerEnvironment: 'sandbox',
  providerStatus: 'Not Started', status: 'PENDING', createdAt: '2026-11-15T12:00:00.000Z',
  documentUrl: null, hasDocument: false, documentDeletedAt: null, note: null,
  reviewedAt: null, reviewedBy: null, expiresAt: null, rejectionReason: null, referenceNumber: null,
  ...extra,
});

it('does not show an older approval when the latest identity check is pending', () => {
  const latest = row({ id: 'new', kind: 'PASSPORT', createdAt: '2026-11-15T13:00:00.000Z' });
  expect(latestIdentityVerification([
    row({ status: 'APPROVED' }), latest,
    row({ kind: 'PORTFOLIO_URL', status: 'APPROVED', createdAt: '2026-11-15T14:00:00.000Z' }),
  ])).toBe(latest);
  expect(latestIdentityVerification([])).toBeNull();
});

it('a producer\'s identity check is the national ID only: a passport row counts as nothing', () => {
  const id = row({ status: 'APPROVED' });
  const passport = row({ id: 'pp', kind: 'PASSPORT', createdAt: '2026-11-15T13:00:00.000Z' });
  expect(latestProducerIdentityVerification([id, passport])).toBe(id);
  expect(latestProducerIdentityVerification([passport])).toBeNull();
  // The talent helper is unchanged: the newer passport row is the latest.
  expect(latestIdentityVerification([id, passport])).toBe(passport);
});

it('labels sandbox success separately from a real verified identity', () => {
  expect(identityVerificationStatusKey(row({ status: 'APPROVED' }))).toBe('testApproved');
  expect(identityVerificationStatusKey(row({ status: 'APPROVED', providerEnvironment: 'live' }))).toBe('approved');
  expect(identityVerificationStatusKey(row({ status: 'REJECTED' }))).toBe('rejected');
  expect(identityVerificationStatusKey(row({ providerStatus: 'In Review' }))).toBe('reviewing');
  expect(identityVerificationStatusKey(row())).toBe('pending');
});

describe('visible checklist status updates', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('shows a delayed server approval and then stops polling', async () => {
    const approved = row({ status: 'APPROVED', providerStatus: 'Approved' });
    const load = jest.fn().mockResolvedValueOnce(row()).mockResolvedValue(approved);
    const result = jest.fn();
    const stop = watchIdentityVerification(load, result, jest.fn());
    await jest.advanceTimersByTimeAsync(0);
    expect(result).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'PENDING' }));
    await jest.advanceTimersByTimeAsync(5_000);
    expect(result).toHaveBeenLastCalledWith(approved);
    await jest.advanceTimersByTimeAsync(60_000);
    expect(load).toHaveBeenCalledTimes(2);
    stop();
  });

  it('bounds pending checks so a stalled verification cannot create a request loop', async () => {
    const load = jest.fn().mockResolvedValue(row());
    const stop = watchIdentityVerification(load, jest.fn(), jest.fn());
    await jest.advanceTimersByTimeAsync(60_000);
    expect(load).toHaveBeenCalledTimes(4);
    stop();
  });

  it('does not poll a check awaiting manual review', async () => {
    const load = jest.fn().mockResolvedValue(row({ providerStatus: 'In Review' }));
    const stop = watchIdentityVerification(load, jest.fn(), jest.fn());
    await jest.advanceTimersByTimeAsync(60_000);
    expect(load).toHaveBeenCalledTimes(1);
    stop();
  });

  it('ignores a response after leaving the screen', async () => {
    let resolve!: (value: VerificationView) => void;
    const load = jest.fn(() => new Promise<VerificationView>((done) => { resolve = done; }));
    const result = jest.fn();
    const stop = watchIdentityVerification(load, result, jest.fn());
    stop();
    resolve(row({ status: 'APPROVED' }));
    await jest.advanceTimersByTimeAsync(60_000);
    expect(result).not.toHaveBeenCalled();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('surfaces a failed lookup without inventing a successful check', async () => {
    const load = jest.fn().mockRejectedValue(new Error('offline'));
    const result = jest.fn();
    const error = jest.fn();
    const stop = watchIdentityVerification(load, result, error);
    await jest.advanceTimersByTimeAsync(60_000);
    expect(result).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledTimes(1);
    stop();
  });
});
