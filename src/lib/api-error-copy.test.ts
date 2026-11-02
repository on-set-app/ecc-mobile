import { apiErrorCopy, API_ERROR_COPY_KEYS } from './api-error-copy';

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

  it('never shows the validation pipe text, e.g. for a malformed id', () => {
    const err = new ApiError(400, 'VALIDATION_FAILED', 'Request validation failed');
    expect(apiErrorCopy(err, t, { lang: 'en', fallbackKey: 'x' })).toBe('t:x');
  });
});
