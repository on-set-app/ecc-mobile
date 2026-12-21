import type { TokenPair } from '../shared/dto/auth';

import { mergeIncomingPair, pairWithPlan, parseStoredPair } from './stored-pair';

const GOOD = {
  accessToken: 'a.b.c',
  refreshToken: 'r',
  expiresIn: 900,
  user: { id: 'u1', role: 'TALENT', roleConfirmed: true, locale: 'en' },
};

describe('parseStoredPair', () => {
  test('reads a saved session', () => {
    expect(parseStoredPair(JSON.stringify(GOOD))?.user.id).toBe('u1');
  });

  test('keeps a session saved by an older version without newer fields', () => {
    const { expiresIn: _drop, ...older } = GOOD;
    expect(parseStoredPair(JSON.stringify(older))).not.toBeNull();
  });

  test('rejects an error body saved in place of a session', () => {
    expect(parseStoredPair(JSON.stringify({ code: 'OTP_TOO_MANY_ATTEMPTS', message: 'x' }))).toBeNull();
  });

  test('rejects a session with no user', () => {
    expect(parseStoredPair(JSON.stringify({ accessToken: 'a', refreshToken: 'r' }))).toBeNull();
  });

  test('rejects nothing, non-JSON and non-objects', () => {
    expect(parseStoredPair(null)).toBeNull();
    expect(parseStoredPair('{not json')).toBeNull();
    expect(parseStoredPair('"text"')).toBeNull();
  });
});

describe('mergeIncomingPair (a name saved only on this device)', () => {
  const pair = (id: string, fullName?: string | null, token = 'a') =>
    ({
      ...GOOD,
      accessToken: token,
      user: { ...GOOD.user, id, ...(fullName === undefined ? {} : { fullName }) },
    }) as TokenPair;

  test('same account, server sends null: keeps the stored name, takes the new tokens', () => {
    const merged = mergeIncomingPair(pair('u1', 'Mona Zaki'), pair('u1', null, 'new'));
    expect(merged.user.fullName).toBe('Mona Zaki');
    expect(merged.accessToken).toBe('new');
  });

  test('same account, server sends nothing or a blank: keeps the stored name too', () => {
    expect(mergeIncomingPair(pair('u1', 'Mona Zaki'), pair('u1')).user.fullName).toBe('Mona Zaki');
    expect(mergeIncomingPair(pair('u1', 'Mona Zaki'), pair('u1', ' ')).user.fullName).toBe('Mona Zaki');
  });

  test('the server sends a name: takes the server\'s', () => {
    expect(mergeIncomingPair(pair('u1', 'Mona Zaki'), pair('u1', 'Mona Z.')).user.fullName).toBe('Mona Z.');
  });

  test('another account, or nothing stored: the incoming pair as it is', () => {
    const incoming = pair('u2', null);
    expect(mergeIncomingPair(pair('u1', 'Mona Zaki'), incoming)).toBe(incoming);
    expect(mergeIncomingPair(null, incoming)).toBe(incoming);
  });

  test('nothing stored to keep: the incoming pair as it is', () => {
    const incoming = pair('u1', null);
    expect(mergeIncomingPair(pair('u1', null), incoming)).toBe(incoming);
  });
});

describe('pairWithPlan', () => {
  const pair = GOOD as unknown as TokenPair;

  test('records the plan and when it changed', () => {
    const next = pairWithPlan(pair, { plan: 'PRO', planChangedAt: '2026-12-21T10:00:00.000Z' });
    expect(next.user.plan).toBe('PRO');
    expect(next.user.planChangedAt).toBe('2026-12-21T10:00:00.000Z');
    expect(next.accessToken).toBe(pair.accessToken);
    expect(pair.user.plan).toBeUndefined();
  });

  test('answers the same pair when nothing changed, so nothing is saved', () => {
    const pro = pairWithPlan(pair, { plan: 'PRO', planChangedAt: null });
    expect(pairWithPlan(pro, { plan: 'PRO', planChangedAt: null })).toBe(pro);
  });
});

describe('mergeIncomingPair and the plan', () => {
  const stored = { ...GOOD, user: { ...GOOD.user, plan: 'PRO', planChangedAt: '2026-12-21T10:00:00.000Z' } } as TokenPair;

  test('keeps the stored plan when the server sends none', () => {
    const next = mergeIncomingPair(stored, { ...GOOD, accessToken: 'new' } as TokenPair);
    expect(next.accessToken).toBe('new');
    expect(next.user.plan).toBe('PRO');
    expect(next.user.planChangedAt).toBe('2026-12-21T10:00:00.000Z');
  });

  test('takes the server plan when it sends one, and never carries a plan to another account', () => {
    const incoming = { ...GOOD, user: { ...GOOD.user, plan: 'FREE', planChangedAt: null } } as TokenPair;
    expect(mergeIncomingPair(stored, incoming).user.plan).toBe('FREE');
    const other = { ...GOOD, user: { ...GOOD.user, id: 'u2' } } as TokenPair;
    expect(mergeIncomingPair(stored, other).user.plan).toBeUndefined();
  });
});
