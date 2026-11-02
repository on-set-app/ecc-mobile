import { isolate, numberRange } from './bidi';

// =============================================================================
// bidi unit tests — the marks are invisible, so the only way to keep them
// from being "cleaned up" by a later edit is to assert on the code points.
// =============================================================================

const FSI = '⁨';
const PDI = '⁩';

describe('isolate', () => {
  it('fences a name between FSI and PDI', () => {
    expect(isolate('سارة منصور')).toBe(`${FSI}سارة منصور${PDI}`);
  });

  it('fences Latin names the same way', () => {
    expect(isolate('Mira Adel')).toBe(`${FSI}Mira Adel${PDI}`);
  });

  it('leaves an empty string alone rather than emitting a bare pair', () => {
    expect(isolate('')).toBe('');
  });

  it('is idempotent in length terms — adds exactly two code points', () => {
    expect([...isolate('x')]).toHaveLength(3);
  });
});

describe('numberRange', () => {
  const LRI = '⁦';

  it('fences the span as one left-to-right run', () => {
    expect(numberRange(28, 38)).toBe(`${LRI}28–38${PDI}`);
  });

  it('keeps the low bound first whatever the UI direction', () => {
    expect(numberRange(18, 25).indexOf('18')).toBeLessThan(numberRange(18, 25).indexOf('25'));
  });
});
