import { isStaleSearchCursor } from './talent-search-cursor';

const refused = { status: 400, code: 'VALIDATION_FAILED' };

describe('isStaleSearchCursor', () => {
  it('is true for a page request refused as VALIDATION_FAILED', () => {
    expect(isStaleSearchCursor(refused, 'abc')).toBe(true);
  });

  it('is false without a cursor (a page-1 failure is a real error)', () => {
    expect(isStaleSearchCursor(refused, undefined)).toBe(false);
    expect(isStaleSearchCursor(refused, null)).toBe(false);
    expect(isStaleSearchCursor(refused, '')).toBe(false);
  });

  it('is false for other failures', () => {
    expect(isStaleSearchCursor({ status: 400, code: 'OTHER' }, 'abc')).toBe(false);
    expect(isStaleSearchCursor({ status: 500, code: 'VALIDATION_FAILED' }, 'abc')).toBe(false);
    expect(isStaleSearchCursor(new Error('network'), 'abc')).toBe(false);
    expect(isStaleSearchCursor(null, 'abc')).toBe(false);
    expect(isStaleSearchCursor('VALIDATION_FAILED', 'abc')).toBe(false);
  });
});
