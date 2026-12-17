import {
  SHEET_WATCHDOG_MS,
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
  const log: { refused: boolean; runPending: boolean }[] = [];
  for (const event of events) {
    const moved = nextSheetState(state, event, options);
    state = moved.state;
    log.push({ refused: moved.refused, runPending: moved.runPending });
  }
  return { state, log };
}

describe('confirm sheet lifecycle (iOS)', () => {
  it('opens and closes normally, keeping its Modal', () => {
    expect(run(['show', 'shown', 'hide', 'dismissed']).state).toEqual({ phase: 'closed', generation: 0 });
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
    expect(after.log[1]).toEqual({ refused: true, runPending: false });
    expect(log).toHaveLength(1);
  });

  it('a sheet that never reports leaving is replaced, and the chosen action still runs', () => {
    const { state, log } = run(['show', 'shown', 'hide', 'timeout']);
    expect(state).toEqual({ phase: 'closed', generation: 1 });
    expect(log[3]).toEqual({ refused: false, runPending: true });
  });

  it('waits for nothing while shown or closed', () => {
    expect(sheetWatchdogMs('shown', IOS)).toBeNull();
    expect(sheetWatchdogMs('closed', IOS)).toBeNull();
    // A late timeout on an open sheet changes nothing.
    expect(run(['show', 'shown', 'timeout']).state).toEqual({ phase: 'shown', generation: 0 });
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
