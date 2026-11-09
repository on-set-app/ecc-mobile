import {
  EMPTY_PRIMER_STATE,
  PRIMER_MAX_SHOWS,
  PRIMER_SNOOZE_DAYS,
  decidePushAction,
  isPrimerMoment,
  parsePrimerState,
  recordPrimerShown,
  type PrimerState,
} from './notification-primer';

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 10, 9, 12, 0, 0);

function decide(overrides: Partial<Parameters<typeof decidePushAction>[0]> = {}) {
  return decidePushAction({
    permission: { status: 'undetermined', canAskAgain: true },
    primer: EMPTY_PRIMER_STATE,
    atHome: true,
    now: NOW,
    ...overrides,
  });
}

describe('decidePushAction', () => {
  test('registers silently when permission is already granted, wherever the user is', () => {
    expect(decide({ permission: { status: 'granted', canAskAgain: true }, atHome: false })).toBe('register');
  });

  test('registers when granted even after the primer was used up', () => {
    const primer: PrimerState = { shows: PRIMER_MAX_SHOWS, lastShownAt: NOW };
    expect(decide({ permission: { status: 'granted', canAskAgain: true }, primer })).toBe('register');
  });

  test('never shows the primer once permission was denied', () => {
    expect(decide({ permission: { status: 'denied', canAskAgain: true } })).toBe('none');
  });

  test('never shows the primer when the OS will not ask again', () => {
    expect(decide({ permission: { status: 'undetermined', canAskAgain: false } })).toBe('none');
  });

  test('does nothing when the permission API is unavailable (Expo Go, web)', () => {
    expect(decide({ permission: null })).toBe('none');
  });

  test('shows the primer on first arrival at home when undetermined', () => {
    expect(decide()).toBe('show-primer');
  });

  test('waits until the user is on the home tab (not mid-onboarding)', () => {
    expect(decide({ atHome: false })).toBe('none');
  });

  test('does not show again inside the snooze window', () => {
    const primer: PrimerState = { shows: 1, lastShownAt: NOW - (PRIMER_SNOOZE_DAYS - 1) * DAY_MS };
    expect(decide({ primer })).toBe('none');
  });

  test('shows a second time once the snooze window has passed', () => {
    const primer: PrimerState = { shows: 1, lastShownAt: NOW - PRIMER_SNOOZE_DAYS * DAY_MS };
    expect(decide({ primer })).toBe('show-primer');
  });

  test('appears at most twice per install', () => {
    const primer: PrimerState = { shows: PRIMER_MAX_SHOWS, lastShownAt: NOW - 365 * DAY_MS };
    expect(decide({ primer })).toBe('none');
  });
});

describe('recordPrimerShown', () => {
  test('counts the show and stamps the time without mutating the input', () => {
    const before: PrimerState = { shows: 1, lastShownAt: 5 };
    const after = recordPrimerShown(before, NOW);
    expect(after).toEqual({ shows: 2, lastShownAt: NOW });
    expect(before).toEqual({ shows: 1, lastShownAt: 5 });
  });
});

describe('parsePrimerState', () => {
  test('reads a stored state', () => {
    expect(parsePrimerState(JSON.stringify({ shows: 1, lastShownAt: 42 }))).toEqual({
      shows: 1,
      lastShownAt: 42,
    });
  });

  test.each([null, '', 'not json', '{"shows":"x"}', '[]', '{"shows":-1,"lastShownAt":1}'])(
    'falls back to the empty state for %p',
    (raw) => {
      expect(parsePrimerState(raw)).toEqual(EMPTY_PRIMER_STATE);
    },
  );
});

describe('isPrimerMoment', () => {
  test.each(['/hub', '/projects', '/me'])('home tab %s is the moment', (path) => {
    expect(isPrimerMoment(path)).toBe(true);
  });

  test.each(['/', '/welcome', '/talent-onboarding', '/producer-onboarding', '/auth/verify', '/roles/abc', '/notification-primer'])(
    '%s is not',
    (path) => {
      expect(isPrimerMoment(path)).toBe(false);
    },
  );
});
