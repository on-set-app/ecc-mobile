import { CreateReportInput, REPORT_GOOD_FAITH_CONSENT } from '../shared/dto/report';
import { CreateSupportRequestInputSchema } from '../shared/dto/support';

import { ApiError } from './api';
import {
  CONCERN_REASONS,
  CONCERN_REPORT_REASONS,
  SUPPORT_EMAIL,
  concernProblems,
  generalReportInput,
  isGeneralReportUnsupported,
  isRouteMissing,
  refusalOf,
  refusedField,
  retryWait,
  submitGeneralConcern,
  submitSupportRequest,
  supportMailUrl,
  supportRequestInput,
  supportRequestProblems,
  withoutLoneSurrogates,
  type SubmitDeps,
} from './support-requests';

// ./api reaches for expo-constants at import time; only its error class is needed.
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

function apiError(status: number, code?: string, params?: Record<string, unknown>): ApiError {
  return new ApiError(status, code, 'refused', undefined, params);
}

function decodedQuery(url: string): string[] {
  return url
    .split('?')[1]!
    .split('&')
    .map((pair) => decodeURIComponent(pair.split('=')[1]!));
}

function deps(overrides: Partial<SubmitDeps> = {}): jest.Mocked<SubmitDeps> {
  return {
    sendSupportRequest: jest.fn().mockResolvedValue({ id: 's1' }),
    sendReport: jest.fn().mockResolvedValue({ id: 'r1' }),
    openMailApp: jest.fn().mockResolvedValue(true),
    ...overrides,
  } as jest.Mocked<SubmitDeps>;
}

const REQUEST = { subject: 'Cannot upload my reel', message: 'The upload stops at 90%.' };
const CONCERN = {
  reason: 'suspiciousCasting',
  details: 'A casting call asked me to pay for a slot.',
  reasonLabel: 'Suspicious casting',
  subjectPrefix: 'Report a concern',
} as const;

describe('supportMailUrl', () => {
  it('addresses support and encodes the subject and body', () => {
    const url = supportMailUrl('Can’t sign in & stuck', 'Line one\nLine two?');
    expect(url.startsWith(`mailto:${SUPPORT_EMAIL}?`)).toBe(true);
    // Nothing unencoded that would end the query early.
    expect(url.split('?')[1]?.split('&')).toHaveLength(2);
    expect(decodedQuery(url)).toEqual(['Can’t sign in & stuck', 'Line one\nLine two?']);
  });

  it('trims and keeps Arabic text intact', () => {
    expect(supportMailUrl('  Hi  ', ' there ')).toBe(`mailto:${SUPPORT_EMAIL}?subject=Hi&body=there`);
    expect(decodedQuery(supportMailUrl('مشكلة', 'محتاج مساعدة'))).toEqual(['مشكلة', 'محتاج مساعدة']);
  });

  it('never throws on a half emoji', () => {
    expect(supportMailUrl('Cut \uD83C', '\uDC00')).toBe(`mailto:${SUPPORT_EMAIL}?subject=Cut&body=`);
  });
});

describe('withoutLoneSurrogates', () => {
  it('drops a half emoji and keeps whole ones', () => {
    expect(withoutLoneSurrogates('ok \uD83C')).toBe('ok ');
    expect(withoutLoneSurrogates('\uDE00 ok')).toBe(' ok');
    expect(withoutLoneSurrogates('hi 🎬 مرحبا')).toBe('hi 🎬 مرحبا');
  });
});

describe('client-side checks', () => {
  it('takes a subject of 3 to 120 characters and a message of 10 to 2000', () => {
    expect(supportRequestProblems(REQUEST)).toEqual([]);
    expect(supportRequestProblems({ subject: 'Hi', message: 'short' })).toEqual(['subject', 'message']);
    expect(supportRequestProblems({ subject: 'a'.repeat(121), message: 'm'.repeat(2001) })).toEqual([
      'subject',
      'message',
    ]);
    expect(supportRequestProblems({ subject: 'a'.repeat(120), message: 'm'.repeat(2000) })).toEqual([]);
  });

  it('counts what the server counts: invisibles out, then trimmed', () => {
    expect(supportRequestProblems({ subject: ' \u200B\u200Bab\u202E ', message: REQUEST.message })).toEqual([
      'subject',
    ]);
    expect(supportRequestProblems({ subject: REQUEST.subject, message: '\u200B'.repeat(12) })).toEqual([
      'message',
    ]);
  });

  it('a concern needs a reason, notes of 10 to 1000 characters and the tick', () => {
    const ready = { reason: 'harassment', details: 'What happened here', goodFaith: true } as const;
    expect(concernProblems(ready)).toEqual([]);
    expect(concernProblems({ reason: null, details: 'too short', goodFaith: false })).toEqual([
      'reason',
      'details',
      'goodFaith',
    ]);
    expect(concernProblems({ ...ready, details: 'd'.repeat(1001) })).toEqual(['details']);
  });
});

describe('what is sent', () => {
  it('a support request on one line, the message keeping its lines', () => {
    const input = supportRequestInput({ subject: ' Upload\r\nstuck\t ', message: 'Line one\r\nLine\u2028two\u200B ' });
    expect(input).toEqual({ subject: 'Upload stuck', message: 'Line one\nLine\ntwo' });
    expect(CreateSupportRequestInputSchema.safeParse(input).success).toBe(true);
  });

  it('a GENERAL report with the tick at its version, and no subjectId', () => {
    const input = generalReportInput(CONCERN);
    expect(input).toEqual({
      subjectType: 'GENERAL',
      reason: 'SUSPICIOUS_CASTING',
      notes: CONCERN.details,
      consents: [{ kind: 'REPORT_GOOD_FAITH', version: '2026-12-21' }],
    });
    expect(input).not.toHaveProperty('subjectId');
    expect(CreateReportInput.safeParse(input).success).toBe(true);
    expect(input.consents[0]).toEqual(REPORT_GOOD_FAITH_CONSENT);
  });

  it('files each kind of concern under its reason', () => {
    expect(CONCERN_REASONS.map((r) => CONCERN_REPORT_REASONS[r])).toEqual([
      'SUSPICIOUS_CASTING',
      'HARASSMENT',
      'FAKE_PROFILE',
      'PRIVACY_CONCERN',
      'OTHER',
    ]);
  });
});

describe('refusals', () => {
  it('reads the refused field from params.field, else the first issue', () => {
    expect(refusedField({ field: 'subject' })).toBe('subject');
    expect(refusedField({ field: 'consents.0.version' })).toBe('consents');
    expect(refusedField({ issues: [{ path: ['subjectType'] }, { path: ['subjectId'] }] })).toBe('subjectType');
    expect(refusedField(undefined)).toBeNull();
    expect(refusedField({ field: '' })).toBeNull();
  });

  it('a 404 or 405 is a server without the route; anything else is not', () => {
    expect(isRouteMissing(apiError(404))).toBe(true);
    expect(isRouteMissing(apiError(405))).toBe(true);
    expect(isRouteMissing(apiError(400, 'VALIDATION_FAILED'))).toBe(false);
    expect(isRouteMissing(new TypeError('Network request failed'))).toBe(false);
  });

  it('an older server refusing the GENERAL subject type does not support it', () => {
    expect(isGeneralReportUnsupported(apiError(400, 'VALIDATION_FAILED', { field: 'subjectType' }))).toBe(true);
    expect(
      isGeneralReportUnsupported(apiError(400, 'VALIDATION_FAILED', { issues: [{ path: ['subjectType'] }] })),
    ).toBe(true);
    expect(isGeneralReportUnsupported(apiError(400, 'VALIDATION_FAILED', { field: 'notes' }))).toBe(false);
  });

  it('a tick the server will never take from this build is not supported either', () => {
    for (const code of ['CONSENT_VERSION_UNKNOWN', 'CONSENT_KIND_NOT_ALLOWED']) {
      expect(isGeneralReportUnsupported(apiError(400, code, { field: 'consents.0.version' }))).toBe(true);
    }
    expect(isGeneralReportUnsupported(apiError(400, 'CONSENT_REQUIRED', { field: 'consents' }))).toBe(false);
  });

  it('places each refusal', () => {
    const fields = { notes: 'details', reason: 'reason' } as const;
    expect(refusalOf(apiError(400, 'VALIDATION_FAILED', { field: 'notes' }), fields)).toEqual({
      kind: 'field',
      field: 'details',
    });
    expect(refusalOf(apiError(400, 'CONSENT_REQUIRED', { field: 'consents' }), fields)).toEqual({
      kind: 'consent',
    });
    expect(refusalOf(apiError(400, 'VALIDATION_FAILED', { field: 'consents.0.kind' }), fields)).toEqual({
      kind: 'consent',
    });
    expect(refusalOf(apiError(429, 'RATE_LIMITED', { retryAfterSeconds: 2843 }), fields)).toEqual({
      kind: 'rateLimited',
      retryAfterSeconds: 2843,
    });
    expect(refusalOf(apiError(429, 'RATE_LIMITED', { retryAfterSeconds: 'soon' }), fields)).toEqual({
      kind: 'rateLimited',
      retryAfterSeconds: null,
    });
    expect(refusalOf(apiError(403, 'ACCOUNT_SUSPENDED'), fields)).toEqual({ kind: 'suspended' });
  });

  it('anything not about the form is other', () => {
    const fields = { subject: 'subject' } as const;
    const unknownField = apiError(400, 'VALIDATION_FAILED', { field: 'toString' });
    expect(refusalOf(unknownField, fields)).toEqual({ kind: 'other', error: unknownField });
    const server = apiError(500);
    expect(refusalOf(server, fields)).toEqual({ kind: 'other', error: server });
    const offline = new TypeError('Network request failed');
    expect(refusalOf(offline, fields)).toEqual({ kind: 'other', error: offline });
  });

  it('says the wait in minutes (rounded up) up to an hour, then in hours to the nearest', () => {
    expect(retryWait(1)).toEqual({ unit: 'minutes', count: 1 });
    expect(retryWait(2843)).toEqual({ unit: 'minutes', count: 48 });
    expect(retryWait(3600)).toEqual({ unit: 'minutes', count: 60 });
    expect(retryWait(3601)).toEqual({ unit: 'hours', count: 1 });
    expect(retryWait(5340)).toEqual({ unit: 'hours', count: 1 });
    expect(retryWait(5460)).toEqual({ unit: 'hours', count: 2 });
    expect(retryWait(86_000)).toEqual({ unit: 'hours', count: 24 });
  });
});

describe('submitting a support request', () => {
  it('sends it to the server: sent, and no email app', async () => {
    const d = deps();
    await expect(submitSupportRequest(REQUEST, d)).resolves.toEqual({ outcome: 'sent' });
    expect(d.sendSupportRequest).toHaveBeenCalledWith(REQUEST);
    expect(d.openMailApp).not.toHaveBeenCalled();
  });

  it.each([404, 405])('hands it to the email app when the server answers %i (before B8)', async (status) => {
    const d = deps({ sendSupportRequest: jest.fn().mockRejectedValue(apiError(status)) });
    await expect(submitSupportRequest(REQUEST, d)).resolves.toEqual({ outcome: 'handedOff' });
    expect(decodedQuery(d.openMailApp.mock.calls[0]![0])).toEqual([REQUEST.subject, REQUEST.message]);
  });

  it('fails without a refusal when no email app takes the handoff', async () => {
    const d = deps({
      sendSupportRequest: jest.fn().mockRejectedValue(apiError(404)),
      openMailApp: jest.fn().mockResolvedValue(false),
    });
    await expect(submitSupportRequest(REQUEST, d)).resolves.toEqual({ outcome: 'failed', refusal: null });
  });

  it('a refusal stays a refusal: never handed off', async () => {
    const d = deps({
      sendSupportRequest: jest.fn().mockRejectedValue(apiError(400, 'VALIDATION_FAILED', { field: 'message' })),
    });
    await expect(submitSupportRequest(REQUEST, d)).resolves.toEqual({
      outcome: 'failed',
      refusal: { kind: 'field', field: 'message' },
    });
    expect(d.openMailApp).not.toHaveBeenCalled();
  });

  it('no reply is a failure, not a handoff', async () => {
    const offline = new TypeError('Network request failed');
    const d = deps({ sendSupportRequest: jest.fn().mockRejectedValue(offline) });
    await expect(submitSupportRequest(REQUEST, d)).resolves.toEqual({
      outcome: 'failed',
      refusal: { kind: 'other', error: offline },
    });
    expect(d.openMailApp).not.toHaveBeenCalled();
  });
});

describe('submitting a concern', () => {
  it('files a GENERAL report: sent', async () => {
    const d = deps();
    await expect(submitGeneralConcern(CONCERN, d)).resolves.toEqual({ outcome: 'sent' });
    expect(d.sendReport).toHaveBeenCalledWith(generalReportInput(CONCERN));
    expect(d.openMailApp).not.toHaveBeenCalled();
  });

  it.each([
    ['no route', apiError(404)],
    ['an unknown subject type', apiError(400, 'VALIDATION_FAILED', { field: 'subjectType' })],
    ['an unknown tick version', apiError(400, 'CONSENT_VERSION_UNKNOWN', { field: 'consents.0.version' })],
    ['a tick kind not allowed', apiError(400, 'CONSENT_KIND_NOT_ALLOWED', { field: 'consents.0.kind' })],
  ])('hands it to the email app when the server cannot take it (%s), naming the concern', async (_case, error) => {
    const d = deps({ sendReport: jest.fn().mockRejectedValue(error) });
    await expect(submitGeneralConcern(CONCERN, d)).resolves.toEqual({ outcome: 'handedOff' });
    expect(decodedQuery(d.openMailApp.mock.calls[0]![0])).toEqual([
      'Report a concern: Suspicious casting',
      CONCERN.details,
    ]);
  });

  it('a tick that did not arrive is a consent refusal, not a handoff', async () => {
    const d = deps({
      sendReport: jest.fn().mockRejectedValue(apiError(400, 'CONSENT_REQUIRED', { field: 'consents' })),
    });
    await expect(submitGeneralConcern(CONCERN, d)).resolves.toEqual({
      outcome: 'failed',
      refusal: { kind: 'consent' },
    });
    expect(d.openMailApp).not.toHaveBeenCalled();
  });
});
