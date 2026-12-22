import { AA_NORMAL_TEXT, contrastRatio } from './contrast';
import {
  SHEET_PILL_HEIGHT,
  formSheetVerbState,
  sendButtonLook,
  SHEET_BAR_GAP,
  SHEET_BAR_PADDING,
  SHEET_BAR_TITLE_MIN_SHARE,
  SHEET_PILL_PRESSED_SCALE,
  sheetBarLayout,
  sheetActionLook,
  sheetFillColor,
  sheetInkColor,
  type SheetActionInput,
  type SheetActionLook,
} from './sheet-action';
import type { Scheme } from './theme';
import { MIN_TOUCH_TARGET, color } from './tokens';

const SCHEMES: Scheme[] = ['light', 'dark'];

describe('sheet primary action (decision 10)', () => {
  it('is the primary Button: accent fill, ink label, accentPressed when pressed', () => {
    const look = sheetActionLook({ prominent: true });
    expect(look).toMatchObject({
      shape: 'pill',
      fill: 'accent',
      pressedFill: 'accentPressed',
      ink: 'accentContrast',
      weight: '600',
      pressable: true,
      spinner: false,
    });
  });

  it('draws a destructive confirm as a red pill', () => {
    expect(sheetActionLook({ prominent: true, tone: 'danger' })).toMatchObject({
      shape: 'pill',
      fill: 'danger',
      ink: 'dangerContrast',
    });
  });

  it('mutes a disabled verb but keeps the pill (never hidden)', () => {
    for (const tone of ['primary', 'danger'] as const) {
      expect(sheetActionLook({ prominent: true, tone, disabled: true })).toMatchObject({
        shape: 'pill',
        fill: 'chip',
        ink: 'textTertiary',
        pressable: false,
      });
    }
  });

  it('keeps the fill while busy and swaps the label for a spinner', () => {
    expect(sheetActionLook({ prominent: true, busy: true })).toMatchObject({
      shape: 'pill',
      fill: 'accent',
      spinner: true,
      pressable: false,
    });
  });

  it('keeps the fill while busy even when the caller also disables it', () => {
    for (const tone of ['primary', 'danger'] as const) {
      const look = sheetActionLook({ prominent: true, tone, disabled: true, busy: true });
      expect(look.fill).toBe(tone === 'danger' ? 'danger' : 'accent');
      expect(look).toMatchObject({ spinner: true, pressable: false });
    }
  });

  it('gives every enabled pill press feedback, the destructive one included', () => {
    for (const tone of ['primary', 'danger'] as const) {
      const look = sheetActionLook({ prominent: true, tone });
      expect(look.pressedScale).toBe(SHEET_PILL_PRESSED_SCALE);
      expect(look.pressedScale).toBeLessThan(1);
    }
    expect(sheetActionLook({ prominent: false }).pressedScale).toBe(1);
  });

  it('leaves Cancel and other bar actions as plain text', () => {
    expect(sheetActionLook({ prominent: false })).toMatchObject({ shape: 'text', fill: null, ink: 'textPrimary', weight: '400' });
    expect(sheetActionLook({ prominent: false, tone: 'danger' }).ink).toBe('danger');
    expect(sheetActionLook({ prominent: false, disabled: true }).ink).toBe('textTertiary');
  });

  it('is at least 44 pt and fits inside the 48 pt hit box', () => {
    expect(SHEET_PILL_HEIGHT).toBeGreaterThanOrEqual(44);
    expect(SHEET_PILL_HEIGHT).toBeLessThanOrEqual(MIN_TOUCH_TARGET);
  });
});

describe('sheet action contrast (AA, both schemes)', () => {
  const pills: SheetActionInput[] = [
    { prominent: true },
    { prominent: true, busy: true },
    { prominent: true, tone: 'danger' },
    { prominent: true, disabled: true },
    { prominent: true, tone: 'danger', disabled: true },
    { prominent: true, disabled: true, busy: true },
    { prominent: true, tone: 'danger', busy: true },
  ];
  const label = (input: SheetActionInput) => JSON.stringify(input);

  it.each(SCHEMES.flatMap((scheme) => pills.map((input) => [scheme, label(input), input] as const)))(
    '%s %s: label on fill and on pressed fill',
    (scheme, _name, input) => {
      const look: SheetActionLook = sheetActionLook(input);
      const ink = sheetInkColor(look.ink, scheme);
      expect(look.fill).not.toBeNull();
      expect(look.pressedFill).not.toBeNull();
      if (!look.fill || !look.pressedFill) return;
      expect(contrastRatio(ink, sheetFillColor(look.fill, scheme))).toBeGreaterThanOrEqual(AA_NORMAL_TEXT);
      expect(contrastRatio(ink, sheetFillColor(look.pressedFill, scheme))).toBeGreaterThanOrEqual(AA_NORMAL_TEXT);
    },
  );

  // Text actions sit on the sheet: bg for FormSheet / SheetHeader, surface
  // for ConfirmSheet and the drawn picker sheets.
  const texts: SheetActionInput[] = [
    { prominent: false },
    { prominent: false, tone: 'danger' },
    { prominent: false, disabled: true },
  ];
  it.each(
    SCHEMES.flatMap((scheme) =>
      (['bg', 'surface'] as const).flatMap((ground) => texts.map((input) => [scheme, ground, label(input), input] as const)),
    ),
  )('%s text action on %s %s', (scheme, ground, _name, input) => {
    const look = sheetActionLook(input);
    expect(contrastRatio(sheetInkColor(look.ink, scheme), color[ground][scheme])).toBeGreaterThanOrEqual(AA_NORMAL_TEXT);
  });

  it('reads its fills and inks from the tokens, not new colours', () => {
    for (const scheme of SCHEMES) {
      expect(sheetFillColor('accent', scheme)).toBe(color.accent[scheme]);
      expect(sheetInkColor('accentContrast', scheme)).toBe(color.accentContrast[scheme]);
      expect(sheetFillColor('danger', scheme)).toBe(color.danger[scheme]);
      expect(sheetInkColor('dangerContrast', scheme)).toBe(color.dangerContrast[scheme]);
      expect(sheetFillColor('chip', scheme)).toBe(color.chip[scheme]);
      expect(sheetInkColor('textTertiary', scheme)).toBe(color.text.tertiary[scheme]);
    }
  });
});

describe('FormSheet verb state', () => {
  it('shows the spinner when the sheet is busy and the verb does not say otherwise', () => {
    expect(formSheetVerbState({}, true)).toEqual({ busy: true, disabled: true });
    expect(sheetActionLook({ prominent: true, ...formSheetVerbState({}, true) }).fill).toBe('accent');
  });

  it('follows the verb when it states busy', () => {
    expect(formSheetVerbState({ busy: true }, true)).toEqual({ busy: true, disabled: true });
    expect(formSheetVerbState({ busy: false }, true)).toEqual({ busy: false, disabled: true });
  });

  it('mutes a verb the screen disables', () => {
    expect(formSheetVerbState({ disabled: true }, false)).toEqual({ busy: false, disabled: true });
    expect(formSheetVerbState({}, false)).toEqual({ busy: false, disabled: false });
  });
});

describe('chat send button', () => {
  it('is the filled primary when there is something to send', () => {
    expect(sendButtonLook({ canSend: true, sending: false })).toMatchObject({ fill: 'accent', ink: 'accentContrast', pressable: true });
  });

  it('is the dimmed gold disc, not hidden, when there is nothing to send', () => {
    expect(sendButtonLook({ canSend: false, sending: false })).toMatchObject({ shape: 'pill', fill: 'accent', ink: 'accentContrast', pressable: false, dimmed: true });
    expect(sendButtonLook({ canSend: true, sending: false }).dimmed).toBe(false);
  });

  it('keeps the fill with a spinner while sending', () => {
    expect(sendButtonLook({ canSend: false, sending: true })).toMatchObject({ fill: 'accent', spinner: true, pressable: false });
  });
});

describe('sheet bar layout', () => {
  // 375 pt phone, BookingReasonSheet: "Keep booking" ~105 pt leading and a
  // "Cancel booking" pill ~150 pt trailing around "Cancel this booking?".
  const PHONE = 375;
  const inner = PHONE - 2 * SHEET_BAR_PADDING - 2 * SHEET_BAR_GAP;
  const titleWidth = (side: number) => inner - 2 * side;

  it('keeps the title at least a third of the bar on a narrow phone; the sides give way', () => {
    const { side, cap } = sheetBarLayout(PHONE, 105, 150);
    expect(cap).toBeDefined();
    expect(side).toBeLessThan(150);
    expect(titleWidth(side)).toBeGreaterThanOrEqual(Math.floor(inner * SHEET_BAR_TITLE_MIN_SHARE));
    // Neither side may grow past the cap either.
    expect(titleWidth(cap ?? 0)).toBeGreaterThanOrEqual(Math.floor(inner * SHEET_BAR_TITLE_MIN_SHARE));
  });

  it('takes the wider side for both when there is room, so the title stays centred', () => {
    expect(sheetBarLayout(PHONE, 60, 96).side).toBe(96);
    expect(sheetBarLayout(PHONE, 90, 70).side).toBe(90);
  });

  it('never drops below one touch target (an empty side)', () => {
    expect(sheetBarLayout(PHONE, 0, 0).side).toBe(MIN_TOUCH_TARGET);
  });

  it('is uncapped until the bar has been measured', () => {
    expect(sheetBarLayout(0, 105, 150)).toEqual({ side: 150, cap: undefined });
  });
});
