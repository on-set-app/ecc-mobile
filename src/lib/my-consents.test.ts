import { appendConsentPage, consentRowCopy, readMyConsentPage } from './my-consents';

const row = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  kind: 'APPLY_SHARE_PROFILE',
  version: '2026-12-21',
  locale: 'ar',
  acceptedAt: '2026-12-21T10:00:00.000Z',
  context: { type: 'APPLICATION', id: 'a1' },
  ...extra,
});

describe('my consents page', () => {
  it('keeps every row that parses, an unknown kind included', () => {
    const page = readMyConsentPage({
      items: [row('1'), row('2', { kind: 'GUARDIAN_CONSENT' }), { id: 3 }],
      nextCursor: 'c2',
    });
    expect(page?.items.map((item) => item.id)).toEqual(['1', '2']);
    expect(page?.nextCursor).toBe('c2');
  });

  it('answers null for an envelope it cannot read', () => {
    expect(readMyConsentPage(null)).toBeNull();
    expect(readMyConsentPage({ items: 'x', nextCursor: null })).toBeNull();
  });

  it('appends a page without repeating a row', () => {
    const first = readMyConsentPage({ items: [row('1'), row('2')], nextCursor: 'c' })!;
    const second = readMyConsentPage({ items: [row('2'), row('3')], nextCursor: null })!;
    expect(appendConsentPage(first.items, second).map((item) => item.id)).toEqual(['1', '2', '3']);
  });
});

describe('consent row copy', () => {
  it('names a known kind and its context', () => {
    expect(consentRowCopy({ kind: 'OFFER_NO_PAYMENTS_OR_CONTRACTS', context: { type: 'BOOKING', id: 'b' } })).toEqual({
      titleKey: 'consents.kinds.OFFER_NO_PAYMENTS_OR_CONTRACTS',
      contextKey: 'consents.contexts.BOOKING',
    });
    expect(consentRowCopy({ kind: 'TERMS', context: null })).toEqual({
      titleKey: 'consents.kinds.TERMS',
      contextKey: null,
    });
  });

  it('reads an unknown kind or context generically', () => {
    expect(consentRowCopy({ kind: 'GUARDIAN_CONSENT', context: { type: 'CHILD', id: 'c' } })).toEqual({
      titleKey: 'consents.kinds.unknown',
      contextKey: null,
    });
  });
});
