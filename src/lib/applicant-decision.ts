import type { QueuePosition } from './applicant-queue';
import type { DeferredCommitScheduler } from './deferred-commit';

// =============================================================================
// Applicant decision — what happens after a producer decides on an applicant.
// -----------------------------------------------------------------------------
// The applicant page has one place to decide (its bottom bar). After a
// decision the next person in the list appears by itself, with a toast that
// says where the last one went and offers Undo; after the last person, the
// page goes back to the list.
//
// "Not this time" tells the talent, so it is not sent at once: it waits in
// the app-wide deferred-commit scheduler for the Undo window, and Undo
// cancels it before anything reaches the server (the talent hears nothing).
// Unlike a delete, a decision must go through: leaving the page does not
// stop it (the scheduler is app-wide), and the app going to the
// background commits it at once (commitDecisionsWhenBackgrounded), because
// a phone that suspends the app would otherwise hold it, or lose it, for
// good. If the Undo is pressed too late anyway, the producer is told the
// talent has heard (undoAction), never left to think it was undone.
//
// Shortlist is sent at once (the server opens a thread with the talent).
// Its Undo asks the server to take them off the shortlist again (SHORTLISTED
// → SUBMITTED, the backend's unshortlist, which notifies nobody).
//
// The board under the page listens (onDecisionChange) so a pending person is
// left out of its list, and it reads again once the decision settles.
//
// Pure (timers and callbacks only, no React) so it is tested in node.
// =============================================================================

export const DECISION_KEY_PREFIX = 'applicant-decision:';

/** The scheduler key of an application's pending decision. */
export function decisionKey(applicationId: string): string {
  return `${DECISION_KEY_PREFIX}${applicationId}`;
}

export const DecisionEvents = {
  /** Held for the Undo window. */
  Pending: 'pending',
  /** The server took it. */
  Committed: 'committed',
  /** The server refused it, or it never arrived. */
  Failed: 'failed',
  /** Undone: cancelled before sending, or reversed on the server. */
  Undone: 'undone',
} as const;

export type DecisionEventKind = (typeof DecisionEvents)[keyof typeof DecisionEvents];

export interface DecisionEvent {
  readonly applicationId: string;
  readonly kind: DecisionEventKind;
}

type DecisionListener = (event: DecisionEvent) => void;

const listeners = new Set<DecisionListener>();

/** Subscribe to decisions made on any applicant. Returns the unsubscribe. */
export function onDecisionChange(listener: DecisionListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitDecisionChange(event: DecisionEvent): void {
  for (const listener of [...listeners]) listener(event);
}

export interface DeferredDecision {
  /**
   * Cancels the decision if it has not been sent. True when it was
   * cancelled; `beforeNotify` runs first (put the person back in the list
   * before the page and the board hear of it).
   */
  readonly undo: (beforeNotify?: () => void) => boolean;
}

/**
 * Holds a decision for `delayMs`, then sends it. A failure is reported
 * through `onFailed` (the screen that started it may be gone by then, so the
 * caller says it in a toast, which outlives the screen).
 */
export function scheduleDecision({
  scheduler,
  applicationId,
  send,
  delayMs,
  onCommitted,
  onFailed,
}: {
  scheduler: DeferredCommitScheduler;
  applicationId: string;
  send: () => Promise<unknown>;
  delayMs: number;
  onCommitted?: () => void;
  onFailed: (error: unknown) => void;
}): DeferredDecision {
  const key = decisionKey(applicationId);
  scheduler.schedule(
    key,
    () => {
      void send().then(
        () => {
          emitDecisionChange({ applicationId, kind: DecisionEvents.Committed });
          onCommitted?.();
        },
        (error: unknown) => {
          emitDecisionChange({ applicationId, kind: DecisionEvents.Failed });
          onFailed(error);
        },
      );
    },
    delayMs,
  );
  emitDecisionChange({ applicationId, kind: DecisionEvents.Pending });
  return {
    undo: (beforeNotify) => {
      if (!scheduler.cancel(key)) return false;
      beforeNotify?.();
      emitDecisionChange({ applicationId, kind: DecisionEvents.Undone });
      return true;
    },
  };
}

export function isDecisionPending(scheduler: DeferredCommitScheduler, applicationId: string): boolean {
  return scheduler.isPending(decisionKey(applicationId));
}

/** Sends every held decision now. Other deferred commits (deletes) keep their window. */
export function commitPendingDecisions(scheduler: DeferredCommitScheduler): number {
  let sent = 0;
  for (const key of scheduler.pendingKeys()) {
    if (key.startsWith(DECISION_KEY_PREFIX) && scheduler.commitNow(key)) sent += 1;
  }
  return sent;
}

/** The slice of the toast this needs. */
export interface TooLateToast {
  showError: (message: string) => unknown;
}

/**
 * The Undo action of a held decision's toast. If the decision was already
 * sent (the app went to the background, or the window closed while the
 * toast was still up), it says so and names the talent: the producer must
 * never think it was undone when the talent has been told.
 */
export function undoAction({
  decision,
  name,
  label,
  t,
  toast,
  beforeNotify,
}: {
  decision: DeferredDecision;
  name: string;
  label: string;
  t: (key: string, options?: Record<string, unknown>) => string;
  toast: TooLateToast;
  beforeNotify?: () => void;
}): { label: string; onPress: () => void } {
  return {
    label,
    onPress: () => {
      if (!decision.undo(beforeNotify)) toast.showError(t('applications.decision.tooLateToUndo', { name }));
    },
  };
}

/** The slice of React Native's AppState this needs. */
export interface AppStateLike {
  addEventListener: (type: 'change', listener: (state: string) => void) => { remove: () => void };
}

/**
 * The app state in which the app may be suspended or killed. Only
 * 'background': iOS reports it before it suspends the app, and Android
 * reports nothing else. 'inactive' alone is iOS's Control Center,
 * Notification Center, a system alert or the app switcher, after which the
 * producer is usually back with the Undo toast still on screen; sending
 * then would make that Undo too late for no reason. (Killed from the app
 * switcher without reaching 'background', the decision is lost, so the
 * talent is told nothing and the person stays in New: the safe side.)
 */
const LEAVING_STATES: readonly string[] = ['background'];

/**
 * Commits held decisions as soon as the app goes to the background (the
 * home screen, another app, a call). Returns the unsubscribe.
 */
export function commitDecisionsWhenBackgrounded(
  appState: AppStateLike,
  scheduler: DeferredCommitScheduler,
): () => void {
  const subscription = appState.addEventListener('change', (state) => {
    if (LEAVING_STATES.includes(state)) commitPendingDecisions(scheduler);
  });
  return () => subscription.remove();
}

// -----------------------------------------------------------------------------
// Where the page goes
// -----------------------------------------------------------------------------

export type AfterDecision =
  | { readonly kind: 'next'; readonly applicationId: string }
  | { readonly kind: 'list' }
  | { readonly kind: 'stay' };

/**
 * After a decision: the next person when there is one; back to the list
 * after the last; and with no list (a push, a shared link) the page stays
 * and shows the new status.
 */
export function afterDecision(position: QueuePosition | null): AfterDecision {
  if (!position) return { kind: 'stay' };
  if (position.nextId) return { kind: 'next', applicationId: position.nextId };
  return { kind: 'list' };
}

export const StepDirections = {
  Previous: 'previous',
  Next: 'next',
} as const;

export type StepDirection = (typeof StepDirections)[keyof typeof StepDirections];

/** The person before or after this one in the list, or null at its end (or with no list). */
export function stepTarget(position: QueuePosition | null, direction: StepDirection): string | null {
  if (!position) return null;
  return direction === StepDirections.Previous ? position.prevId : position.nextId;
}

/**
 * The header's "3 of 24": the place in the list the producer came from.
 * Null with no list: the header then says what the page is.
 */
export function positionLabel(
  position: QueuePosition | null,
  t: (key: string, options: { index: number; count: number }) => string,
): string | null {
  if (!position) return null;
  return t('applications.pager.position', { index: position.index, count: position.total });
}
