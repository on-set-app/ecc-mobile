import { color } from '../design/tokens';
import { glassAllowed, materialKind, MaterialKinds, putsChildrenOnGlass, veilMidpoint } from './material';

const BOOLS = [true, false] as const;

function everySetting(platforms: readonly string[]) {
  return platforms.flatMap((platform) =>
    BOOLS.flatMap((glassAvailable) =>
      BOOLS.flatMap((reduceTransparency) =>
        BOOLS.map((increaseContrast) => ({ platform, glassAvailable, reduceTransparency, increaseContrast })),
      ),
    ),
  );
}

const IOS_GLASS = { platform: 'ios', glassAvailable: true, reduceTransparency: false, increaseContrast: false };

describe('materialKind', () => {
  it('is Liquid Glass on iOS 26+ with transparency allowed', () => {
    expect(materialKind(IOS_GLASS)).toBe(MaterialKinds.Glass);
  });

  it('is the veil alone inside another glass surface (never glass on glass)', () => {
    expect(materialKind(IOS_GLASS, true)).toBe(MaterialKinds.Veil);
  });

  it('is solid on older iOS', () => {
    expect(materialKind({ ...IOS_GLASS, glassAvailable: false })).toBe(MaterialKinds.Solid);
  });

  it('is solid with Reduce Transparency or Increase Contrast, inside glass or not', () => {
    for (const [reduceTransparency, increaseContrast] of [
      [true, false],
      [false, true],
      [true, true],
    ] as const) {
      for (const inside of BOOLS) {
        expect(materialKind({ ...IOS_GLASS, reduceTransparency, increaseContrast }, inside)).toBe(
          MaterialKinds.Solid,
        );
      }
    }
  });

  it('is always solid on Android and web, whatever the flags say', () => {
    for (const settings of everySetting(['android', 'web'])) {
      expect(materialKind(settings)).toBe(MaterialKinds.Solid);
      expect(materialKind(settings, true)).toBe(MaterialKinds.Solid);
    }
  });

  it('allows glass in exactly one case of every combination', () => {
    const allowed = everySetting(['ios', 'android', 'web']).filter(glassAllowed);
    expect(allowed).toEqual([IOS_GLASS]);
  });
});

describe('putsChildrenOnGlass', () => {
  it('is true for glass and veil, false for solid', () => {
    expect(putsChildrenOnGlass(MaterialKinds.Glass)).toBe(true);
    expect(putsChildrenOnGlass(MaterialKinds.Veil)).toBe(true);
    expect(putsChildrenOnGlass(MaterialKinds.Solid)).toBe(false);
  });
});

describe('parts repeated per row', () => {
  it('never mount their own glass: the veil where glass is allowed', () => {
    expect(materialKind(IOS_GLASS, false, false)).toBe(MaterialKinds.Veil);
    expect(materialKind(IOS_GLASS, true, false)).toBe(MaterialKinds.Veil);
  });

  it('stay on the solid twin where glass is not allowed', () => {
    expect(materialKind({ ...IOS_GLASS, reduceTransparency: true }, false, false)).toBe(MaterialKinds.Solid);
    expect(materialKind({ ...IOS_GLASS, platform: 'android' }, false, false)).toBe(MaterialKinds.Solid);
  });
});

describe('veilMidpoint', () => {
  it('is the flat colour halfway along the veil', () => {
    expect(veilMidpoint(['rgba(255, 255, 255, 0.95)', 'rgba(250, 248, 244, 0.93)'])).toBe('rgba(253, 252, 250, 0.94)');
    expect(veilMidpoint(['rgba(53, 52, 49, 0.94)', 'rgba(34, 33, 31, 0.92)'])).toBe('rgba(44, 43, 40, 0.93)');
  });

  it('returns the start stop for anything but rgba()', () => {
    expect(veilMidpoint(['#FFFFFF', 'rgba(0, 0, 0, 0.5)'])).toBe('#FFFFFF');
  });

  it('reads every token veil', () => {
    for (const tone of Object.values(color.glass)) {
      for (const scheme of ['light', 'dark'] as const) {
        expect(veilMidpoint([tone.veil[0][scheme], tone.veil[1][scheme]])).toMatch(/^rgba\(/);
      }
    }
  });
});
