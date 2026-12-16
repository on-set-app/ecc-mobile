import {
  ICON_APPEAR_MOTION,
  ICON_SELECT_MOTION,
  IconEffects,
  IconGlyphs,
  iconMountMotion,
  iconSelectMotion,
  iconTriggerMotion,
  IconMotions,
  entrancePlaysOnMount,
  isTabSelected,
  nextSelectTrigger,
  type IconEffect,
  type IconGlyph,
  type IconMotion,
  type IconTrigger,
} from './icon-motion';

const select = { wasSelected: false, isSelected: true, reduceMotion: false };

describe('iconSelectMotion', () => {
  it('bounces the SF Symbol on iOS when a tab becomes selected', () => {
    expect(iconSelectMotion({ ...select, platform: 'ios' })).toBe(IconMotions.SymbolBounce);
  });

  it('springs the glyph on Android when a tab becomes selected', () => {
    expect(iconSelectMotion({ ...select, platform: 'android' })).toBe(IconMotions.ScaleSpring);
  });

  it('does nothing on web', () => {
    expect(iconSelectMotion({ ...select, platform: 'web' })).toBe(IconMotions.None);
  });

  it('never moves under Reduce Motion', () => {
    for (const platform of ['ios', 'android', 'web']) {
      expect(iconSelectMotion({ ...select, platform, reduceMotion: true })).toBe(IconMotions.None);
    }
  });

  it('does not replay while the tab stays selected (re-render, first mount)', () => {
    for (const platform of ['ios', 'android']) {
      expect(
        iconSelectMotion({ platform, reduceMotion: false, wasSelected: true, isSelected: true }),
      ).toBe(IconMotions.None);
    }
  });

  it('does not play on deselection or while unselected', () => {
    for (const platform of ['ios', 'android']) {
      expect(
        iconSelectMotion({ platform, reduceMotion: false, wasSelected: true, isSelected: false }),
      ).toBe(IconMotions.None);
      expect(
        iconSelectMotion({ platform, reduceMotion: false, wasSelected: false, isSelected: false }),
      ).toBe(IconMotions.None);
    }
  });
});

describe('isTabSelected', () => {
  it('is true only for the tab navigator\'s focused route', () => {
    expect(isTabSelected({ focusedRouteKey: 'hub-1', routeKey: 'hub-1' })).toBe(true);
    expect(isTabSelected({ focusedRouteKey: 'hub-1', routeKey: 'me-1' })).toBe(false);
  });

  it('is false when the navigator has no focused route', () => {
    expect(isTabSelected({ focusedRouteKey: undefined, routeKey: 'hub-1' })).toBe(false);
  });
});

describe('select motion over a session', () => {
  const ROUTE = 'messages-1';

  /** Motions the Messages icon plays as the tab navigator's focused key changes. */
  function play(platform: string, initialKey: string, laterKeys: string[]): IconMotion[] {
    let wasSelected = isTabSelected({ focusedRouteKey: initialKey, routeKey: ROUTE });
    return laterKeys.map((focusedRouteKey) => {
      const isSelected = isTabSelected({ focusedRouteKey, routeKey: ROUTE });
      const motion = iconSelectMotion({ platform, reduceMotion: false, wasSelected, isSelected });
      wasSelected = isSelected;
      return motion;
    });
  }

  it('plays once when the tab is selected, and again after leaving and coming back', () => {
    expect(play('ios', 'hub-1', [ROUTE, ROUTE, 'hub-1', ROUTE])).toEqual([
      IconMotions.SymbolBounce,
      IconMotions.None,
      IconMotions.None,
      IconMotions.SymbolBounce,
    ]);
  });

  it('plays nothing on first mount of the already-selected tab', () => {
    expect(play('ios', ROUTE, [ROUTE])).toEqual([IconMotions.None]);
  });

  it('plays nothing when the tabs lose and regain focus (pushed screen, modal)', () => {
    // A screen pushed over the tabs does not change the tab navigator's
    // state: the focused key is the same before, during and after, however
    // many times the bar re-renders.
    for (const platform of ['ios', 'android']) {
      expect(play(platform, ROUTE, [ROUTE, ROUTE, ROUTE])).toEqual([
        IconMotions.None,
        IconMotions.None,
        IconMotions.None,
      ]);
    }
  });
});

describe('ICON_SELECT_MOTION', () => {
  it('stays short and subtle', () => {
    expect(ICON_SELECT_MOTION.springDurationMs).toBeLessThanOrEqual(250);
    expect(ICON_SELECT_MOTION.springFromScale).toBeGreaterThanOrEqual(0.8);
    expect(ICON_SELECT_MOTION.springFromScale).toBeLessThan(1);
    expect(ICON_SELECT_MOTION.springDampingRatio).toBeLessThanOrEqual(1);
  });
});

describe('iconTriggerMotion', () => {
  const bounce = { effect: IconEffects.Bounce, reduceMotion: false };

  it('bounces an SF Symbol natively on iOS, and springs it on Android', () => {
    const change = { ...bounce, glyph: IconGlyphs.SfSymbol, previous: null, current: 1 };
    expect(iconTriggerMotion({ ...change, platform: 'ios' })).toBe(IconMotions.SymbolBounce);
    expect(iconTriggerMotion({ ...change, platform: 'android' })).toBe(IconMotions.ScaleSpring);
  });

  it('springs a custom glyph on both platforms (no native effect for SVGs)', () => {
    const change = { ...bounce, glyph: IconGlyphs.Custom, previous: 0, current: 1 };
    expect(iconTriggerMotion({ ...change, platform: 'ios' })).toBe(IconMotions.ScaleSpring);
    expect(iconTriggerMotion({ ...change, platform: 'android' })).toBe(IconMotions.ScaleSpring);
  });

  it('plays the entrance for the appear effect, whatever the glyph', () => {
    for (const glyph of [IconGlyphs.SfSymbol, IconGlyphs.Custom]) {
      for (const platform of ['ios', 'android']) {
        expect(
          iconTriggerMotion({
            platform,
            glyph,
            effect: IconEffects.Appear,
            reduceMotion: false,
            previous: null,
            current: 'approved',
          }),
        ).toBe(IconMotions.AppearIn);
      }
    }
  });

  it('does nothing on web', () => {
    for (const effect of [IconEffects.Bounce, IconEffects.Appear]) {
      expect(
        iconTriggerMotion({
          platform: 'web',
          effect,
          glyph: IconGlyphs.Custom,
          reduceMotion: false,
          previous: 0,
          current: 1,
        }),
      ).toBe(IconMotions.None);
    }
  });

  it('never moves under Reduce Motion', () => {
    for (const platform of ['ios', 'android', 'web']) {
      for (const effect of [IconEffects.Bounce, IconEffects.Appear]) {
        for (const glyph of [IconGlyphs.SfSymbol, IconGlyphs.Custom]) {
          expect(
            iconTriggerMotion({ platform, effect, glyph, reduceMotion: true, previous: 0, current: 1 }),
          ).toBe(IconMotions.None);
        }
      }
    }
  });

  it('is silent on a re-render with the same trigger', () => {
    for (const same of [1, 'approved', true]) {
      expect(
        iconTriggerMotion({
          ...bounce,
          platform: 'ios',
          glyph: IconGlyphs.Custom,
          previous: same,
          current: same,
        }),
      ).toBe(IconMotions.None);
    }
  });

  it('is silent when the trigger turns off (deselect, a state that is not a success)', () => {
    for (const off of [null, undefined, false]) {
      expect(
        iconTriggerMotion({
          ...bounce,
          platform: 'android',
          glyph: IconGlyphs.Custom,
          previous: 'approved',
          current: off,
        }),
      ).toBe(IconMotions.None);
    }
  });

  it('plays on a change from one "on" value to another (in review → approved)', () => {
    expect(
      iconTriggerMotion({
        ...bounce,
        platform: 'android',
        glyph: IconGlyphs.Custom,
        previous: 'inReview',
        current: 'approved',
      }),
    ).toBe(IconMotions.ScaleSpring);
  });

  it('treats 0 as a counter value, not as off', () => {
    expect(
      iconTriggerMotion({
        ...bounce,
        platform: 'android',
        glyph: IconGlyphs.Custom,
        previous: null,
        current: 0,
      }),
    ).toBe(IconMotions.ScaleSpring);
  });
});

describe('iconMountMotion', () => {
  const base = { reduceMotion: false, glyph: IconGlyphs.Custom };

  it('is silent on mount by default (select, success)', () => {
    for (const platform of ['ios', 'android']) {
      for (const effect of [IconEffects.Bounce, IconEffects.Appear]) {
        expect(iconMountMotion({ ...base, platform, effect, playOnMount: false })).toBe(
          IconMotions.None,
        );
      }
    }
  });

  it('plays the entrance on mount when the case asks (empty state, success screen)', () => {
    for (const platform of ['ios', 'android']) {
      expect(
        iconMountMotion({ ...base, platform, effect: IconEffects.Appear, playOnMount: true }),
      ).toBe(IconMotions.AppearIn);
    }
  });

  it('never plays on mount under Reduce Motion or on web', () => {
    expect(
      iconMountMotion({ ...base, platform: 'ios', effect: IconEffects.Appear, playOnMount: true, reduceMotion: true }),
    ).toBe(IconMotions.None);
    expect(
      iconMountMotion({ ...base, platform: 'web', effect: IconEffects.Appear, playOnMount: true }),
    ).toBe(IconMotions.None);
  });
});

describe('nextSelectTrigger', () => {
  it('bumps the trigger when a press selects the tile', () => {
    expect(nextSelectTrigger({ trigger: 0, armed: true, wasSelected: false, isSelected: true })).toEqual(
      { trigger: 1, armed: false },
    );
  });

  it('stays silent for a selection nobody pressed for (restored picks after mount)', () => {
    expect(nextSelectTrigger({ trigger: 0, armed: false, wasSelected: false, isSelected: true })).toEqual(
      { trigger: 0, armed: false },
    );
  });

  it('stays silent on deselect, and disarms', () => {
    expect(nextSelectTrigger({ trigger: 3, armed: true, wasSelected: true, isSelected: false })).toEqual(
      { trigger: 3, armed: false },
    );
  });

  it('drops the arm on the render after a press that selected nothing (one-shot per press)', () => {
    expect(nextSelectTrigger({ trigger: 2, armed: true, wasSelected: false, isSelected: false })).toEqual(
      { trigger: 2, armed: false },
    );
    expect(nextSelectTrigger({ trigger: 2, armed: false, wasSelected: true, isSelected: true })).toEqual(
      { trigger: 2, armed: false },
    );
  });
});

describe('a selectable tile over a session', () => {
  type Step = { press: boolean; selected: boolean };

  /** Motions a tile's custom glyph plays as presses and selection arrive. */
  function play(
    platform: string,
    initiallySelected: boolean,
    steps: Step[],
    reduceMotion = false,
  ): IconMotion[] {
    let state = { trigger: 0, armed: false };
    let wasSelected = initiallySelected;
    return steps.map(({ press, selected }) => {
      if (press) state = { ...state, armed: true };
      const previous: IconTrigger = state.trigger;
      state = nextSelectTrigger({ ...state, wasSelected, isSelected: selected });
      wasSelected = selected;
      return iconTriggerMotion({
        platform,
        reduceMotion,
        effect: IconEffects.Bounce,
        glyph: IconGlyphs.Custom,
        previous,
        current: state.trigger,
      });
    });
  }

  it('plays once per selecting press, and again after a deselect and reselect', () => {
    expect(
      play('ios', false, [
        { press: true, selected: true },
        { press: false, selected: true },
        { press: true, selected: false },
        { press: true, selected: true },
      ]),
    ).toEqual([IconMotions.ScaleSpring, IconMotions.None, IconMotions.None, IconMotions.ScaleSpring]);
  });

  it('plays nothing for a tile mounted selected, or selected by a restore', () => {
    expect(play('android', true, [{ press: false, selected: true }])).toEqual([IconMotions.None]);
    expect(play('android', false, [{ press: false, selected: true }])).toEqual([IconMotions.None]);
  });

  it('plays nothing for a press that never selects (a bookmark that navigates)', () => {
    expect(
      play('ios', false, [
        { press: true, selected: false },
        { press: true, selected: false },
      ]),
    ).toEqual([IconMotions.None, IconMotions.None]);
  });

  it('plays nothing under Reduce Motion', () => {
    expect(play('ios', false, [{ press: true, selected: true }], true)).toEqual([IconMotions.None]);
  });

  it('press, no selection, then selected by restore → still', () => {
    // A press at the cap (or a failed save) selects nothing; a later restore
    // or server refresh that selects the tile must not bounce it.
    expect(
      play('android', false, [
        { press: true, selected: false },
        { press: false, selected: true },
      ]),
    ).toEqual([IconMotions.None, IconMotions.None]);
  });
});

describe('ICON_APPEAR_MOTION', () => {
  it('is a gentle fade with a barely-there scale', () => {
    expect(ICON_APPEAR_MOTION.fromOpacity).toBe(0);
    expect(ICON_APPEAR_MOTION.fromScale).toBeGreaterThanOrEqual(0.9);
    expect(ICON_APPEAR_MOTION.fromScale).toBeLessThan(1);
  });
});

// Keeps the exported unions honest: every effect × glyph pair resolves.
describe('effect × glyph coverage', () => {
  it('resolves every pair on every platform without throwing', () => {
    const effects: IconEffect[] = Object.values(IconEffects);
    const glyphs: IconGlyph[] = Object.values(IconGlyphs);
    for (const platform of ['ios', 'android', 'web']) {
      for (const effect of effects) {
        for (const glyph of glyphs) {
          expect(Object.values(IconMotions)).toContain(
            iconTriggerMotion({ platform, effect, glyph, reduceMotion: false, previous: 0, current: 1 }),
          );
        }
      }
    }
  });
});

describe('entrancePlaysOnMount', () => {
  it('plays the first time the art is shown', () => {
    expect(entrancePlaysOnMount({ entrance: true, shownBefore: false })).toBe(true);
  });

  it('does not replay when the art remounts (rotate, text size, error view and back)', () => {
    expect(entrancePlaysOnMount({ entrance: true, shownBefore: true })).toBe(false);
  });

  it('never plays when the case has no entrance', () => {
    expect(entrancePlaysOnMount({ entrance: false, shownBefore: false })).toBe(false);
  });
});
