import {
  queueApplyIntent,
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
