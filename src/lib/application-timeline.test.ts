import {
  buildApplicationTimeline,
  NEXT_ACTIONS,
  TIMELINE_STEPS,
  timelineStages,
  type TimelineInput,
} from './application-timeline';

const CREATED = '2026-11-02T08:30:00.000Z';
const SEEN_AT = '2026-11-03T09:00:00.000Z';

function input(overrides: Partial<TimelineInput>): TimelineInput {
  return { status: 'SUBMITTED', createdAt: CREATED, booking: null, ...overrides };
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

  test('an issued offer is the next step', () => {
    const timeline = buildApplicationTimeline(input({ status: 'SHORTLISTED', booking: 'ISSUED' }));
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

describe('timelineStages', () => {
  const stages = (i: TimelineInput) => timelineStages(buildApplicationTimeline(i));

  test('always three stages, in the design order', () => {
    expect(stages(input({})).map((s) => s.key)).toEqual(['received', 'review', 'outcome']);
  });

  test('a fresh application: received, review under way, nothing yet', () => {
    expect(stages(input({}))).toEqual([
      { key: 'received', state: 'done', at: CREATED },
      { key: 'review', state: 'current', at: null, detail: 'pending' },
      { key: 'outcome', state: 'upcoming', detail: 'notYet' },
    ]);
  });

  test('seen, then shortlisted, reads in the review stage', () => {
    expect(stages(input({ seenAt: SEEN_AT }))[1]).toEqual({ key: 'review', state: 'current', at: SEEN_AT, detail: 'seen' });
    expect(stages(input({ status: 'SHORTLISTED' }))[1]).toMatchObject({ state: 'current', detail: 'shortlisted' });
  });

  test('an offer or a booking closes the review', () => {
    const offer = stages(input({ status: 'SHORTLISTED', booking: 'ISSUED' }));
    expect(offer[1].state).toBe('done');
    expect(offer[2]).toEqual({ key: 'outcome', state: 'current', detail: 'offer' });
    expect(stages(input({ status: 'BOOKED', booking: 'ACCEPTED' }))[2]).toMatchObject({ detail: 'booked' });
  });

  test('declined and withdrawn are outcomes', () => {
    expect(stages(input({ status: 'REJECTED' }))[2]).toMatchObject({ detail: 'notThisTime' });
    const unseen = stages(input({ status: 'WITHDRAWN' }));
    expect(unseen[1].state).toBe('upcoming');
    expect(unseen[2]).toMatchObject({ detail: 'withdrawn' });
    expect(stages(input({ status: 'WITHDRAWN', seenAt: SEEN_AT }))[1].state).toBe('done');
  });
});
