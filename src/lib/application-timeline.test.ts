import {
  buildApplicationTimeline,
  NEXT_ACTIONS,
  TIMELINE_STEPS,
  type TimelineInput,
} from './application-timeline';

const CREATED = '2026-11-02T08:30:00.000Z';
const SEEN_AT = '2026-11-03T09:00:00.000Z';
const TAPE_AT = '2026-11-04T10:00:00.000Z';
const TAPE_SENT_AT = '2026-11-05T10:00:00.000Z';

function input(overrides: Partial<TimelineInput>): TimelineInput {
  return { status: 'SUBMITTED', createdAt: CREATED, tape: null, booking: null, ...overrides };
}

const keys = (i: TimelineInput) => buildApplicationTimeline(i).steps.map((s) => s.key);
const states = (i: TimelineInput) => buildApplicationTimeline(i).steps.map((s) => s.state);

describe('buildApplicationTimeline', () => {
  test('shows no Seen step without a seen time (unseen, or an older server)', () => {
    for (const status of ['SUBMITTED', 'SHORTLISTED', 'BOOKED', 'REJECTED', 'WITHDRAWN'] as const) {
      expect(keys(input({ status }))).not.toContain(TIMELINE_STEPS.SEEN);
      expect(keys(input({ status, seenAt: null }))).not.toContain(TIMELINE_STEPS.SEEN);
    }
  });

  test('a seen application: Seen is current, dated, right after Sent', () => {
    const timeline = buildApplicationTimeline(input({ seenAt: SEEN_AT }));
    expect(timeline.steps.slice(0, 3)).toEqual([
      { key: TIMELINE_STEPS.SENT, state: 'done', at: CREATED },
      { key: TIMELINE_STEPS.SEEN, state: 'current', at: SEEN_AT },
      { key: TIMELINE_STEPS.SHORTLISTED, state: 'upcoming', at: null },
    ]);
  });

  test('Seen stays done under later steps', () => {
    expect(states(input({ status: 'SHORTLISTED', seenAt: SEEN_AT })).slice(0, 3)).toEqual([
      'done',
      'done',
      'current',
    ]);
  });

  test('a closed application keeps the Seen it had', () => {
    expect(keys(input({ status: 'REJECTED', seenAt: SEEN_AT }))).toEqual([
      TIMELINE_STEPS.SENT,
      TIMELINE_STEPS.SEEN,
      TIMELINE_STEPS.NOT_THIS_TIME,
    ]);
    expect(keys(input({ status: 'WITHDRAWN', seenAt: SEEN_AT }))).toEqual([
      TIMELINE_STEPS.SENT,
      TIMELINE_STEPS.SEEN,
      TIMELINE_STEPS.WITHDRAWN,
    ]);
  });

  test('a fresh application: Sent is current, later steps upcoming without dates', () => {
    const timeline = buildApplicationTimeline(input({}));
    expect(timeline.steps.map((s) => s.key)).toEqual([
      TIMELINE_STEPS.SENT,
      TIMELINE_STEPS.SHORTLISTED,
      TIMELINE_STEPS.OFFER,
      TIMELINE_STEPS.BOOKED,
    ]);
    expect(timeline.steps.map((s) => s.state)).toEqual(['current', 'upcoming', 'upcoming', 'upcoming']);
    expect(timeline.steps[0].at).toBe(CREATED);
    expect(timeline.steps.slice(1).every((s) => s.at === null)).toBe(true);
    expect(timeline.next).toBeNull();
    expect(timeline.canWithdraw).toBe(true);
  });

  test('shows a tape step only when a tape was requested, with its date', () => {
    expect(keys(input({ status: 'SHORTLISTED' }))).not.toContain(TIMELINE_STEPS.TAPE_REQUESTED);
    const timeline = buildApplicationTimeline(
      input({ status: 'SHORTLISTED', tape: { status: 'REQUESTED', createdAt: TAPE_AT, submittedAt: null } }),
    );
    expect(timeline.steps.map((s) => s.key)).toEqual([
      TIMELINE_STEPS.SENT,
      TIMELINE_STEPS.SHORTLISTED,
      TIMELINE_STEPS.TAPE_REQUESTED,
      TIMELINE_STEPS.OFFER,
      TIMELINE_STEPS.BOOKED,
    ]);
    expect(timeline.steps[2]).toEqual({ key: TIMELINE_STEPS.TAPE_REQUESTED, state: 'current', at: TAPE_AT });
    expect(timeline.next).toBe(NEXT_ACTIONS.OPEN_TAPE);
  });

  test('a submitted tape adds a Tape sent step and no longer asks for a tape', () => {
    const timeline = buildApplicationTimeline(
      input({
        status: 'SHORTLISTED',
        tape: { status: 'SUBMITTED', createdAt: TAPE_AT, submittedAt: TAPE_SENT_AT },
      }),
    );
    expect(timeline.steps.find((s) => s.key === TIMELINE_STEPS.TAPE_SENT)).toEqual({
      key: TIMELINE_STEPS.TAPE_SENT,
      state: 'current',
      at: TAPE_SENT_AT,
    });
    expect(timeline.next).toBeNull();
  });

  test('cancelled and declined tape requests are not shown as asked', () => {
    for (const status of ['CANCELLED', 'DECLINED'] as const) {
      expect(
        keys(input({ status: 'SHORTLISTED', tape: { status, createdAt: TAPE_AT, submittedAt: null } })),
      ).not.toContain(TIMELINE_STEPS.TAPE_REQUESTED);
    }
  });

  test('done steps come before upcoming ones (tape asked before the shortlist)', () => {
    const i = input({ tape: { status: 'REQUESTED', createdAt: TAPE_AT, submittedAt: null } });
    expect(keys(i)).toEqual([
      TIMELINE_STEPS.SENT,
      TIMELINE_STEPS.TAPE_REQUESTED,
      TIMELINE_STEPS.SHORTLISTED,
      TIMELINE_STEPS.OFFER,
      TIMELINE_STEPS.BOOKED,
    ]);
    expect(states(i)).toEqual(['done', 'current', 'upcoming', 'upcoming', 'upcoming']);
  });

  test('an issued offer is the next step, ahead of an open tape', () => {
    const timeline = buildApplicationTimeline(
      input({
        status: 'SHORTLISTED',
        booking: 'ISSUED',
        tape: { status: 'REQUESTED', createdAt: TAPE_AT, submittedAt: null },
      }),
    );
    expect(timeline.next).toBe(NEXT_ACTIONS.VIEW_OFFER);
    expect(timeline.steps.find((s) => s.state === 'current')?.key).toBe(TIMELINE_STEPS.OFFER);
  });

  test('a declined or cancelled offer does not count as an offer', () => {
    for (const booking of ['DECLINED', 'CANCELLED'] as const) {
      const timeline = buildApplicationTimeline(input({ status: 'SHORTLISTED', booking }));
      expect(timeline.steps.find((s) => s.key === TIMELINE_STEPS.OFFER)?.state).toBe('upcoming');
      expect(timeline.next).toBeNull();
    }
  });

  test('booked: every step done, Booked current, withdraw unavailable', () => {
    const timeline = buildApplicationTimeline(input({ status: 'BOOKED', booking: 'ACCEPTED' }));
    expect(timeline.steps.map((s) => s.state)).toEqual(['done', 'done', 'done', 'current']);
    expect(timeline.next).toBe(NEXT_ACTIONS.VIEW_BOOKING);
    expect(timeline.canWithdraw).toBe(false);
  });

  test('not this time: Sent then a clear closing state, nothing to do', () => {
    const timeline = buildApplicationTimeline(input({ status: 'REJECTED' }));
    expect(timeline.steps.map((s) => s.key)).toEqual([TIMELINE_STEPS.SENT, TIMELINE_STEPS.NOT_THIS_TIME]);
    expect(timeline.steps[1].state).toBe('current');
    expect(timeline.next).toBeNull();
    expect(timeline.canWithdraw).toBe(false);
  });

  test('withdrawn: Sent then Withdrawn, cannot withdraw again', () => {
    const timeline = buildApplicationTimeline(input({ status: 'WITHDRAWN' }));
    expect(timeline.steps.map((s) => s.key)).toEqual([TIMELINE_STEPS.SENT, TIMELINE_STEPS.WITHDRAWN]);
    expect(timeline.canWithdraw).toBe(false);
  });
});
