import { noAnchors, resolveAnchor, withAnchor, withoutAnchor } from './confirm-anchor';

describe('resolveAnchor (which view a confirmation grows from on iOS)', () => {
  it('rises from the bottom centre when no anchor is asked for', () => {
    const registry = withAnchor(noAnchors, 'delete', 'a');
    expect(resolveAnchor(registry, undefined)).toBeNull();
    expect(resolveAnchor(registry, '')).toBeNull();
  });

  it('grows from the anchor mounted under the id asked for', () => {
    const registry = withAnchor(withAnchor(noAnchors, 'delete', 'a'), 'leave', 'b');
    expect(resolveAnchor(registry, 'delete')).toBe('a');
    expect(resolveAnchor(registry, 'leave')).toBe('b');
  });

  it('falls back to the bottom centre when that anchor is not mounted', () => {
    expect(resolveAnchor(noAnchors, 'delete')).toBeNull();
    const gone = withoutAnchor(withAnchor(noAnchors, 'delete', 'a'), 'delete', 'a');
    expect(resolveAnchor(gone, 'delete')).toBeNull();
    expect(gone.has('delete')).toBe(false);
  });

  it('picks the newest anchor of an id, and the one before when it goes', () => {
    const both = withAnchor(withAnchor(noAnchors, 'delete', 'under'), 'delete', 'over');
    expect(resolveAnchor(both, 'delete')).toBe('over');
    expect(resolveAnchor(withoutAnchor(both, 'delete', 'over'), 'delete')).toBe('under');
  });

  it('registers an anchor once however often it mounts', () => {
    const again = withAnchor(withAnchor(withAnchor(noAnchors, 'delete', 'a'), 'delete', 'b'), 'delete', 'a');
    expect(again.get('delete')).toEqual(['b', 'a']);
  });

  it('leaves the registry it was given alone', () => {
    const registry = withAnchor(noAnchors, 'delete', 'a');
    withAnchor(registry, 'delete', 'b');
    withoutAnchor(registry, 'delete', 'a');
    expect(registry.get('delete')).toEqual(['a']);
    expect(noAnchors.size).toBe(0);
  });
});
