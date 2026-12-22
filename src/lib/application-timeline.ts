import {
  ApplicationStatuses,
  BookingStatuses,
  type ApplicationStatus,
  type BookingStatus,
} from '../shared/enums';

// =============================================================================
// Application timeline (pilot T-11) — pure, so the honesty rules are tested.
// -----------------------------------------------------------------------------
// The talent sees only stages the data can prove:
//   - "Seen" appears only once the producer has looked (producerSeenAt),
//     with that time. Never as an upcoming step: "not seen yet" is noise,
//     and an older server that sends no time must not read as unseen.
//   - Future steps are "upcoming" (drawn inactive) and carry no date.
//   - A step carries a date only when a timestamp exists for it.
// Done steps come first in canonical order.
// =============================================================================

export const TIMELINE_STEPS = {
  SENT: 'sent',
  SEEN: 'seen',
  SHORTLISTED: 'shortlisted',
  OFFER: 'offer',
  BOOKED: 'booked',
  NOT_THIS_TIME: 'notThisTime',
  WITHDRAWN: 'withdrawn',
} as const satisfies Record<string, string>;

export type TimelineStepKey = (typeof TIMELINE_STEPS)[keyof typeof TIMELINE_STEPS];

export type TimelineStepState = 'done' | 'current' | 'upcoming';

export interface TimelineStep {
  readonly key: TimelineStepKey;
  readonly state: TimelineStepState;
  /** ISO timestamp, only when the data has one for this step. */
  readonly at: string | null;
}

export const NEXT_ACTIONS = {
  VIEW_OFFER: 'viewOffer',
  VIEW_BOOKING: 'viewBooking',
} as const satisfies Record<string, string>;

export type NextAction = (typeof NEXT_ACTIONS)[keyof typeof NEXT_ACTIONS];

export interface TimelineInput {
  readonly status: ApplicationStatus;
  readonly createdAt: string;
  /** When the producer first looked; null/absent when not (or not known). */
  readonly seenAt?: string | null;
  /** Status of the application's active booking, if one was issued. */
  readonly booking: BookingStatus | null;
}

export interface Timeline {
  readonly steps: readonly TimelineStep[];
  /** The one next step the talent can take, or null when nothing waits on them. */
  readonly next: NextAction | null;
  /** The API lets a talent withdraw from SUBMITTED or SHORTLISTED only. */
  readonly canWithdraw: boolean;
}

const LEAVABLE: ReadonlySet<ApplicationStatus> = new Set([
  ApplicationStatuses.SUBMITTED,
  ApplicationStatuses.SHORTLISTED,
]);

const OFFER_MADE: ReadonlySet<BookingStatus> = new Set([
  BookingStatuses.ISSUED,
  BookingStatuses.ACCEPTED,
  BookingStatuses.COMPLETED,
]);

export function buildApplicationTimeline(input: TimelineInput): Timeline {
  const { status, createdAt, booking } = input;
  const seenAt = input.seenAt ?? null;
  const sent: TimelineStep = { key: TIMELINE_STEPS.SENT, state: 'done', at: createdAt };
  const opened: TimelineStep[] = seenAt
    ? [sent, { key: TIMELINE_STEPS.SEEN, state: 'done', at: seenAt }]
    : [sent];

  if (status === ApplicationStatuses.REJECTED) {
    return {
      steps: [...opened, { key: TIMELINE_STEPS.NOT_THIS_TIME, state: 'current', at: null }],
      next: null,
      canWithdraw: false,
    };
  }
  if (status === ApplicationStatuses.WITHDRAWN) {
    return {
      steps: [...opened, { key: TIMELINE_STEPS.WITHDRAWN, state: 'current', at: null }],
      next: null,
      canWithdraw: false,
    };
  }

  const booked = status === ApplicationStatuses.BOOKED;
  const offered = booked || (booking !== null && OFFER_MADE.has(booking));
  const shortlisted = booked || offered || status === ApplicationStatuses.SHORTLISTED;

  const canonical: { key: TimelineStepKey; done: boolean; at: string | null }[] = [
    { key: TIMELINE_STEPS.SENT, done: true, at: createdAt },
    ...(seenAt ? [{ key: TIMELINE_STEPS.SEEN, done: true, at: seenAt }] : []),
    { key: TIMELINE_STEPS.SHORTLISTED, done: shortlisted, at: null },
    { key: TIMELINE_STEPS.OFFER, done: offered, at: null },
    { key: TIMELINE_STEPS.BOOKED, done: booked, at: null },
  ];

  const done = canonical.filter((step) => step.done);
  const upcoming = canonical.filter((step) => !step.done);
  const steps: TimelineStep[] = [
    ...done.map((step, i) => ({
      key: step.key,
      state: (i === done.length - 1 ? 'current' : 'done') as TimelineStepState,
      at: step.at,
    })),
    ...upcoming.map((step) => ({ key: step.key, state: 'upcoming' as const, at: null })),
  ];

  let next: NextAction | null = null;
  if (booking === BookingStatuses.ISSUED && !booked) next = NEXT_ACTIONS.VIEW_OFFER;
  else if (booked) next = NEXT_ACTIONS.VIEW_BOOKING;

  return { steps, next, canWithdraw: LEAVABLE.has(status) };
}

// ---------------------------------------------------------------------------
// The design's three stages
// ---------------------------------------------------------------------------

/**
 * The timeline as the design draws it: three rows, always in this order.
 *   received  "Application received", the day it was sent;
 *   review    "Review by production team": seen, shortlisted, or nothing yet
 *             ("Status updates appear here");
 *   outcome   "Offer or booking": the offer, the booking, the decline, the
 *             withdrawal, or not yet.
 * Derived from the honest step list above, so it never says more than the
 * data does.
 */
export const TIMELINE_STAGES = {
  RECEIVED: 'received',
  REVIEW: 'review',
  OUTCOME: 'outcome',
} as const satisfies Record<string, string>;

export type TimelineStageKey = (typeof TIMELINE_STAGES)[keyof typeof TIMELINE_STAGES];

export type ReviewDetail = 'pending' | 'seen' | 'shortlisted';
export type OutcomeDetail = 'notYet' | 'offer' | 'booked' | 'notThisTime' | 'withdrawn';

export type TimelineStage =
  | { readonly key: 'received'; readonly state: TimelineStepState; readonly at: string | null }
  | { readonly key: 'review'; readonly state: TimelineStepState; readonly at: string | null; readonly detail: ReviewDetail }
  | { readonly key: 'outcome'; readonly state: TimelineStepState; readonly detail: OutcomeDetail };

const OUTCOME_OF: Partial<Record<TimelineStepKey, OutcomeDetail>> = {
  [TIMELINE_STEPS.BOOKED]: 'booked',
  [TIMELINE_STEPS.OFFER]: 'offer',
  [TIMELINE_STEPS.NOT_THIS_TIME]: 'notThisTime',
  [TIMELINE_STEPS.WITHDRAWN]: 'withdrawn',
};

export function timelineStages(timeline: Timeline): readonly TimelineStage[] {
  const reached = (key: TimelineStepKey) =>
    timeline.steps.find((step) => step.key === key && step.state !== 'upcoming') ?? null;
  const sent = reached(TIMELINE_STEPS.SENT);
  const seen = reached(TIMELINE_STEPS.SEEN);
  const shortlisted = reached(TIMELINE_STEPS.SHORTLISTED);

  // The furthest outcome the data shows, booked before offer.
  const outcomeKey = ([
    TIMELINE_STEPS.BOOKED,
    TIMELINE_STEPS.OFFER,
    TIMELINE_STEPS.NOT_THIS_TIME,
    TIMELINE_STEPS.WITHDRAWN,
  ] as const).find((key) => reached(key) !== null);
  const outcome: OutcomeDetail = outcomeKey ? (OUTCOME_OF[outcomeKey] ?? 'notYet') : 'notYet';

  const reviewDetail: ReviewDetail = shortlisted ? 'shortlisted' : seen ? 'seen' : 'pending';
  // A decision (offer, booking, decline) closes the review; a withdrawal
  // closes it only if the producer had looked.
  const reviewDone =
    outcome === 'offer' || outcome === 'booked' || outcome === 'notThisTime' || (outcome === 'withdrawn' && reviewDetail !== 'pending');
  const reviewState: TimelineStepState = reviewDone
    ? 'done'
    : outcome === 'withdrawn'
      ? 'upcoming'
      : 'current';

  return [
    { key: TIMELINE_STAGES.RECEIVED, state: 'done', at: sent?.at ?? null },
    { key: TIMELINE_STAGES.REVIEW, state: reviewState, at: seen?.at ?? null, detail: reviewDetail },
    { key: TIMELINE_STAGES.OUTCOME, state: outcome === 'notYet' ? 'upcoming' : 'current', detail: outcome },
  ];
}
