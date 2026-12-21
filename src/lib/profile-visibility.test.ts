import en from '../i18n/locales/en.json';
import ar from '../i18n/locales/ar.json';
import type { BlockedProducerView, TalentPublicView } from '../shared/dto/talent';
import { ProfileVisibilityValues } from '../shared/enums';

import {
  PROFILE_VISIBILITY_OPTIONS,
  canProducerShareTalent,
  canShareProfileLink,
  isAgeLocked,
  privacyPatchOf,
  privacyPrefsOf,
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

describe('canProducerShareTalent', () => {
  test('only a profile the server calls shareable, with the web page live', () => {
    expect(canProducerShareTalent(true, true)).toBe(true);
    expect(canProducerShareTalent(true, false)).toBe(false);
    expect(canProducerShareTalent(false, true)).toBe(false);
    expect(canProducerShareTalent(undefined, true)).toBe(false);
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

describe('privacy switches', () => {
  const view = (fields: Partial<TalentPublicView>) => fields as TalentPublicView;

  test('reads the stored switches from the owner view', () => {
    expect(privacyPrefsOf(view({ hideAge: true, locationPrecision: 'GOVERNORATE' }))).toEqual({
      hideAge: true,
      governorateOnly: true,
    });
    expect(privacyPrefsOf(view({ hideAge: false, locationPrecision: 'CITY' }))).toEqual({
      hideAge: false,
      governorateOnly: false,
    });
  });

  test('keeps the switches out when an older server does not send them', () => {
    expect(privacyPrefsOf(view({}))).toBeNull();
    expect(privacyPrefsOf(view({ hideAge: null, locationPrecision: 'CITY' }))).toBeNull();
    expect(privacyPrefsOf(view({ hideAge: true }))).toBeNull();
  });

  test('locks the age switch only for a minor', () => {
    expect(isAgeLocked(view({ ageAlwaysHidden: true }))).toBe(true);
    expect(isAgeLocked(view({ ageAlwaysHidden: false }))).toBe(false);
    expect(isAgeLocked(view({}))).toBe(false);
  });

  test('sends only the switch that changed', () => {
    expect(privacyPatchOf({ hideAge: true })).toEqual({ hideAge: true });
    expect(privacyPatchOf({ governorateOnly: true })).toEqual({ locationPrecision: 'GOVERNORATE' });
    expect(privacyPatchOf({ governorateOnly: false })).toEqual({ locationPrecision: 'CITY' });
  });

  test('has the switch copy in both languages', () => {
    for (const key of [
      'visibility.seeGroupHeader',
      'visibility.hideAge.title',
      'visibility.hideAge.body',
      'visibility.hideAge.minorBody',
      'visibility.governorateOnly.title',
      'visibility.governorateOnly.body',
      'visibility.errors.savePrivacy',
    ]) {
      expect(typeof lookup(en, key)).toBe('string');
      expect(typeof lookup(ar, key)).toBe('string');
    }
  });
});
