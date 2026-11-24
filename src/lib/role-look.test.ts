import {
  LOOK_MEASURES,
  RANGE_INPUT_ERRORS,
  ROLE_LOOK_BOUNDS,
  clearEmptyRangeSides,
  formatLookRange,
  isOutsideRange,
  lookSummaryParts,
  parseRangeInput,
  rangeFit,
} from './role-look';

// A t() that shows which key was asked for and with what, so the tests pin
// the copy contract without depending on the locale files.
const t = (key: string, opts?: Record<string, unknown>) =>
  opts ? `${key}(${Object.entries(opts).map(([k, v]) => `${k}=${String(v)}`).join(',')})` : key;

const LTR_ISOLATE = '⁦';
const POP_ISOLATE = '⁩';

describe('ROLE_LOOK_BOUNDS', () => {
  it('mirrors the server bounds (100–230 cm, 30–200 kg)', () => {
    expect(ROLE_LOOK_BOUNDS[LOOK_MEASURES.HEIGHT]).toEqual({ min: 100, max: 230 });
    expect(ROLE_LOOK_BOUNDS[LOOK_MEASURES.WEIGHT]).toEqual({ min: 30, max: 200 });
  });
});

describe('parseRangeInput', () => {
  const height = ROLE_LOOK_BOUNDS.height;

  it('reads two empty boxes as an open range', () => {
    expect(parseRangeInput('', '  ', height)).toEqual({
      min: null,
      max: null,
      minError: null,
      maxError: null,
    });
  });

  it('reads one side only', () => {
    expect(parseRangeInput('170', '', height)).toMatchObject({ min: 170, max: null, minError: null });
    expect(parseRangeInput('', '185', height)).toMatchObject({ min: null, max: 185, maxError: null });
  });

  it('accepts the bounds themselves (inclusive)', () => {
    expect(parseRangeInput('100', '230', height)).toMatchObject({
      min: 100,
      max: 230,
      minError: null,
      maxError: null,
    });
  });

  it('flags a side outside the bounds on that side only', () => {
    const below = parseRangeInput('99', '185', height);
    expect(below.minError).toBe(RANGE_INPUT_ERRORS.BOUNDS);
    expect(below.maxError).toBeNull();
    const above = parseRangeInput('170', '231', height);
    expect(above.minError).toBeNull();
    expect(above.maxError).toBe(RANGE_INPUT_ERRORS.BOUNDS);
  });

  it('flags anything that is not a whole number', () => {
    expect(parseRangeInput('17.5', '', height).minError).toBe(RANGE_INPUT_ERRORS.BOUNDS);
    expect(parseRangeInput('abc', '', height).minError).toBe(RANGE_INPUT_ERRORS.BOUNDS);
  });

  it('flags an inverted pair on the max side, like the server', () => {
    const inverted = parseRangeInput('190', '170', height);
    expect(inverted.minError).toBeNull();
    expect(inverted.maxError).toBe(RANGE_INPUT_ERRORS.ORDER);
  });

  it('allows min equal to max', () => {
    expect(parseRangeInput('80', '80', ROLE_LOOK_BOUNDS.weight)).toMatchObject({
      min: 80,
      max: 80,
      maxError: null,
    });
  });

  it('does not report the order when a side is already out of bounds', () => {
    const r = parseRangeInput('250', '170', height);
    expect(r.minError).toBe(RANGE_INPUT_ERRORS.BOUNDS);
    expect(r.maxError).toBeNull();
  });
});

describe('formatLookRange', () => {
  it('returns null when the role asks for nothing', () => {
    expect(formatLookRange(LOOK_MEASURES.HEIGHT, null, null, t)).toBeNull();
  });

  it('formats a closed range low-to-high inside an LTR isolate', () => {
    expect(formatLookRange(LOOK_MEASURES.HEIGHT, 170, 185, t)).toBe(
      `roles.look.height.range(range=${LTR_ISOLATE}170–185${POP_ISOLATE})`,
    );
  });

  it('formats one-sided ranges', () => {
    expect(formatLookRange(LOOK_MEASURES.HEIGHT, 170, null, t)).toBe('roles.look.height.min(value=170)');
    expect(formatLookRange(LOOK_MEASURES.WEIGHT, null, 85, t)).toBe('roles.look.weight.max(value=85)');
  });

  it('says a single value once when min equals max', () => {
    expect(formatLookRange(LOOK_MEASURES.WEIGHT, 80, 80, t)).toBe('roles.look.weight.exact(value=80)');
  });
});

describe('lookSummaryParts', () => {
  it('lists only the measures the role sets, height first', () => {
    expect(
      lookSummaryParts({ heightMinCm: null, heightMaxCm: null, weightMinKg: null, weightMaxKg: null }, t),
    ).toEqual([]);
    expect(
      lookSummaryParts({ heightMinCm: 170, heightMaxCm: null, weightMinKg: null, weightMaxKg: 85 }, t),
    ).toEqual(['roles.look.height.min(value=170)', 'roles.look.weight.max(value=85)']);
  });
});

describe('rangeFit', () => {
  it('is null when the role sets no range (nothing to mark)', () => {
    expect(rangeFit(172, null, null)).toBeNull();
    expect(rangeFit(null, null, null)).toBeNull();
  });

  it('is missing when the talent did not give the value', () => {
    expect(rangeFit(null, 170, 185)).toBe('missing');
  });

  it('is inclusive at both bounds', () => {
    expect(rangeFit(170, 170, 185)).toBe('in');
    expect(rangeFit(185, 170, 185)).toBe('in');
  });

  it('marks below and above', () => {
    expect(rangeFit(169, 170, 185)).toBe('below');
    expect(rangeFit(186, 170, 185)).toBe('above');
  });

  it('treats an open side as unbounded', () => {
    expect(rangeFit(300, 170, null)).toBe('in');
    expect(rangeFit(20, null, 85)).toBe('in');
    expect(rangeFit(90, null, 85)).toBe('above');
  });

  it('isOutsideRange is true only for below / above', () => {
    expect(isOutsideRange('below')).toBe(true);
    expect(isOutsideRange('above')).toBe(true);
    expect(isOutsideRange('in')).toBe(false);
    expect(isOutsideRange('missing')).toBe(false);
    expect(isOutsideRange(null)).toBe(false);
  });
});

describe('clearEmptyRangeSides', () => {
  it('turns every absent range side into an explicit null for a PATCH', () => {
    expect(
      clearEmptyRangeSides({ title: 'Lead', ageMin: 20, heightMaxCm: 185 }),
    ).toEqual({
      title: 'Lead',
      ageMin: 20,
      ageMax: null,
      heightMinCm: null,
      heightMaxCm: 185,
      weightMinKg: null,
      weightMaxKg: null,
    });
  });

  it('does not mutate its input', () => {
    const input = { ageMin: undefined };
    clearEmptyRangeSides(input);
    expect(input).toEqual({ ageMin: undefined });
  });
});
