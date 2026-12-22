import { BackdropTextures, calmBackdrop, DARK_TEXTURE_OPACITY } from './texture-backdrop';

describe('calmBackdrop', () => {
  it('lays the ivory texture in light and the amber one at 0.45 in dark', () => {
    expect(calmBackdrop('light')).toEqual({ texture: BackdropTextures.Ivory, opacity: 1 });
    expect(calmBackdrop('dark')).toEqual({ texture: BackdropTextures.Amber, opacity: DARK_TEXTURE_OPACITY });
    expect(DARK_TEXTURE_OPACITY).toBe(0.45);
  });
});
