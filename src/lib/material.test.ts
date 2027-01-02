import { color, GLASS_TONES, isGlassTone, type MaterialTone } from '../design/tokens';
import {
  drawsRim,
  glassAllowed,
  materialKind,
  MaterialKinds,
  putsChildrenOnGlass,
  systemPressResponse,
} from './material';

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
const CHROME = { glassTone: true };
const CONTENT = { glassTone: false };

describe('materialKind: chrome (glass tones)', () => {
  it('is Liquid Glass on iOS 26+ with transparency allowed', () => {
    expect(materialKind(IOS_GLASS, CHROME)).toBe(MaterialKinds.Glass);
  });

  it('is the veil alone inside another glass surface (never glass on glass)', () => {
    expect(materialKind(IOS_GLASS, { ...CHROME, insideGlass: true })).toBe(MaterialKinds.Veil);
    expect(materialKind(IOS_GLASS, { ...CHROME, insideGlass: true, ownsGlass: false })).toBe(MaterialKinds.Veil);
  });

  it('is solid when it may not own glass and sits on no glass', () => {
    expect(materialKind(IOS_GLASS, { ...CHROME, ownsGlass: false })).toBe(MaterialKinds.Solid);
  });

  it('is solid on older iOS', () => {
    expect(materialKind({ ...IOS_GLASS, glassAvailable: false }, CHROME)).toBe(MaterialKinds.Solid);
  });

  it('is solid with Reduce Transparency or Increase Contrast, inside glass or not', () => {
    for (const [reduceTransparency, increaseContrast] of [
      [true, false],
      [false, true],
      [true, true],
    ] as const) {
      for (const insideGlass of BOOLS) {
        expect(
          materialKind({ ...IOS_GLASS, reduceTransparency, increaseContrast }, { ...CHROME, insideGlass }),
        ).toBe(MaterialKinds.Solid);
      }
    }
  });

  it('is always solid on Android and web, whatever the flags say', () => {
    for (const settings of everySetting(['android', 'web'])) {
      for (const insideGlass of BOOLS) {
        expect(materialKind(settings, { ...CHROME, insideGlass })).toBe(MaterialKinds.Solid);
      }
    }
  });

  it('allows glass in exactly one case of every combination', () => {
    const allowed = everySetting(['ios', 'android', 'web']).filter(glassAllowed);
    expect(allowed).toEqual([IOS_GLASS]);
  });
});

describe('materialKind: content (plain tones)', () => {
  it('is solid in every setting, inside glass or not, owning or not', () => {
    for (const settings of everySetting(['ios', 'android', 'web'])) {
      for (const insideGlass of BOOLS) {
        for (const ownsGlass of BOOLS) {
          expect(materialKind(settings, { ...CONTENT, insideGlass, ownsGlass })).toBe(MaterialKinds.Solid);
        }
      }
    }
  });
});

describe('putsChildrenOnGlass', () => {
  it('is true for glass and veil, false for solid', () => {
    expect(putsChildrenOnGlass(MaterialKinds.Glass)).toBe(true);
    expect(putsChildrenOnGlass(MaterialKinds.Veil)).toBe(true);
    expect(putsChildrenOnGlass(MaterialKinds.Solid)).toBe(false);
  });
});

describe('drawsRim', () => {
  it('leaves the edge to the system on its own glass, and draws it everywhere else', () => {
    expect(drawsRim(MaterialKinds.Glass)).toBe(false);
    expect(drawsRim(MaterialKinds.Veil)).toBe(true);
    expect(drawsRim(MaterialKinds.Solid)).toBe(true);
  });

  it('draws the rim wherever real glass is off', () => {
    for (const settings of everySetting(['ios', 'android', 'web'])) {
      if (glassAllowed(settings)) continue;
      expect(drawsRim(materialKind(settings, CHROME))).toBe(true);
    }
    expect(drawsRim(materialKind(IOS_GLASS, CHROME))).toBe(false);
    expect(drawsRim(materialKind(IOS_GLASS, CONTENT))).toBe(true);
  });
});

describe('systemPressResponse', () => {
  it('answers the touch only for an interactive part on its own glass', () => {
    expect(systemPressResponse(MaterialKinds.Glass, true)).toBe(true);
    expect(systemPressResponse(MaterialKinds.Glass, false)).toBe(false);
    expect(systemPressResponse(MaterialKinds.Veil, true)).toBe(false);
    expect(systemPressResponse(MaterialKinds.Solid, true)).toBe(false);
  });
});

describe('materialKind: page controls (secondary buttons, chips, search)', () => {
  const PAGE = { glassTone: true, pageControl: true };

  it('is glass on the page itself', () => {
    expect(materialKind(IOS_GLASS, PAGE)).toBe(MaterialKinds.Glass);
  });

  it('is solid inside content (a card or a sheet), even where the sheet is glass', () => {
    expect(materialKind(IOS_GLASS, { ...PAGE, insideContent: true })).toBe(MaterialKinds.Solid);
    expect(materialKind(IOS_GLASS, { ...PAGE, insideContent: true, insideGlass: true })).toBe(MaterialKinds.Solid);
  });

  it('is the veil alone on a floating bar (glass, not content)', () => {
    expect(materialKind(IOS_GLASS, { ...PAGE, insideGlass: true })).toBe(MaterialKinds.Veil);
  });

  it('is solid wherever glass is not allowed', () => {
    expect(materialKind({ ...IOS_GLASS, reduceTransparency: true }, PAGE)).toBe(MaterialKinds.Solid);
    expect(materialKind({ ...IOS_GLASS, platform: 'android' }, PAGE)).toBe(MaterialKinds.Solid);
  });

  it('leaves the other glass tones glass inside content (the gold primary, round buttons)', () => {
    expect(materialKind(IOS_GLASS, { ...CHROME, insideContent: true })).toBe(MaterialKinds.Glass);
  });
});

describe('the tones', () => {
  const tones = Object.keys(color.material) as MaterialTone[];

  it('glass only for chrome: the content tones are plain', () => {
    for (const plain of ['card', 'control', 'chip', 'chipAccent', 'chipSuccess', 'button'] as const) {
      expect(isGlassTone(plain)).toBe(false);
      expect('veil' in color.material[plain]).toBe(false);
    }
    for (const chrome of ['roundButton', 'sheet', 'overlay', 'goldButton', 'pageButton', 'pageChip', 'pageChipOn', 'searchField', 'toast'] as const) {
      expect(isGlassTone(chrome)).toBe(true);
    }
  });

  it('every glass tone has a veil and a solid twin; every plain tone a fill', () => {
    for (const tone of tones) {
      const spec = color.material[tone];
      expect(spec.solid.light).toMatch(/^#/);
      expect(spec.solid.dark).toMatch(/^#/);
      expect('veil' in spec).toBe(isGlassTone(tone));
    }
    expect([...GLASS_TONES].sort()).toEqual(tones.filter(isGlassTone).sort());
  });
});
