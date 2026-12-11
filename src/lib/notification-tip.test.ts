import { EMPTY_PRIMER_STATE, PRIMER_MAX_SHOWS, type PrimerState, type PushPermission } from './notification-primer';
import {
  EMPTY_TIP_SESSION,
  MOMENT_TIP_PLACEMENTS,
  NOTIFICATION_TIP_DISMISSALS_STORAGE_KEY,
  TIP_DISMISS_DAYS,
  TipActions,
  TipButtons,
  TipPlacements,
  claimTipSession,
  createTipDismissalStore,
  createTipSessionStore,
  decideNotificationTip,
  parseTipDismissals,
  primerHadItsChance,
  shouldClaimTipSession,
  triggerTipMoment,
  type TipDecisionInput,
  type TipPlacement,
} from './notification-tip';

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 11, 12, 0, 0);

const GRANTED: PushPermission = { status: 'granted', canAskAgain: true };
const UNDETERMINED: PushPermission = { status: 'undetermined', canAskAgain: true };
const DENIED_CAN_ASK: PushPermission = { status: 'denied', canAskAgain: true };
const DENIED_FINAL: PushPermission = { status: 'denied', canAskAgain: false };
const PRIMER_SEEN: PrimerState = { shows: 1, lastShownAt: NOW - DAY_MS };

function decide(overrides: Partial<TipDecisionInput> = {}) {
  return decideNotificationTip({
    permission: DENIED_FINAL,
    platform: 'ios',
    primer: PRIMER_SEEN,
    placement: TipPlacements.Inbox,
    dismissedAt: null,
    session: EMPTY_TIP_SESSION,
    now: NOW,
    ...overrides,
  });
}

const ALL_PLACEMENTS = Object.values(TipPlacements);

describe('primerHadItsChance', () => {
  test('not while the OS can still be asked and the primer has never opened', () => {
    expect(primerHadItsChance(UNDETERMINED, EMPTY_PRIMER_STATE)).toBe(false);
  });

  test('once the primer has auto-shown at least once', () => {
    expect(primerHadItsChance(UNDETERMINED, { shows: 1, lastShownAt: NOW })).toBe(true);
    expect(primerHadItsChance(UNDETERMINED, { shows: PRIMER_MAX_SHOWS, lastShownAt: NOW })).toBe(true);
  });

  test('once "Not now" was tapped on a primer the user opened themselves', () => {
    expect(primerHadItsChance(UNDETERMINED, { shows: 0, lastShownAt: NOW })).toBe(true);
  });

  test('always once the OS has an answer, because the primer will never auto-show again', () => {
    expect(primerHadItsChance(DENIED_CAN_ASK, EMPTY_PRIMER_STATE)).toBe(true);
    expect(primerHadItsChance(DENIED_FINAL, EMPTY_PRIMER_STATE)).toBe(true);
    expect(primerHadItsChance({ status: 'undetermined', canAskAgain: false }, EMPTY_PRIMER_STATE)).toBe(true);
  });
});

describe('decideNotificationTip — whether to show', () => {
  test.each(ALL_PLACEMENTS)('never when the permission API is unavailable (%s)', (placement) => {
    expect(decide({ permission: null, placement, session: triggerTipMoment(EMPTY_TIP_SESSION, placement) })).toEqual({
      show: false,
    });
  });

  test.each(ALL_PLACEMENTS)('never when notifications are on (%s)', (placement) => {
    expect(
      decide({ permission: GRANTED, placement, session: triggerTipMoment(EMPTY_TIP_SESSION, placement) }),
    ).toEqual({ show: false });
  });

  test('prompting placements wait for the first-run explainer to have had its chance', () => {
    const waiting: TipPlacement[] = [
      TipPlacements.Inbox,
      TipPlacements.Messages,
      TipPlacements.ProjectSubmitted,
      TipPlacements.ApplicationSent,
    ];
    for (const placement of waiting) {
      const session = triggerTipMoment(EMPTY_TIP_SESSION, placement);
      expect(decide({ permission: UNDETERMINED, primer: EMPTY_PRIMER_STATE, placement, session }).show).toBe(false);
      expect(decide({ permission: UNDETERMINED, primer: PRIMER_SEEN, placement, session }).show).toBe(true);
    }
  });

  test('the Settings row is a status, so it reads Off even before the explainer has shown', () => {
    expect(
      decide({ permission: UNDETERMINED, primer: EMPTY_PRIMER_STATE, placement: TipPlacements.Settings }),
    ).toEqual({ show: true, action: TipActions.Primer, button: TipButtons.TurnOn });
  });

  test('inbox and Settings ignore the session throttle and any dismissal', () => {
    const session = claimTipSession(EMPTY_TIP_SESSION, TipPlacements.Messages);
    for (const placement of [TipPlacements.Inbox, TipPlacements.Settings]) {
      expect(decide({ placement, session, dismissedAt: NOW - 1 }).show).toBe(true);
    }
  });
});

describe('decideNotificationTip — action and button', () => {
  test('undetermined → our explainer, "Turn on notifications"', () => {
    for (const platform of ['ios', 'android']) {
      expect(decide({ permission: UNDETERMINED, platform })).toEqual({
        show: true,
        action: TipActions.Primer,
        button: TipButtons.TurnOn,
      });
    }
  });

  test('Android denied but askable → the OS prompt directly, "Turn on notifications"', () => {
    expect(decide({ permission: DENIED_CAN_ASK, platform: 'android' })).toEqual({
      show: true,
      action: TipActions.AskOs,
      button: TipButtons.TurnOn,
    });
  });

  test('Android denied for good → Settings', () => {
    expect(decide({ permission: DENIED_FINAL, platform: 'android' })).toEqual({
      show: true,
      action: TipActions.OpenSettings,
      button: TipButtons.OpenSettings,
    });
  });

  test('iOS denied → Settings, whatever canAskAgain claims', () => {
    for (const permission of [DENIED_FINAL, DENIED_CAN_ASK]) {
      expect(decide({ permission, platform: 'ios' })).toEqual({
        show: true,
        action: TipActions.OpenSettings,
        button: TipButtons.OpenSettings,
      });
    }
  });

  test('undetermined but the OS will not ask → Settings', () => {
    expect(decide({ permission: { status: 'undetermined', canAskAgain: false }, platform: 'android' })).toEqual({
      show: true,
      action: TipActions.OpenSettings,
      button: TipButtons.OpenSettings,
    });
  });
});

describe('decideNotificationTip — moment tips', () => {
  test('the moment placements are the three "after you did something" ones', () => {
    expect([...MOMENT_TIP_PLACEMENTS].sort()).toEqual(
      [TipPlacements.ApplicationSent, TipPlacements.Messages, TipPlacements.ProjectSubmitted].sort(),
    );
  });

  test('the application tip only appears after an application was sent this session', () => {
    expect(decide({ placement: TipPlacements.ApplicationSent }).show).toBe(false);
    const session = triggerTipMoment(EMPTY_TIP_SESSION, TipPlacements.ApplicationSent);
    expect(decide({ placement: TipPlacements.ApplicationSent, session }).show).toBe(true);
  });

  test('Messages and the submitted screen need no trigger', () => {
    expect(decide({ placement: TipPlacements.Messages }).show).toBe(true);
    expect(decide({ placement: TipPlacements.ProjectSubmitted }).show).toBe(true);
  });

  test('at most one moment tip per session, across placements', () => {
    const session = claimTipSession(EMPTY_TIP_SESSION, TipPlacements.Messages);
    expect(decide({ placement: TipPlacements.Messages, session }).show).toBe(true);
    expect(decide({ placement: TipPlacements.ProjectSubmitted, session }).show).toBe(false);
    const sent = triggerTipMoment(session, TipPlacements.ApplicationSent);
    expect(decide({ placement: TipPlacements.ApplicationSent, session: sent }).show).toBe(false);
  });

  test('only a moment tip that is showing on the focused screen takes the slot', () => {
    const shown = decide({ placement: TipPlacements.Messages });
    expect(shown.show).toBe(true);
    const claims = (focused: boolean, placement: TipPlacement = TipPlacements.Messages, decision = shown) =>
      shouldClaimTipSession({ decision, placement, focused });
    expect(claims(true)).toBe(true);
    // Tab screens stay mounted: a tab the user is not looking at must not
    // use up the session's one moment tip.
    expect(claims(false)).toBe(false);
    expect(claims(true, TipPlacements.Messages, { show: false })).toBe(false);
    // The always-on placements never take it.
    expect(claims(true, TipPlacements.Inbox)).toBe(false);
    expect(claims(true, TipPlacements.Settings)).toBe(false);
  });

  test('the first claim wins; a later claim changes nothing', () => {
    const first = claimTipSession(EMPTY_TIP_SESSION, TipPlacements.ProjectSubmitted);
    const second = claimTipSession(first, TipPlacements.Messages);
    expect(second.claimedBy).toBe(TipPlacements.ProjectSubmitted);
    expect(second).toBe(first);
  });

  test('always-on placements never take the session slot', () => {
    expect(claimTipSession(EMPTY_TIP_SESSION, TipPlacements.Inbox)).toBe(EMPTY_TIP_SESSION);
    expect(claimTipSession(EMPTY_TIP_SESSION, TipPlacements.Settings)).toBe(EMPTY_TIP_SESSION);
  });

  test('a dismissed moment tip stays away for 30 days, then may return', () => {
    expect(TIP_DISMISS_DAYS).toBe(30);
    const placement = TipPlacements.Messages;
    expect(decide({ placement, dismissedAt: NOW }).show).toBe(false);
    expect(decide({ placement, dismissedAt: NOW - 29 * DAY_MS }).show).toBe(false);
    expect(decide({ placement, dismissedAt: NOW - 30 * DAY_MS + 1 }).show).toBe(false);
    expect(decide({ placement, dismissedAt: NOW - 30 * DAY_MS }).show).toBe(true);
  });
});

describe('parseTipDismissals', () => {
  test('reads a stored map and drops unknown placements and bad values', () => {
    const raw = JSON.stringify({ messages: 5, 'project-submitted': 'x', inbox: 9, nope: 3, 'application-sent': -1 });
    expect(parseTipDismissals(raw)).toEqual({ messages: 5 });
  });

  test.each([null, '', 'not json', '[]', '3', 'null'])('malformed (%p) reads as nothing dismissed', (raw) => {
    expect(parseTipDismissals(raw)).toEqual({});
  });
});

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: jest.fn(async (key: string) => data.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      data.set(key, value);
    }),
  };
}

describe('createTipDismissalStore', () => {
  test('dismissing stamps the injected clock under the named key, per placement', async () => {
    const storage = memoryStorage();
    let now = NOW;
    const store = createTipDismissalStore({ storage, now: () => now });

    expect(await store.read()).toEqual({});
    await store.dismiss(TipPlacements.Messages);
    now = NOW + DAY_MS;
    await store.dismiss(TipPlacements.ProjectSubmitted);

    expect(JSON.parse(storage.data.get(NOTIFICATION_TIP_DISMISSALS_STORAGE_KEY) ?? '')).toEqual({
      messages: NOW,
      'project-submitted': NOW + DAY_MS,
    });
    expect(await store.read()).toEqual({ messages: NOW, 'project-submitted': NOW + DAY_MS });
  });

  test('a dismissal hides only its own placement, and only for 30 days', async () => {
    const storage = memoryStorage();
    let now = NOW;
    const store = createTipDismissalStore({ storage, now: () => now });
    const dismissals = await store.dismiss(TipPlacements.Messages);

    expect(decide({ placement: TipPlacements.Messages, dismissedAt: dismissals.messages ?? null, now }).show).toBe(false);
    expect(
      decide({
        placement: TipPlacements.ProjectSubmitted,
        dismissedAt: dismissals[TipPlacements.ProjectSubmitted] ?? null,
        now,
      }).show,
    ).toBe(true);

    now = NOW + TIP_DISMISS_DAYS * DAY_MS;
    const later = await store.read();
    expect(decide({ placement: TipPlacements.Messages, dismissedAt: later.messages ?? null, now }).show).toBe(true);
  });

  test('two dismissals at once both land', async () => {
    const storage = memoryStorage();
    const store = createTipDismissalStore({ storage, now: () => NOW });
    await Promise.all([store.dismiss(TipPlacements.Messages), store.dismiss(TipPlacements.ApplicationSent)]);
    expect(Object.keys(await store.read()).sort()).toEqual(['application-sent', 'messages']);
  });

  test('a failing storage still returns the dismissal for this session', async () => {
    const storage = {
      getItem: jest.fn(async () => {
        throw new Error('disk');
      }),
      setItem: jest.fn(async () => {
        throw new Error('disk');
      }),
    };
    const store = createTipDismissalStore({ storage, now: () => NOW });
    expect(await store.read()).toEqual({});
    expect(await store.dismiss(TipPlacements.Messages)).toEqual({ messages: NOW });
  });
});

describe('createTipSessionStore', () => {
  test('holds one claim for the session and tells subscribers', () => {
    const store = createTipSessionStore();
    const listener = jest.fn();
    const unsubscribe = store.subscribe(listener);

    expect(store.getSnapshot()).toBe(EMPTY_TIP_SESSION);
    store.claim(TipPlacements.Messages);
    expect(store.getSnapshot().claimedBy).toBe(TipPlacements.Messages);
    expect(listener).toHaveBeenCalledTimes(1);

    store.claim(TipPlacements.ProjectSubmitted);
    store.claim(TipPlacements.Messages);
    expect(store.getSnapshot().claimedBy).toBe(TipPlacements.Messages);
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    store.trigger(TipPlacements.ApplicationSent);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().triggered).toEqual([TipPlacements.ApplicationSent]);
  });

  test('triggering twice keeps one entry and one notification', () => {
    const store = createTipSessionStore();
    const listener = jest.fn();
    store.subscribe(listener);
    store.trigger(TipPlacements.ApplicationSent);
    store.trigger(TipPlacements.ApplicationSent);
    expect(store.getSnapshot().triggered).toEqual([TipPlacements.ApplicationSent]);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
