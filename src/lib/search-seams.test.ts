import {
  ROLE_SEARCH_CAPS_ALL,
  ROLE_SEARCH_CAPS_TODAY,
  TALENT_SEARCH_CAPS_ALL,
  TALENT_SEARCH_CAPS_TODAY,
  roleCapsFor,
  seamsOverride,
  supportFromProbe,
  talentCapsFor,
  type CountProbeResult,
} from './search-seams';

describe('the count probe decides which server this is', () => {
  const answered = (status: number): CountProbeResult => ({ kind: 'answered', status });

  test('only a 404 means an older server', () => {
    expect(supportFromProbe(answered(404))).toBe('older');
  });

  test.each([200, 400, 401, 403, 429, 500, 502, 503])('%i keeps the plan', (status) => {
    expect(supportFromProbe(answered(status))).toBe('plan');
  });

  test('no connection keeps the plan', () => {
    expect(supportFromProbe({ kind: 'offline' })).toBe('plan');
  });
});

describe('caps for each answer, talent and roles alike', () => {
  test('the plan: every switch on', () => {
    expect(talentCapsFor('plan')).toEqual(TALENT_SEARCH_CAPS_ALL);
    expect(roleCapsFor('plan')).toEqual(ROLE_SEARCH_CAPS_ALL);
    expect(Object.values(TALENT_SEARCH_CAPS_ALL).every(Boolean)).toBe(true);
  });

  test('older, or not answered yet: every new row hidden', () => {
    for (const support of ['older', 'unknown'] as const) {
      expect(talentCapsFor(support)).toEqual(TALENT_SEARCH_CAPS_TODAY);
      expect(roleCapsFor(support)).toEqual(ROLE_SEARCH_CAPS_TODAY);
    }
    expect(Object.values(TALENT_SEARCH_CAPS_TODAY).some(Boolean)).toBe(false);
    expect(Object.values(ROLE_SEARCH_CAPS_TODAY).some(Boolean)).toBe(false);
  });
});

describe('the development override', () => {
  test('=0 forces off, =1 forces on, anything else probes', () => {
    expect(seamsOverride('0')).toBe('older');
    expect(seamsOverride('1')).toBe('plan');
    expect(seamsOverride(undefined)).toBeNull();
    expect(seamsOverride('yes')).toBeNull();
  });
});
