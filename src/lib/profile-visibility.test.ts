import en from '../i18n/locales/en.json';
import ar from '../i18n/locales/ar.json';
import type { BlockedProducerView } from '../shared/dto/talent';
import { ProfileVisibilityValues } from '../shared/enums';

import {
  PROFILE_VISIBILITY_OPTIONS,
  canShareProfileLink,
  visibilityBodyKey,
  visibilityNeedsConfirm,
  visibilityTitleKey,
  withoutBlockedProducer,
} from './profile-visibility';

function lookup(dict: unknown, key: string): unknown {
  return key.split('.').reduce<unknown>(
    (node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined),
    dict,
  );
}

function blocked(producerId: string): BlockedProducerView {
  return { producerId, companyName: `Co ${producerId}`, companyType: 'studio', logoUrl: null, verified: false };
}

describe('profile visibility options', () => {
  test('lists every server value once, most open first', () => {
    expect([...PROFILE_VISIBILITY_OPTIONS].sort()).toEqual([...ProfileVisibilityValues].sort());
    expect(PROFILE_VISIBILITY_OPTIONS[0]).toBe('PUBLIC');
  });

  test('every option has a title and a one-line body in both languages', () => {
    for (const value of PROFILE_VISIBILITY_OPTIONS) {
      for (const dict of [en, ar]) {
        expect(typeof lookup(dict, visibilityTitleKey(value))).toBe('string');
        expect(typeof lookup(dict, visibilityBodyKey(value))).toBe('string');
      }
    }
  });
});

describe('visibilityNeedsConfirm', () => {
  test('asks before hiding', () => {
    expect(visibilityNeedsConfirm('HIDDEN', 'PUBLIC')).toBe(true);
    expect(visibilityNeedsConfirm('HIDDEN', 'APPLICATIONS_ONLY')).toBe(true);
    expect(visibilityNeedsConfirm('HIDDEN', null)).toBe(true);
  });

  test('saves other changes straight away', () => {
    expect(visibilityNeedsConfirm('PUBLIC', 'HIDDEN')).toBe(false);
    expect(visibilityNeedsConfirm('APPLICATIONS_ONLY', 'PUBLIC')).toBe(false);
    expect(visibilityNeedsConfirm('HIDDEN', 'HIDDEN')).toBe(false);
  });
});

describe('canShareProfileLink', () => {
  test('only a public profile with the web page live gets a link', () => {
    expect(canShareProfileLink('PUBLIC', true)).toBe(true);
    expect(canShareProfileLink('PUBLIC', false)).toBe(false);
    expect(canShareProfileLink('APPLICATIONS_ONLY', true)).toBe(false);
    expect(canShareProfileLink('HIDDEN', true)).toBe(false);
    expect(canShareProfileLink(null, true)).toBe(false);
  });
});

describe('withoutBlockedProducer', () => {
  test('drops only the unblocked row and keeps the order', () => {
    const items = [blocked('p3'), blocked('p2'), blocked('p1')];
    const next = withoutBlockedProducer(items, 'p2');
    expect(next.map((i) => i.producerId)).toEqual(['p3', 'p1']);
    expect(items).toHaveLength(3);
  });
});
