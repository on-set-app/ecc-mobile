import {
  apiErrorAudienceFor,
  apiErrorCopy,
  API_ERROR_AUDIENCES,
  API_ERROR_CODE_COPY,
  API_ERROR_COPY_KEYS,
  PRODUCER_API_ERROR_CODE_COPY,
} from './api-error-copy';

jest.mock('./api', () => ({
  ApiError: class ApiError extends Error {
    status: number;
    code: string | undefined;
    constructor(status: number, code: string | undefined, message: string) {
      super(message);
      this.status = status;
      this.code = code;
    }
  },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ApiError } = require('./api') as typeof import('./api');

const t = (key: string) => `t:${key}`;

describe('apiErrorCopy', () => {
  it('never shows the raw "Role not found" — a 404 gets localized copy', () => {
    const err = new ApiError(404, 'NOT_FOUND', 'Role not found');
    expect(apiErrorCopy(err, t, { lang: 'ar', fallbackKey: 'roles.errors.body' })).toBe(
      `t:${API_ERROR_COPY_KEYS.NOT_FOUND}`,
    );
    expect(apiErrorCopy(err, t, { lang: 'en', fallbackKey: 'roles.errors.body' })).toBe(
      `t:${API_ERROR_COPY_KEYS.NOT_FOUND}`,
    );
  });

  it('uses a screen-specific not-found line when given one', () => {
    const err = new ApiError(404, undefined, 'Thread not found');
    expect(
      apiErrorCopy(err, t, { lang: 'en', fallbackKey: 'x', notFoundKey: 'messaging.notFound' }),
    ).toBe('t:messaging.notFound');
  });

  it('never shows the raw "Internal server error"', () => {
    const err = new ApiError(500, 'INTERNAL', 'Internal server error');
    expect(apiErrorCopy(err, t, { lang: 'en', fallbackKey: 'x' })).toBe(
      `t:${API_ERROR_COPY_KEYS.SERVER}`,
    );
  });

  it('a network failure says to check the connection', () => {
    expect(apiErrorCopy(new TypeError('Failed to fetch'), t, { lang: 'ar', fallbackKey: 'x' })).toBe(
      `t:${API_ERROR_COPY_KEYS.NETWORK}`,
    );
  });

  it('keeps an English server message for English readers, and localizes for Arabic', () => {
    const err = new ApiError(400, 'VALIDATION', 'Note is too long');
    expect(apiErrorCopy(err, t, { lang: 'en', fallbackKey: 'x' })).toBe('Note is too long');
    expect(apiErrorCopy(err, t, { lang: 'ar', fallbackKey: 'x' })).toBe('t:x');
  });

  it('keeps a server message that is already Arabic', () => {
    const err = new ApiError(400, 'VALIDATION', 'الملاحظة طويلة');
    expect(apiErrorCopy(err, t, { lang: 'ar', fallbackKey: 'x' })).toBe('الملاحظة طويلة');
  });

  it('maps a known code to its own copy, whatever the status', () => {
    const err = new ApiError(409, 'ROLE_NOT_OPEN', 'Role is not open');
    expect(apiErrorCopy(err, t, { lang: 'en', fallbackKey: 'x' })).toBe(
      't:common.errors.codes.roleNotOpen',
    );
  });

  it('says a blocked booking is closed, in the same words to both sides', () => {
    const err = new ApiError(403, 'BOOKING_CLOSED', 'Booking is closed');
    for (const audience of [undefined, API_ERROR_AUDIENCES.PRODUCER]) {
      expect(apiErrorCopy(err, t, { lang: 'en', fallbackKey: 'x', audience })).toBe('t:bookings.errors.closed');
    }
  });

  it('says a blocked application is closed, neutrally, for the producer', () => {
    const err = new ApiError(403, 'APPLICATION_CLOSED', 'Application is closed');
    expect(
      apiErrorCopy(err, t, { lang: 'en', fallbackKey: 'x', audience: API_ERROR_AUDIENCES.PRODUCER }),
    ).toBe('t:applications.errors.closed');
  });

  it('tells a producer posting into a block-closed thread that it is closed', () => {
    const err = new ApiError(409, 'THREAD_CLOSED', 'Thread is closed');
    expect(
      apiErrorCopy(err, t, { lang: 'en', fallbackKey: 'x', audience: API_ERROR_AUDIENCES.PRODUCER }),
    ).toBe('t:messaging.lock.closed');
  });

  it('says the same on the applicant screen when a block refuses a new offer', () => {
    const err = new ApiError(403, 'BOOKING_CLOSED', 'Booking is closed');
    expect(
      apiErrorCopy(err, t, {
        lang: 'ar',
        fallbackKey: 'bookings.errors.issueFailed',
        audience: API_ERROR_AUDIENCES.PRODUCER,
      }),
    ).toBe('t:bookings.errors.closed');
  });

  it('never shows the validation pipe text, e.g. for a malformed id', () => {
    const err = new ApiError(400, 'VALIDATION_FAILED', 'Request validation failed');
    expect(apiErrorCopy(err, t, { lang: 'en', fallbackKey: 'x' })).toBe('t:x');
  });

  it('words a known code for the producer when asked', () => {
    const err = new ApiError(409, 'BOOKING_ROLE_FULL', 'Role is full');
    expect(
      apiErrorCopy(err, t, { lang: 'en', fallbackKey: 'x', audience: API_ERROR_AUDIENCES.PRODUCER }),
    ).toBe('t:bookings.errors.roleFull');
    expect(apiErrorCopy(err, t, { lang: 'en', fallbackKey: 'x' })).toBe(
      't:common.errors.codes.roleFull',
    );
  });

  it('falls back to the shared line for a code without producer wording', () => {
    const err = new ApiError(403, 'ACCOUNT_SUSPENDED', 'Suspended');
    expect(
      apiErrorCopy(err, t, { lang: 'en', fallbackKey: 'x', audience: API_ERROR_AUDIENCES.PRODUCER }),
    ).toBe('t:common.errors.codes.accountSuspended');
  });

  it('maps the producer-only 409 codes for everyone', () => {
    for (const code of ['APPLICATION_INVALID_TRANSITION', 'BOOKING_ACTIVE_CONFLICT']) {
      const err = new ApiError(409, code, 'raw');
      expect(apiErrorCopy(err, t, { lang: 'ar', fallbackKey: 'x' })).toBe(
        `t:${API_ERROR_CODE_COPY[code]}`,
      );
    }
  });

  it('maps the three project-type codes (round 4 set 3) to their own copy', () => {
    for (const [code, key] of [
      ['PROJECT_TYPE_INVALID', 'projects.typePicker.errors.invalid'],
      ['PROJECT_TYPE_DUPLICATE', 'projects.typePicker.errors.duplicate'],
      ['PROJECT_TYPE_STALE_ORDER', 'projects.typePicker.errors.staleOrder'],
    ] as const) {
      expect(apiErrorCopy(new ApiError(409, code, 'raw'), t, { lang: 'ar', fallbackKey: 'x' })).toBe(`t:${key}`);
    }
  });

  it('gives each producer-worded code its own key', () => {
    const keys = Object.values(PRODUCER_API_ERROR_CODE_COPY);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('picks the producer audience from the signed-in role only', () => {
    expect(apiErrorAudienceFor('PRODUCER')).toBe(API_ERROR_AUDIENCES.PRODUCER);
    expect(apiErrorAudienceFor('TALENT')).toBeUndefined();
    expect(apiErrorAudienceFor(undefined)).toBeUndefined();
  });
});
