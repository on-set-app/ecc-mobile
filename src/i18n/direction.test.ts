import {
  DEFAULT_LAYOUT_DIRECTION,
  LAYOUT_DIRECTIONS,
  STACK_SLIDE_ANIMATIONS,
  directionForLocale,
  forwardAnimationFor,
  inputTextAlign,
  isLayoutDirection,
  isRtlDirection,
  mirrorForDirection,
  toLocaleChoice,
} from './direction';

describe('directionForLocale', () => {
  it('lays Arabic out right-to-left and English left-to-right', () => {
    expect(directionForLocale('ar')).toBe(LAYOUT_DIRECTIONS.RTL);
    expect(directionForLocale('en')).toBe(LAYOUT_DIRECTIONS.LTR);
  });

  it('defaults to right-to-left, like the default language', () => {
    expect(DEFAULT_LAYOUT_DIRECTION).toBe(directionForLocale('ar'));
  });
});

describe('toLocaleChoice', () => {
  it('maps i18next language strings to the two app languages', () => {
    expect(toLocaleChoice('en')).toBe('en');
    expect(toLocaleChoice('ar')).toBe('ar');
    expect(toLocaleChoice('fr')).toBe('ar');
    expect(toLocaleChoice(undefined)).toBe('ar');
    expect(toLocaleChoice(null)).toBe('ar');
  });
});

describe('isRtlDirection / isLayoutDirection', () => {
  it('recognises the two directions', () => {
    expect(isRtlDirection(LAYOUT_DIRECTIONS.RTL)).toBe(true);
    expect(isRtlDirection(LAYOUT_DIRECTIONS.LTR)).toBe(false);
    expect(isLayoutDirection('rtl')).toBe(true);
    expect(isLayoutDirection('ltr')).toBe(true);
    expect(isLayoutDirection('inherit')).toBe(false);
    expect(isLayoutDirection(undefined)).toBe(false);
  });
});

describe('forwardAnimationFor', () => {
  it('always uses the native push on iOS, which mirrors with the stack direction itself', () => {
    expect(forwardAnimationFor(LAYOUT_DIRECTIONS.RTL, 'ios')).toBe(STACK_SLIDE_ANIMATIONS.FROM_RIGHT);
    expect(forwardAnimationFor(LAYOUT_DIRECTIONS.LTR, 'ios')).toBe(STACK_SLIDE_ANIMATIONS.FROM_RIGHT);
  });

  it('slides in from the reading start on Android, whose slides are physical', () => {
    expect(forwardAnimationFor(LAYOUT_DIRECTIONS.RTL, 'android')).toBe(STACK_SLIDE_ANIMATIONS.FROM_LEFT);
    expect(forwardAnimationFor(LAYOUT_DIRECTIONS.LTR, 'android')).toBe(STACK_SLIDE_ANIMATIONS.FROM_RIGHT);
  });

  it('treats web like Android', () => {
    expect(forwardAnimationFor(LAYOUT_DIRECTIONS.RTL, 'web')).toBe(STACK_SLIDE_ANIMATIONS.FROM_LEFT);
  });
});

describe('inputTextAlign', () => {
  it('pins a TextInput to the physical start side', () => {
    expect(inputTextAlign(LAYOUT_DIRECTIONS.RTL)).toBe('right');
    expect(inputTextAlign(LAYOUT_DIRECTIONS.LTR)).toBe('left');
  });
});

describe('mirrorForDirection', () => {
  it('mirrors forward-pointing glyphs in RTL only', () => {
    expect(mirrorForDirection(LAYOUT_DIRECTIONS.RTL)).toEqual({ transform: [{ scaleX: -1 }] });
    expect(mirrorForDirection(LAYOUT_DIRECTIONS.LTR)).toBeUndefined();
  });
});
