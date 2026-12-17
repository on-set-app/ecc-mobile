import {
  SHEET_WATCHDOG_MS,
  dropSheet,
  initialSheetState,
  nextSheetState,
  sheetWatchdogMs,
  type SheetEvent,
  type SheetState,
} from './sheet-presentation';

const IOS = { waitsForNative: true };
const ANDROID = { waitsForNative: false };

function run(events: readonly SheetEvent[], options = IOS) {
  let state: SheetState = initialSheetState;
  const log: { refused: boolean; runPending: string }[] = [];
  for (const event of events) {
    const moved = nextSheetState(state, event, options);
    state = moved.state;
    log.push({ refused: moved.refused, runPending: moved.runPending });
  }
  return { state, log };
}

describe('confirm sheet lifecycle (iOS)', () => {
  it('opens and closes normally, keeping its Modal', () => {
    const { state, log } = run(['show', 'shown', 'hide', 'dismissed']);
    expect(state).toEqual({ phase: 'closed', generation: 0 });
    expect(log[3].runPending).toBe('now');
  });

  it('a late onDismiss does not close a sheet shown again before it (Cancel, then show)', () => {
    const { state, log } = run(['show', 'shown', 'hide', 'show', 'dismissed']);
    expect(state).toEqual({ phase: 'presenting', generation: 0 });
    expect(sheetWatchdogMs(state.phase, IOS)).toBe(SHEET_WATCHDOG_MS);
    expect(log[4].runPending).toBe('no');
  });

  it("a thrown-away host's onDismiss does not close the next sheet", () => {
    const { state, log } = run(['show', 'shown', 'hide', 'timeout', 'show', 'dismissed']);
    expect(state).toEqual({ phase: 'presenting', generation: 1 });
    expect(log[5].runPending).toBe('no');
  });

  it('a sheet iOS refused to present is reset with a fresh Modal (the stuck back button)', () => {
    // Add role on a live call: show() while the role builder sheet is up.
    // onShow never comes. Without the reset the sheet stayed "visible": an
    // empty screen-sized host over the project page that ate every touch.
    const { state, log } = run(['show']);
    expect(state.phase).toBe('presenting');
    expect(sheetWatchdogMs(state.phase, IOS)).toBe(SHEET_WATCHDOG_MS);

    const after = run(['show', 'timeout']);
    expect(after.state).toEqual({ phase: 'closed', generation: 1 });
    expect(after.log[1]).toEqual({ refused: true, runPending: 'no' });
    expect(log).toHaveLength(1);
  });

  it('a sheet that never reports leaving is replaced, and the chosen action still runs', () => {
    const { state, log } = run(['show', 'shown', 'hide', 'timeout']);
    expect(state).toEqual({ phase: 'closed', generation: 1 });
    // A frame later: the thrown-away controller may still be animating out.
    expect(log[3]).toEqual({ refused: false, runPending: 'nextFrame' });
  });

  it('waits for nothing while shown or closed', () => {
    expect(sheetWatchdogMs('shown', IOS)).toBeNull();
    expect(sheetWatchdogMs('closed', IOS)).toBeNull();
    // A late timeout on an open sheet changes nothing.
    expect(run(['show', 'shown', 'timeout']).state).toEqual({ phase: 'shown', generation: 0 });
  });

  it('a shown sheet iOS took down itself is closed and dropped', () => {
    // Its presenter was dismissed under it: no hide came first.
    const { state, log } = run(['show', 'shown', 'dismissed']);
    expect(state).toEqual({ phase: 'closed', generation: 0 });
    expect(log[2]).toEqual({ refused: true, runPending: 'no' });
    expect(sheetWatchdogMs(state.phase, IOS)).toBeNull();
    // And the next sheet presents normally.
    expect(run(['show', 'shown', 'dismissed', 'show']).state.phase).toBe('presenting');
  });

  it('a late onDismiss while presenting is still ignored', () => {
    const { state, log } = run(['show', 'dismissed']);
    expect(state.phase).toBe('presenting');
    expect(log[1]).toEqual({ refused: false, runPending: 'no' });
  });

  it('replacing what an open sheet says keeps it open', () => {
    expect(run(['show', 'shown', 'show']).state.phase).toBe('shown');
  });
});

describe('confirm sheet lifecycle (Android)', () => {
  it('opens and closes at once, with no watchdog', () => {
    expect(run(['show'], ANDROID).state.phase).toBe('shown');
    expect(run(['show', 'hide'], ANDROID).state).toEqual({ phase: 'closed', generation: 0 });
    expect(sheetWatchdogMs('presenting', ANDROID)).toBeNull();
  });
});

describe('dropSheet', () => {
  it('clears the sheet before telling the asker, so a sheet shown from onDismiss is kept', () => {
    let current: { title: string; onDismiss?: () => void } | null = null;
    const order: string[] = [];
    const clear = () => {
      order.push('clear');
      current = null;
    };
    current = {
      title: 'refused',
      onDismiss: () => {
        order.push('onDismiss');
        current = { title: 'next' };
      },
    };
    dropSheet(current, clear);
    expect(order).toEqual(['clear', 'onDismiss']);
    expect(current).toEqual({ title: 'next' });
  });

  it('just clears with no asker or no sheet', () => {
    const clear = jest.fn();
    dropSheet({}, clear);
    dropSheet(null, clear);
    expect(clear).toHaveBeenCalledTimes(2);
  });
});
