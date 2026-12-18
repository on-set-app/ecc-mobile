import { APPLICATION_ERROR_CODES, isApplicationClosedError } from './application-error-codes';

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
