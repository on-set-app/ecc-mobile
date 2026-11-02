import {
  CASTING_ACTION_ERROR_CODES,
  castingActionErrorKey,
  castingActionErrorMessage,
} from './casting-action-errors';

const t = (key: string) => `t:${key}`;

describe('castingActionErrorKey', () => {
  it('maps every new 409 code to its own key', () => {
    const keys = Object.values(CASTING_ACTION_ERROR_CODES).map((code) =>
      castingActionErrorKey({ code }),
    );
    expect(keys.every((k) => typeof k === 'string')).toBe(true);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('returns null for unknown or missing codes', () => {
    expect(castingActionErrorKey({ code: 'SOMETHING' })).toBeNull();
    expect(castingActionErrorKey({})).toBeNull();
    expect(castingActionErrorKey(null)).toBeNull();
  });
});

describe('castingActionErrorMessage', () => {
  it('uses the mapped sentence for a known code', () => {
    expect(castingActionErrorMessage({ code: 'BOOKING_ROLE_FULL' }, t, 'fallback')).toBe(
      't:bookings.errors.roleFull',
    );
  });

  it('falls back to the caller key, never the raw server text', () => {
    expect(
      castingActionErrorMessage(new Error('Role not open (raw)'), t, 'applications.errors.load'),
    ).toBe('t:applications.errors.load');
  });
});
