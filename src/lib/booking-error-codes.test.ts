import {
  BOOKING_ERROR_CODES,
  isBookingClosedError,
  parseCompleteTooEarly,
  talentShootStepRefusal,
} from './booking-error-codes';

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

describe('talentShootStepRefusal', () => {
  it('reads too early with the date the server named', () => {
    expect(
      talentShootStepRefusal({
        status: 409,
        code: BOOKING_ERROR_CODES.InvalidTransition,
        params: { shootEnd: '2026-12-24T00:00:00.000Z' },
      }),
    ).toEqual({ kind: 'tooEarly', shootEnd: '2026-12-24T00:00:00.000Z' });
  });

  it('reads any other invalid transition as a changed booking', () => {
    expect(talentShootStepRefusal({ status: 409, code: BOOKING_ERROR_CODES.InvalidTransition })).toEqual({
      kind: 'changed',
    });
  });

  it('reads a block and a missing booking', () => {
    expect(talentShootStepRefusal({ status: 403, code: BOOKING_ERROR_CODES.Closed })).toEqual({ kind: 'closed' });
    expect(talentShootStepRefusal({ status: 404, code: 'NOT_FOUND' })).toEqual({ kind: 'gone' });
  });

  it('leaves everything else to the generic copy', () => {
    expect(talentShootStepRefusal({ status: 500, code: 'INTERNAL' })).toBeNull();
    expect(talentShootStepRefusal(new Error('offline'))).toBeNull();
    expect(talentShootStepRefusal(null)).toBeNull();
  });
});
