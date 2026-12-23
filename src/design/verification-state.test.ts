import en from '../i18n/locales/en.json';
import ar from '../i18n/locales/ar.json';

import {
  successFadePlays,
  VERIFICATION_STATES,
  verificationStateMeta,
  verificationStateTagTone,
  verificationSuccessTrigger,
} from './verification-state';

function lookup(tree: unknown, key: string): unknown {
  return key.split('.').reduce<unknown>(
    (node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined),
    tree,
  );
}

describe('verificationStateMeta', () => {
  it('covers the four contract states plus expired and the generic fallback', () => {
    expect([...VERIFICATION_STATES].sort()).toEqual(
      ['approved', 'expired', 'inReview', 'notSubmitted', 'rejected', 'unknown'].sort(),
    );
  });

  it('gives every state its own words and its own icon, so colour never carries it alone', () => {
    const metas = VERIFICATION_STATES.map(verificationStateMeta);
    expect(new Set(metas.map((m) => m.labelKey)).size).toBe(metas.length);
    expect(new Set(metas.map((m) => m.icon)).size).toBe(metas.length);
  });

  it.each(VERIFICATION_STATES)('%s has copy in both languages', (state) => {
    const { labelKey } = verificationStateMeta(state);
    expect(typeof lookup(en, labelKey)).toBe('string');
    expect(typeof lookup(ar, labelKey)).toBe('string');
  });

  it('keeps red for a rejection and green for an approval only', () => {
    expect(verificationStateMeta('rejected').tone).toBe('danger');
    expect(verificationStateMeta('approved').tone).toBe('success');
    for (const state of ['notSubmitted', 'inReview', 'expired', 'unknown'] as const) {
      expect(verificationStateMeta(state).tone).toBe('neutral');
    }
  });
});

describe('verificationSuccessTrigger', () => {
  it('is on only for states that confirm something the person did', () => {
    const on = VERIFICATION_STATES.filter((state) => verificationSuccessTrigger(state) !== null);
    expect(on.sort()).toEqual(['approved', 'inReview']);
  });

  /** Whether the state icon's quiet fade plays as the state goes from → to. */
  const plays = (from: (typeof VERIFICATION_STATES)[number], to: (typeof VERIFICATION_STATES)[number]) =>
    successFadePlays(verificationSuccessTrigger(from), verificationSuccessTrigger(to));

  it('fades in on submit (not submitted → in review) and on approval', () => {
    expect(plays('notSubmitted', 'inReview')).toBe(true);
    expect(plays('inReview', 'approved')).toBe(true);
    expect(plays('rejected', 'inReview')).toBe(true);
  });

  it('stays still for a rejection, an expiry, or the same state again', () => {
    expect(plays('inReview', 'rejected')).toBe(false);
    expect(plays('approved', 'expired')).toBe(false);
    expect(plays('approved', 'approved')).toBe(false);
    expect(plays('notSubmitted', 'notSubmitted')).toBe(false);
  });
});

describe('verificationStateTagTone', () => {
  it('is green once approved, gold in review, neutral otherwise (three status tones)', () => {
    expect(verificationStateTagTone('approved')).toBe('success');
    expect(verificationStateTagTone('inReview')).toBe('accent');
    for (const state of ['notSubmitted', 'rejected', 'expired', 'unknown'] as const) {
      expect(verificationStateTagTone(state)).toBe('neutral');
    }
  });
});
