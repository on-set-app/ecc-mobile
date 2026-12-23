import {
  queueApplyIntent,
  roleAfterFailedRefresh,
  roleApplyState,
  shouldStartApplyIntent,
  takeApplyIntent,
  type ApplyIntentInput,
} from './role-apply-gate';

const NOW = new Date('2026-12-16T10:00:00.000Z');
const open = { myApplicationStatus: null, shootEnd: null, applyDeadline: null };

describe('roleApplyState', () => {
  it('is open with nothing in the way', () => {
    expect(roleApplyState(open, NOW)).toBe('open');
    expect(roleApplyState({ ...open, applyDeadline: '2026-12-20T21:59:00.000Z' }, NOW)).toBe('open');
  });
  it('is open through the deadline day itself', () => {
    expect(roleApplyState({ ...open, applyDeadline: '2026-12-16T09:00:00.000Z' }, NOW)).toBe('open');
  });
  it('is applied before anything else', () => {
    expect(
      roleApplyState(
        { myApplicationStatus: 'SUBMITTED', shootEnd: '2020-01-01T00:00:00.000Z', applyDeadline: null },
        NOW,
      ),
    ).toBe('applied');
  });
  it('is ended once the shoot is over', () => {
    expect(roleApplyState({ ...open, shootEnd: '2026-12-01T00:00:00.000Z' }, NOW)).toBe('ended');
  });
  it('is deadlinePassed after the apply-by day', () => {
    expect(roleApplyState({ ...open, applyDeadline: '2026-12-14T12:00:00.000Z' }, NOW)).toBe(
      'deadlinePassed',
    );
  });
});

describe('roleApplyState: closed', () => {
  it('is closed once the role is closed, whatever its dates', () => {
    expect(roleApplyState({ ...open, closedAt: '2026-12-15T00:00:00.000Z' }, NOW)).toBe('closed');
    expect(
      roleApplyState({ ...open, closedAt: '2026-12-15T00:00:00.000Z', applyDeadline: '2026-12-30T00:00:00.000Z' }, NOW),
    ).toBe('closed');
  });
  it('still shows the application when the talent applied before it closed', () => {
    expect(
      roleApplyState({ ...open, myApplicationStatus: 'SUBMITTED', closedAt: '2026-12-15T00:00:00.000Z' }, NOW),
    ).toBe('applied');
  });
});

describe('roleAfterFailedRefresh', () => {
  const loaded = { id: 'r1', closedAt: null as string | null };
  const notFound = Object.assign(new Error('Role not found'), { status: 404, code: 'NOT_FOUND' });

  it('marks the role closed when the re-read answers 404', () => {
    expect(roleAfterFailedRefresh(loaded, notFound, NOW)).toEqual({ id: 'r1', closedAt: NOW.toISOString() });
  });
  it('keeps the loaded role on a network failure or a server error', () => {
    expect(roleAfterFailedRefresh(loaded, new TypeError('Network request failed'), NOW)).toBeNull();
    expect(roleAfterFailedRefresh(loaded, Object.assign(new Error('boom'), { status: 500 }), NOW)).toBeNull();
    expect(roleAfterFailedRefresh(loaded, undefined, NOW)).toBeNull();
  });
  it('leaves a role that is already closed as it is', () => {
    expect(roleAfterFailedRefresh({ id: 'r1', closedAt: '2026-12-01T00:00:00.000Z' }, notFound, NOW)).toBeNull();
  });
  it('takes Apply away once marked closed', () => {
    const closed = roleAfterFailedRefresh(loaded, notFound, NOW);
    expect(roleApplyState({ ...open, closedAt: closed?.closedAt }, NOW)).toBe('closed');
  });
});

describe('shouldStartApplyIntent', () => {
  const ready: ApplyIntentInput = {
    intent: 'apply',
    role: open,
    profileSettled: true,
    focused: true,
    handled: false,
    now: NOW,
  };
  it('starts once everything is in', () => {
    expect(shouldStartApplyIntent(ready)).toBe(true);
  });
  test.each([
    ['no intent', { intent: undefined }],
    ['another intent', { intent: 'view' }],
    ['already handled', { handled: true }],
    ['screen not focused', { focused: false }],
    ['profile still loading', { profileSettled: false }],
    ['role not loaded', { role: null }],
    ['already applied', { role: { ...open, myApplicationStatus: 'SUBMITTED' } }],
    ['deadline passed', { role: { ...open, applyDeadline: '2026-12-10T00:00:00.000Z' } }],
    ['shoot ended', { role: { ...open, shootEnd: '2026-12-01T00:00:00.000Z' } }],
    ['role closed', { role: { ...open, closedAt: '2026-12-15T00:00:00.000Z' } }],
  ] as const)('does not start: %s', (_label, over) => {
    expect(shouldStartApplyIntent({ ...ready, ...over })).toBe(false);
  });
});

describe('queued apply intents', () => {
  it('hands a queued intent to its role once', () => {
    queueApplyIntent('r1');
    expect(takeApplyIntent('r2')).toBe(false);
    expect(takeApplyIntent('r1')).toBe(true);
    expect(takeApplyIntent('r1')).toBe(false);
  });
});
