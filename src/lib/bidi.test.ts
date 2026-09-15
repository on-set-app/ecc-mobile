import { isolate } from './bidi';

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
