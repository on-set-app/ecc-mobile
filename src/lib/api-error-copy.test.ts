import {
  apiErrorAudienceFor,
  apiErrorCopy,
  API_ERROR_AUDIENCES,
  API_ERROR_CODE_COPY,
  API_ERROR_COPY_KEYS,
  API_ERROR_REASON_COPY,
  PRODUCER_API_ERROR_CODE_COPY,
  apiErrorReasonKey,
} from './api-error-copy';
import ar from '../i18n/locales/ar.json';
import en from '../i18n/locales/en.json';

jest.mock('./api', () => ({
  ApiError: class ApiError extends Error {
    status: number;
    code: string | undefined;
    params?: Record<string, unknown>;
    constructor(
      status: number,
      code: string | undefined,
      message: string,
      _detail?: string,
      params?: Record<string, unknown>,
    ) {
      super(message);
      this.status = status;
      this.code = code;
      this.params = params;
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

  it('says a refused tick (contract B5) needs an app update, for both sides', () => {
    for (const [code, key] of [
      ['CONSENT_KIND_NOT_ALLOWED', 'consents.errors.kindNotAllowed'],
      ['CONSENT_VERSION_UNKNOWN', 'consents.errors.versionUnknown'],
    ] as const) {
      const err = new ApiError(400, code, 'raw');
      expect(apiErrorCopy(err, t, { lang: 'en', fallbackKey: 'x' })).toBe(`t:${key}`);
      expect(apiErrorCopy(err, t, { lang: 'ar', fallbackKey: 'x', audience: API_ERROR_AUDIENCES.PRODUCER })).toBe(
        `t:${key}`,
      );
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

describe('talent profile phase codes', () => {
  const tWithParams = (key: string, options?: Record<string, unknown>) =>
    options ? `t:${key}:${JSON.stringify(options)}` : `t:${key}`;

  it.each([
    ['MEDIA_SLOT_FULL', 409, 'profile.gallery.errors.slotFull'],
    ['MEDIA_INTRO_INVALID_KIND', 400, 'profile.gallery.errors.introInvalidKind'],
    ['MEDIA_SHOT_TYPE_INVALID_KIND', 400, 'profile.gallery.errors.shotTypeInvalidKind'],
    ['SAVED_TALENT_LIMIT', 409, 'talentSaved.errors.limit'],
  ])('%s has its own line', (code, status, key) => {
    expect(API_ERROR_CODE_COPY[code]).toBe(key);
    const params = code === 'MEDIA_SLOT_FULL' ? { shotType: 'HEADSHOT', max: 1 } : undefined;
    expect(
      apiErrorCopy(new ApiError(status, code, 'English', undefined, params), t, { lang: 'en', fallbackKey: 'x' }),
    ).toBe(`t:${key}`);
  });

  it('a full slot says its max from the params', () => {
    const err = new ApiError(409, 'MEDIA_SLOT_FULL', 'Slot full', undefined, { shotType: 'DIGITALS', max: 4 });
    expect(apiErrorCopy(err, tWithParams, { lang: 'ar', fallbackKey: 'x' })).toBe(
      't:profile.gallery.errors.slotFull:{"max":4}',
    );
  });

  it('passes only the expected params, so i18next options cannot leak in', () => {
    const err = new ApiError(409, 'MEDIA_SLOT_FULL', 'Slot full', undefined, {
      max: 1,
      count: 5,
      context: 'male',
      lng: 'en',
      defaultValue: 'boom',
    });
    expect(apiErrorCopy(err, tWithParams, { lang: 'ar', fallbackKey: 'x' })).toBe(
      't:profile.gallery.errors.slotFull:{"max":1}',
    );
  });

  it.each([undefined, {}, { max: null }, { max: 'x'.repeat(0) }, { max: { nested: 1 } }])(
    'a full slot without a usable max uses the line without a number (%p)',
    (params) => {
      const err = new ApiError(409, 'MEDIA_SLOT_FULL', 'Slot full', undefined, params as Record<string, unknown>);
      expect(apiErrorCopy(err, tWithParams, { lang: 'ar', fallbackKey: 'x' })).toBe(
        't:profile.gallery.errors.slotFullNoMax',
      );
    },
  );

  it('codes without params never pass the server params to t', () => {
    const err = new ApiError(409, 'SAVED_TALENT_LIMIT', 'Limit', undefined, { count: 2 });
    expect(apiErrorCopy(err, tWithParams, { lang: 'ar', fallbackKey: 'x' })).toBe('t:talentSaved.errors.limit');
  });
});

describe('guardian-managed minors (B7) refusals', () => {
  const lookup = (dict: unknown, key: string): unknown =>
    key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], dict);

  it('says who the role is for, from params.reason, on each side', () => {
    const apply = new ApiError(403, 'APPLICATION_NOT_ALLOWED', 'Not allowed', undefined, { reason: 'ROLE_FOR_MINORS' });
    expect(apiErrorCopy(apply, t, { lang: 'en', fallbackKey: 'x' })).toBe('t:guardian.errors.roleForMinors');
    const offer = new ApiError(403, 'BOOKING_NOT_ALLOWED', 'Not allowed', undefined, { reason: 'ROLE_FOR_ADULTS' });
    expect(
      apiErrorCopy(offer, t, { lang: 'en', fallbackKey: 'x', audience: API_ERROR_AUDIENCES.PRODUCER }),
    ).toBe('t:guardian.errors.offerRoleForAdults');
  });

  it('leaves a reason it does not know to the code, and the code to the screen', () => {
    expect(apiErrorReasonKey({ code: 'APPLICATION_NOT_ALLOWED', params: { reason: 'PRODUCER_BLOCKED' } })).toBeNull();
    expect(apiErrorReasonKey({ code: 'APPLICATION_NOT_ALLOWED', params: { reason: 'toString' } })).toBeNull();
    expect(apiErrorReasonKey({ code: 'APPLICATION_NOT_ALLOWED' })).toBeNull();
  });

  it("says a child's consent waits for the guardian's ID check, in each side's words", () => {
    const err = new ApiError(403, 'TALENT_MINOR_CONSENT_REQUIRED', 'Consent required');
    expect(apiErrorCopy(err, t, { lang: 'en', fallbackKey: 'x' })).toBe('t:guardian.errors.consentRequired');
    expect(
      apiErrorCopy(err, t, { lang: 'en', fallbackKey: 'x', audience: API_ERROR_AUDIENCES.PRODUCER }),
    ).toBe('t:guardian.errors.offerConsentRequired');
  });

  it('has every line in English and Arabic', () => {
    const keys = [
      ...Object.values(API_ERROR_REASON_COPY).flatMap((byReason) => Object.values(byReason)),
      API_ERROR_CODE_COPY.TALENT_MINOR_CONSENT_REQUIRED,
      PRODUCER_API_ERROR_CODE_COPY.TALENT_MINOR_CONSENT_REQUIRED,
    ];
    for (const key of keys) {
      expect(typeof lookup(en, key)).toBe('string');
      expect(typeof lookup(ar, key)).toBe('string');
    }
  });
});

describe('editing and deleting a chat message', () => {
  const lookup = (dict: unknown, key: string): unknown =>
    key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], dict);

  it('says why an edit was refused, from the reason', () => {
    const expired = new ApiError(409, 'MESSAGE_EDIT_WINDOW_CLOSED', 'Closed', undefined, { reason: 'EXPIRED' });
    expect(apiErrorCopy(expired, t, { lang: 'en', fallbackKey: 'x' })).toBe('t:messaging.edit.errors.windowExpired');
    const hidden = new ApiError(409, 'MESSAGE_EDIT_WINDOW_CLOSED', 'Closed', undefined, { reason: 'MODERATED' });
    expect(apiErrorCopy(hidden, t, { lang: 'en', fallbackKey: 'x' })).toBe('t:messaging.edit.errors.moderated');
    const noReason = new ApiError(409, 'MESSAGE_EDIT_WINDOW_CLOSED', 'Closed');
    expect(apiErrorCopy(noReason, t, { lang: 'ar', fallbackKey: 'x' })).toBe('t:messaging.edit.errors.windowExpired');
  });

  it('gives each edit and delete code its own line, never the server text', () => {
    expect(apiErrorCopy(new ApiError(409, 'MESSAGE_DELETED', 'Deleted'), t, { lang: 'en', fallbackKey: 'x' })).toBe(
      't:messaging.edit.errors.deleted',
    );
    expect(apiErrorCopy(new ApiError(403, 'MESSAGE_NOT_YOURS', 'No'), t, { lang: 'en', fallbackKey: 'x' })).toBe(
      't:messaging.edit.errors.notYours',
    );
    expect(apiErrorCopy(new ApiError(404, 'MESSAGE_NOT_FOUND', 'No'), t, { lang: 'en', fallbackKey: 'x' })).toBe(
      't:messaging.edit.errors.notFound',
    );
  });

  it('has every line in English and Arabic', () => {
    const keys = [
      API_ERROR_CODE_COPY.MESSAGE_NOT_FOUND,
      API_ERROR_CODE_COPY.MESSAGE_NOT_YOURS,
      API_ERROR_CODE_COPY.MESSAGE_EDIT_WINDOW_CLOSED,
      API_ERROR_CODE_COPY.MESSAGE_DELETED,
      ...Object.values(API_ERROR_REASON_COPY.MESSAGE_EDIT_WINDOW_CLOSED ?? {}),
    ];
    for (const key of keys) {
      expect(typeof lookup(en, key)).toBe('string');
      expect(typeof lookup(ar, key)).toBe('string');
    }
  });
});
