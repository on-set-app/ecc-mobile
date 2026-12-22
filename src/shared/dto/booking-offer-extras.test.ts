import { BookingView, IssueBookingInput, USAGE_TERMS_MAX_LENGTH } from './booking';

// B8: the offer's reply-by day and usage terms, and the talent's own
// attendance and shoot-done marks. All optional, so an older server that
// sends none of them still parses.

const base = {
  id: 'b1',
  applicationId: 'a1',
  roleId: 'r1',
  talentId: 't1',
  producerId: 'p1',
  status: 'ACCEPTED',
  agreedPayStatus: 'PAID',
  agreedPayAmountEgp: 4000,
  note: null,
  declineReason: null,
  cancellationReason: null,
  issuedAt: '2026-12-01T10:00:00.000Z',
  acceptedAt: '2026-12-02T10:00:00.000Z',
  declinedAt: null,
  cancelledAt: null,
  completedAt: null,
  role: null,
  talent: null,
  producer: null,
  paidOnTime: null,
  paidOnTimeAt: null,
  conflict: null,
};

describe('BookingView, B8 keys', () => {
  test('an older server without the keys still parses, and the keys stay absent', () => {
    const parsed = BookingView.parse(base);
    expect('replyBy' in parsed).toBe(false);
    expect('talentAttendanceConfirmedAt' in parsed).toBe(false);
    expect('talentCompletedAt' in parsed).toBe(false);
  });

  test('parses the keys unset', () => {
    const parsed = BookingView.parse({
      ...base,
      replyBy: null,
      replyByPassed: false,
      usageTerms: null,
      talentAttendanceConfirmedAt: null,
      talentCompletedAt: null,
    });
    expect(parsed.replyBy).toBeNull();
    expect(parsed.replyByPassed).toBe(false);
    expect(parsed.usageTerms).toBeNull();
    expect('talentAttendanceConfirmedAt' in parsed).toBe(true);
    expect(parsed.talentAttendanceConfirmedAt).toBeNull();
    expect(parsed.talentCompletedAt).toBeNull();
  });

  test('parses the keys set', () => {
    const parsed = BookingView.parse({
      ...base,
      replyBy: '2027-01-05',
      replyByPassed: true,
      usageTerms: 'Web and TV in Egypt, two years.',
      talentAttendanceConfirmedAt: '2026-12-03T09:00:00.000Z',
      talentCompletedAt: '2026-12-20T18:30:00.000Z',
    });
    expect(parsed.replyBy).toBe('2027-01-05');
    expect(parsed.replyByPassed).toBe(true);
    expect(parsed.usageTerms).toBe('Web and TV in Egypt, two years.');
    expect(parsed.talentAttendanceConfirmedAt).toBe('2026-12-03T09:00:00.000Z');
    expect(parsed.talentCompletedAt).toBe('2026-12-20T18:30:00.000Z');
  });

  test('replyBy is a calendar day, never an instant', () => {
    expect(BookingView.shape.replyBy.safeParse('2027-01-05T00:00:00.000Z').success).toBe(false);
    expect(BookingView.shape.replyBy.safeParse('5 Jan').success).toBe(false);
  });

  test('the marks are datetimes', () => {
    expect(BookingView.shape.talentAttendanceConfirmedAt.safeParse('2026-12-03').success).toBe(false);
    expect(BookingView.shape.talentCompletedAt.safeParse(true).success).toBe(false);
  });
});

describe('IssueBookingInput, B8 keys', () => {
  test('both are optional', () => {
    expect(IssueBookingInput.parse({})).toEqual({});
  });

  test('takes a day and trimmed terms', () => {
    expect(IssueBookingInput.parse({ replyBy: '2027-01-05', usageTerms: '  Web only.  ' })).toEqual({
      replyBy: '2027-01-05',
      usageTerms: 'Web only.',
    });
  });

  test('refuses an instant and over-long terms', () => {
    expect(IssueBookingInput.safeParse({ replyBy: '2027-01-05T10:00:00Z' }).success).toBe(false);
    expect(
      IssueBookingInput.safeParse({ usageTerms: 'x'.repeat(USAGE_TERMS_MAX_LENGTH + 1) }).success,
    ).toBe(false);
  });
});
