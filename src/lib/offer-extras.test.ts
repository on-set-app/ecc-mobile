import { USAGE_TERMS_MAX_LENGTH } from '../shared/dto/booking';

import {
  issueBookingBody,
  offerFieldErrors,
  REPLY_BY_ISSUES,
  replyByBounds,
  replyByIssue,
  replyBySettable,
  USAGE_TERMS_ISSUES,
  usageTermsIssue,
} from './offer-extras';

// 22 Dec 2026, 23:30 in Cairo (UTC+2): still the 22nd there, already late
// evening; at 22:30 UTC it is 00:30 on the 23rd in Cairo.
const NOW = new Date('2026-12-22T21:30:00.000Z');
const LATE = new Date('2026-12-22T22:30:00.000Z');
// The first shoot day, 5 Jan 2027, stored as midnight Cairo.
const SHOOT_START = '2027-01-04T22:00:00.000Z';

describe('replyByBounds', () => {
  it('runs from today in Cairo to the first shoot day', () => {
    expect(replyByBounds(SHOOT_START, NOW)).toEqual({ min: '2026-12-22', max: '2027-01-05' });
    expect(replyByBounds(SHOOT_START, LATE).min).toBe('2026-12-23');
  });

  it('has no end without shoot dates', () => {
    expect(replyByBounds(null, NOW)).toEqual({ min: '2026-12-22', max: null });
  });
});

describe('replyBySettable', () => {
  it('offers a day up to and including the first shoot day, and without dates', () => {
    expect(replyBySettable(replyByBounds(SHOOT_START, NOW))).toBe(true);
    expect(replyBySettable(replyByBounds('2026-12-21T22:00:00.000Z', NOW))).toBe(true);
    expect(replyBySettable(replyByBounds(null, NOW))).toBe(true);
  });

  it('offers none once the shoot has started', () => {
    expect(replyBySettable(replyByBounds('2026-12-20T22:00:00.000Z', NOW))).toBe(false);
  });
});

describe('replyByIssue', () => {
  it('takes no day, today, and the first shoot day', () => {
    expect(replyByIssue(null, SHOOT_START, NOW)).toBeNull();
    expect(replyByIssue('2026-12-22', SHOOT_START, NOW)).toBeNull();
    expect(replyByIssue('2027-01-05', SHOOT_START, NOW)).toBeNull();
  });

  it('refuses a day before today in Cairo', () => {
    expect(replyByIssue('2026-12-21', SHOOT_START, NOW)).toBe(REPLY_BY_ISSUES.PAST);
    expect(replyByIssue('2026-12-22', SHOOT_START, LATE)).toBe(REPLY_BY_ISSUES.PAST);
  });

  it('refuses a day after the first shoot day, and nothing later without dates', () => {
    expect(replyByIssue('2027-01-06', SHOOT_START, NOW)).toBe(REPLY_BY_ISSUES.AFTER_SHOOT);
    expect(replyByIssue('2027-06-01', null, NOW)).toBeNull();
  });

  it('refuses what is not a calendar day', () => {
    expect(replyByIssue('2027-02-31', null, NOW)).toBe(REPLY_BY_ISSUES.INVALID);
  });
});

describe('usageTermsIssue', () => {
  it('counts the trimmed text', () => {
    expect(usageTermsIssue(`  ${'x'.repeat(USAGE_TERMS_MAX_LENGTH)}  `)).toBeNull();
    expect(usageTermsIssue('x'.repeat(USAGE_TERMS_MAX_LENGTH + 1))).toBe(USAGE_TERMS_ISSUES.TOO_LONG);
  });
});

describe('issueBookingBody', () => {
  it('leaves out every key that is not set', () => {
    expect(issueBookingBody({ note: '  ', replyBy: null, usageTerms: ' ' })).toEqual({});
  });

  it('sends the set keys, trimmed', () => {
    expect(
      issueBookingBody({ note: ' Call 7am ', replyBy: '2027-01-02', usageTerms: ' Web and TV in Egypt. ' }),
    ).toEqual({ note: 'Call 7am', replyBy: '2027-01-02', usageTerms: 'Web and TV in Egypt.' });
  });

  it('sends usage rights without a reply-by day, as the thread offer does', () => {
    expect(issueBookingBody({ note: '', replyBy: null, usageTerms: 'Web only.\nTwo years.' })).toEqual({
      usageTerms: 'Web only.\nTwo years.',
    });
  });

  it('carries the offer tick with the usage rights, and leaves out an empty tick list', () => {
    const consents = [{ kind: 'OFFER_NO_PAYMENTS_OR_CONTRACTS' as const, version: '2026-12-21' }];
    expect(issueBookingBody({ note: '', replyBy: null, usageTerms: 'Web only.', consents })).toEqual({
      usageTerms: 'Web only.',
      consents,
    });
    expect(issueBookingBody({ note: 'Hi', replyBy: null, usageTerms: '', consents: [] })).toEqual({ note: 'Hi' });
  });
});

describe('offerFieldErrors', () => {
  it('places a reply-by day before today', () => {
    expect(
      offerFieldErrors({ code: 'VALIDATION_FAILED', params: { field: 'replyBy', today: '2026-12-22' } }),
    ).toEqual({ replyBy: REPLY_BY_ISSUES.PAST });
  });

  it('places a reply-by day after the first shoot day', () => {
    expect(
      offerFieldErrors({ code: 'VALIDATION_FAILED', params: { field: 'replyBy', shootStart: '2027-01-05' } }),
    ).toEqual({ replyBy: REPLY_BY_ISSUES.AFTER_SHOOT });
  });

  it('places a malformed reply-by day', () => {
    expect(
      offerFieldErrors({ code: 'VALIDATION_FAILED', params: { issues: [{ path: ['replyBy'], code: 'invalid_format' }] } }),
    ).toEqual({ replyBy: REPLY_BY_ISSUES.INVALID });
  });

  it('places over-long usage rights', () => {
    expect(
      offerFieldErrors({ code: 'VALIDATION_FAILED', params: { issues: [{ path: ['usageTerms'], code: 'too_big' }] } }),
    ).toEqual({ usageTerms: USAGE_TERMS_ISSUES.TOO_LONG });
    expect(offerFieldErrors({ code: 'VALIDATION_FAILED', params: { field: 'usageTerms' } })).toEqual({
      usageTerms: USAGE_TERMS_ISSUES.INVALID,
    });
  });

  it('leaves every other refusal to the toast', () => {
    expect(offerFieldErrors({ code: 'VALIDATION_FAILED', params: { field: 'note' } })).toBeNull();
    expect(offerFieldErrors({ code: 'BOOKING_ROLE_FULL' })).toBeNull();
    expect(offerFieldErrors(null)).toBeNull();
  });
});
