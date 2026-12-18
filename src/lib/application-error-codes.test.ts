import {
  APPLICATION_ERROR_CODES,
  APPLICATION_NOT_ALLOWED_REASONS,
  isApplicationClosedError,
  isApplyProducerBlockedError,
} from './application-error-codes';

describe('isApplicationClosedError', () => {
  it('spots the refusal a block causes on the producer’s side', () => {
    expect(isApplicationClosedError({ status: 403, code: APPLICATION_ERROR_CODES.Closed })).toBe(true);
  });

  it.each([null, undefined, 'APPLICATION_CLOSED', {}, { code: 'BOOKING_CLOSED' }, { code: 'ROLE_NOT_OPEN' }])(
    'ignores %p',
    (value) => {
      expect(isApplicationClosedError(value)).toBe(false);
    },
  );
});

describe('isApplyProducerBlockedError', () => {
  it('spots the talent applying to a producer they blocked', () => {
    expect(
      isApplyProducerBlockedError({
        status: 403,
        code: APPLICATION_ERROR_CODES.NotAllowed,
        params: { reason: APPLICATION_NOT_ALLOWED_REASONS.ProducerBlocked },
      }),
    ).toBe(true);
  });

  it.each([
    null,
    undefined,
    {},
    // Other NotAllowed answers carry no reason: the generic copy stays.
    { code: APPLICATION_ERROR_CODES.NotAllowed },
    { code: APPLICATION_ERROR_CODES.NotAllowed, params: null },
    { code: APPLICATION_ERROR_CODES.NotAllowed, params: { reason: 'SOMETHING_ELSE' } },
    { code: APPLICATION_ERROR_CODES.RoleNotOpen, params: { reason: 'PRODUCER_BLOCKED' } },
  ])('ignores %p', (value) => {
    expect(isApplyProducerBlockedError(value)).toBe(false);
  });
});
