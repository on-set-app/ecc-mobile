import { BOOKING_ERROR_CODES, isBookingClosedError, parseCompleteTooEarly } from './booking-error-codes';

describe('parseCompleteTooEarly', () => {
  it('returns the shoot end date the server named', () => {
    expect(
      parseCompleteTooEarly({
        code: BOOKING_ERROR_CODES.InvalidTransition,
        params: { shootEnd: '2026-11-20T00:00:00.000Z' },
      }),
    ).toBe('2026-11-20T00:00:00.000Z');
  });

  it('ignores an invalid transition that carries no date', () => {
    // Completing a declined booking, or completing twice, is the SAME code.
    // Without a date there is nothing actionable to say, so the caller falls
    // back to the generic message rather than printing "on undefined".
    expect(parseCompleteTooEarly({ code: BOOKING_ERROR_CODES.InvalidTransition })).toBeNull();
    expect(
      parseCompleteTooEarly({
        code: BOOKING_ERROR_CODES.InvalidTransition,
        params: { shootEnd: '' },
      }),
    ).toBeNull();
    expect(
      parseCompleteTooEarly({
        code: BOOKING_ERROR_CODES.InvalidTransition,
        params: { shootEnd: 1763596800000 },
      }),
    ).toBeNull();
  });

  it('ignores every other refusal', () => {
    expect(
      parseCompleteTooEarly({
        code: BOOKING_ERROR_CODES.NotAllowed,
        params: { shootEnd: '2026-11-20T00:00:00.000Z' },
      }),
    ).toBeNull();
  });

  it('survives anything that is not a coded error', () => {
    expect(parseCompleteTooEarly(null)).toBeNull();
    expect(parseCompleteTooEarly(undefined)).toBeNull();
    expect(parseCompleteTooEarly(new Error('network'))).toBeNull();
    expect(parseCompleteTooEarly('BOOKING_INVALID_TRANSITION')).toBeNull();
  });
});

describe('isBookingClosedError', () => {
  it('spots the refusal a block causes', () => {
    expect(isBookingClosedError({ code: BOOKING_ERROR_CODES.Closed, status: 403 })).toBe(true);
  });

  it.each([null, undefined, 'BOOKING_CLOSED', {}, { code: BOOKING_ERROR_CODES.InvalidTransition }])(
    'ignores %p',
    (value) => {
      expect(isBookingClosedError(value)).toBe(false);
    },
  );
});
