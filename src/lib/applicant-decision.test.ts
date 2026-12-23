import {
  afterDecision,
  commitDecisionsWhenBackgrounded,
  commitPendingDecisions,
  decisionKey,
  DecisionEvents,
  isDecisionPending,
  onDecisionChange,
  positionLabel,
  scheduleDecision,
  stepTarget,
  StepDirections,
  undoAction,
  type AppStateLike,
  type DecisionEvent,
} from './applicant-decision';
import { getApplicantQueue, positionOf, removeFromQueue, restoreToQueue, setApplicantQueue } from './applicant-queue';
import { createDeferredCommitScheduler, UNDO_COMMIT_DELAY_MS } from './deferred-commit';

// Fake timers hold setImmediate: settle the promise chain by microtasks.
const flush = async () => {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
};

function fakeAppState() {
  let listener: ((state: string) => void) | null = null;
  const appState: AppStateLike = {
    addEventListener: (_type, l) => {
      listener = l;
      return { remove: () => (listener = null) };
    },
  };
  return { appState, change: (state: string) => listener?.(state), listening: () => listener !== null };
}

describe('the header position label', () => {
  const t = (key: string, o: { index: number; count: number }) => `${key}:${o.index}/${o.count}`;

  it('says the place in the list the producer came from', () => {
    setApplicantQueue({ projectId: 'p', roleId: null, folder: 'to_review', ids: ['a', 'b', 'c'], total: 24 });
    expect(positionLabel(positionOf(getApplicantQueue(), 'c'), t)).toBe('applications.pager.position:3/24');
  });

  it('says nothing without a list (a push or a link)', () => {
    expect(positionLabel(null, t)).toBeNull();
    expect(positionLabel(positionOf(getApplicantQueue(), 'not-in-it'), t)).toBeNull();
  });
});

describe('previous and next', () => {
  beforeEach(() =>
    setApplicantQueue({ projectId: 'p', roleId: null, folder: 'to_review', ids: ['a', 'b', 'c'], total: 3 }),
  );

  it('steps to the neighbours, and stops at the ends', () => {
    const middle = positionOf(getApplicantQueue(), 'b');
    expect(stepTarget(middle, StepDirections.Previous)).toBe('a');
    expect(stepTarget(middle, StepDirections.Next)).toBe('c');
    expect(stepTarget(positionOf(getApplicantQueue(), 'a'), StepDirections.Previous)).toBeNull();
    expect(stepTarget(positionOf(getApplicantQueue(), 'c'), StepDirections.Next)).toBeNull();
    expect(stepTarget(null, StepDirections.Next)).toBeNull();
  });

  it('after a decision: the next person, the list after the last, and stays with no list', () => {
    expect(afterDecision(positionOf(getApplicantQueue(), 'a'))).toEqual({ kind: 'next', applicationId: 'b' });
    expect(afterDecision(positionOf(getApplicantQueue(), 'c'))).toEqual({ kind: 'list' });
    expect(afterDecision(null)).toEqual({ kind: 'stay' });
  });

  it('Undo puts the person back in their place', () => {
    removeFromQueue('b');
    expect(getApplicantQueue()?.ids).toEqual(['a', 'c']);
    restoreToQueue('b', 1, { projectId: 'p', roleId: null, folder: 'to_review' });
    expect(getApplicantQueue()?.ids).toEqual(['a', 'b', 'c']);
    expect(getApplicantQueue()?.total).toBe(3);
  });

  it('never restores into a different list', () => {
    removeFromQueue('b');
    setApplicantQueue({ projectId: 'p', roleId: null, folder: 'shortlist', ids: ['x'], total: 1 });
    restoreToQueue('b', 1, { projectId: 'p', roleId: null, folder: 'to_review' });
    expect(getApplicantQueue()?.ids).toEqual(['x']);
  });
});

describe('the deferred Not this time', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('is sent only once the Undo window closes', async () => {
    const scheduler = createDeferredCommitScheduler();
    const send = jest.fn(() => Promise.resolve());
    const onCommitted = jest.fn();
    scheduleDecision({ scheduler, applicationId: 'a', send, delayMs: UNDO_COMMIT_DELAY_MS, onCommitted, onFailed: jest.fn() });
    expect(isDecisionPending(scheduler, 'a')).toBe(true);
    jest.advanceTimersByTime(UNDO_COMMIT_DELAY_MS - 1);
    expect(send).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(send).toHaveBeenCalledTimes(1);
    await flush();
    expect(onCommitted).toHaveBeenCalledTimes(1);
  });

  it('Undo cancels it before anything reaches the server', () => {
    const scheduler = createDeferredCommitScheduler();
    const send = jest.fn(() => Promise.resolve());
    const events: DecisionEvent[] = [];
    const stop = onDecisionChange((e) => events.push(e));
    const decision = scheduleDecision({ scheduler, applicationId: 'a', send, delayMs: 1000, onFailed: jest.fn() });
    expect(decision.undo()).toBe(true);
    jest.advanceTimersByTime(5000);
    expect(send).not.toHaveBeenCalled();
    expect(isDecisionPending(scheduler, 'a')).toBe(false);
    expect(events.map((e) => e.kind)).toEqual([DecisionEvents.Pending, DecisionEvents.Undone]);
    // A second Undo (the toast tapped twice) does nothing.
    expect(decision.undo()).toBe(false);
    stop();
  });

  it('still goes through after the page that started it is gone', async () => {
    const scheduler = createDeferredCommitScheduler();
    const send = jest.fn(() => Promise.resolve());
    // The page subscribed, then unmounted: nothing on the page holds it.
    const stop = onDecisionChange(() => undefined);
    scheduleDecision({ scheduler, applicationId: 'a', send, delayMs: 1000, onFailed: jest.fn() });
    stop();
    jest.advanceTimersByTime(1000);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('is sent at once when the app goes to the background', () => {
    const scheduler = createDeferredCommitScheduler();
    const send = jest.fn(() => Promise.resolve());
    const deleteNote = jest.fn();
    const { appState, change, listening } = fakeAppState();
    const stop = commitDecisionsWhenBackgrounded(appState, scheduler);
    scheduleDecision({ scheduler, applicationId: 'a', send, delayMs: 60_000, onFailed: jest.fn() });
    // A note delete keeps its own window: only decisions must go through.
    scheduler.schedule('note:1', deleteNote, 60_000);
    change('active');
    expect(send).not.toHaveBeenCalled();
    change('background');
    expect(send).toHaveBeenCalledTimes(1);
    expect(deleteNote).not.toHaveBeenCalled();
    expect(scheduler.isPending('note:1')).toBe(true);
    // Nothing is sent twice when the window would have closed.
    jest.advanceTimersByTime(60_000);
    expect(send).toHaveBeenCalledTimes(1);
    stop();
    expect(listening()).toBe(false);
  });

  it('is not sent while the app is only inactive (Control Center, an alert, the app switcher)', () => {
    const scheduler = createDeferredCommitScheduler();
    const send = jest.fn(() => Promise.resolve());
    const { appState, change } = fakeAppState();
    const stop = commitDecisionsWhenBackgrounded(appState, scheduler);
    const decision = scheduleDecision({ scheduler, applicationId: 'a', send, delayMs: 60_000, onFailed: jest.fn() });
    change('inactive');
    change('active');
    expect(send).not.toHaveBeenCalled();
    // Back from Control Center, Undo still works.
    expect(decision.undo()).toBe(true);
    scheduleDecision({ scheduler, applicationId: 'b', send, delayMs: 60_000, onFailed: jest.fn() });
    change('inactive');
    change('background');
    expect(send).toHaveBeenCalledTimes(1);
    stop();
  });

  describe('Undo pressed too late', () => {
    const t = (key: string, options?: Record<string, unknown>) => `${key}|${String(options?.name ?? '')}`;

    it('says the talent has been told, by name, once the decision was sent', () => {
      const scheduler = createDeferredCommitScheduler();
      const send = jest.fn(() => Promise.resolve());
      const toast = { showError: jest.fn() };
      const beforeNotify = jest.fn();
      const decision = scheduleDecision({ scheduler, applicationId: 'a', send, delayMs: 60_000, onFailed: jest.fn() });
      const action = undoAction({ decision, name: 'Omar', label: 'Undo', t, toast, beforeNotify });
      expect(action.label).toBe('Undo');
      commitPendingDecisions(scheduler);
      action.onPress();
      expect(toast.showError).toHaveBeenCalledWith('applications.decision.tooLateToUndo|Omar');
      // Not put back in the list: it stands.
      expect(beforeNotify).not.toHaveBeenCalled();
    });

    it('says nothing when the Undo is in time', () => {
      const scheduler = createDeferredCommitScheduler();
      const toast = { showError: jest.fn() };
      const beforeNotify = jest.fn();
      const decision = scheduleDecision({ scheduler, applicationId: 'a', send: jest.fn(() => Promise.resolve()), delayMs: 60_000, onFailed: jest.fn() });
      undoAction({ decision, name: 'Omar', label: 'Undo', t, toast, beforeNotify }).onPress();
      expect(toast.showError).not.toHaveBeenCalled();
      expect(beforeNotify).toHaveBeenCalledTimes(1);
    });
  });

  it('a failed save is reported, and the list hears of it', async () => {
    const scheduler = createDeferredCommitScheduler();
    const error = new Error('offline');
    const onFailed = jest.fn();
    const onCommitted = jest.fn();
    const events: DecisionEvent[] = [];
    const stop = onDecisionChange((e) => events.push(e));
    scheduleDecision({ scheduler, applicationId: 'a', send: () => Promise.reject(error), delayMs: 10, onCommitted, onFailed });
    jest.advanceTimersByTime(10);
    await flush();
    expect(onFailed).toHaveBeenCalledWith(error);
    expect(onCommitted).not.toHaveBeenCalled();
    expect(events.map((e) => e.kind)).toEqual([DecisionEvents.Pending, DecisionEvents.Failed]);
    stop();
  });

  it('commitPendingDecisions sends only decisions', () => {
    const scheduler = createDeferredCommitScheduler();
    const other = jest.fn();
    scheduler.schedule('saved:1', other, 1000);
    scheduler.schedule(decisionKey('a'), jest.fn(), 1000);
    expect(commitPendingDecisions(scheduler)).toBe(1);
    expect(other).not.toHaveBeenCalled();
  });
});
