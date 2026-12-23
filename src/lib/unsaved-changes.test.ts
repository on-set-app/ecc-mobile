import { DISCARD_GUARD, discardGuard, formSnapshot, isFormDirty, type DiscardGuardState } from './unsaved-changes';

describe('formSnapshot', () => {
  test('Sets compare by their values, in any order', () => {
    expect(formSnapshot({ dialects: new Set(['A', 'B']) })).toBe(formSnapshot({ dialects: new Set(['B', 'A']) }));
    expect(formSnapshot({ dialects: new Set(['A']) })).not.toBe(formSnapshot({ dialects: new Set(['B']) }));
  });

  test('key order and undefined keys do not count', () => {
    expect(formSnapshot({ a: 1, b: 'x', c: undefined })).toBe(formSnapshot({ b: 'x', a: 1 }));
  });

  test('arrays keep their order', () => {
    expect(formSnapshot(['a', 'b'])).not.toBe(formSnapshot(['b', 'a']));
  });

  test('dates compare by the moment', () => {
    expect(formSnapshot({ d: new Date(0) })).toBe(formSnapshot({ d: new Date(0) }));
    expect(formSnapshot({ d: new Date(0) })).not.toBe(formSnapshot({ d: new Date(1000) }));
  });
});

describe('isFormDirty', () => {
  test('nothing loaded yet is never dirty', () => {
    expect(isFormDirty(null, { title: 'x' })).toBe(false);
    expect(isFormDirty({ title: 'x' }, null)).toBe(false);
  });

  test('a changed value is dirty; changing it back is not', () => {
    const loaded = { title: 'Role', dialects: new Set(['A']) };
    expect(isFormDirty(loaded, { ...loaded, title: 'Lead' })).toBe(true);
    expect(isFormDirty(loaded, { ...loaded, dialects: new Set(['A', 'B']) })).toBe(true);
    expect(isFormDirty(loaded, { title: 'Role', dialects: new Set(['A']) })).toBe(false);
  });
});

describe('discardGuard', () => {
  const base: DiscardGuardState = { enabled: true, focused: true, released: false, dirty: true, busy: false };

  test('unsaved changes on the screen on top: ask', () => {
    expect(discardGuard(base)).toBe(DISCARD_GUARD.ASK);
  });

  test('nothing unsaved: leave', () => {
    expect(discardGuard({ ...base, dirty: false })).toBe(DISCARD_GUARD.OFF);
  });

  test('after a successful save (released): leave without asking', () => {
    expect(discardGuard({ ...base, released: true })).toBe(DISCARD_GUARD.OFF);
    expect(discardGuard({ ...base, released: true, busy: true })).toBe(DISCARD_GUARD.OFF);
  });

  test('a save in flight: hold, without a question', () => {
    expect(discardGuard({ ...base, busy: true })).toBe(DISCARD_GUARD.HOLD);
    expect(discardGuard({ ...base, dirty: false, busy: true })).toBe(DISCARD_GUARD.HOLD);
  });

  test('loading, a failed load, or a screen further down: leave', () => {
    expect(discardGuard({ ...base, enabled: false })).toBe(DISCARD_GUARD.OFF);
    expect(discardGuard({ ...base, focused: false })).toBe(DISCARD_GUARD.OFF);
  });
});
