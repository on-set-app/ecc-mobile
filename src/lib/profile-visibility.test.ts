import en from '../i18n/locales/en.json';
import ar from '../i18n/locales/ar.json';
import type { BlockedProducerView, TalentPublicView } from '../shared/dto/talent';
import { ProfileVisibilityValues } from '../shared/enums';

import {
  canProducerShareTalent,
  canShareProfileLink,
  isAgeLocked,
  isLegacyHidden,
  prefRefused,
  prefSaved,
  prefTapped,
  privacyFormPatch,
  privacyPatchOf,
  privacyPrefsOf,
  tapPrivacyPref,
  type PrivacyForms,
  visibilityBodyKey,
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
  test('every option has a title and a one-line body in both languages', () => {
    for (const value of ProfileVisibilityValues) {
      for (const dict of [en, ar]) {
        expect(typeof lookup(dict, visibilityTitleKey(value))).toBe('string');
        expect(typeof lookup(dict, visibilityBodyKey(value))).toBe('string');
      }
    }
  });
});

describe('the old HIDDEN on a server before B3a', () => {
  test('only the stored HIDDEN on a server without the new lists', () => {
    expect(isLegacyHidden({ visibility: 'HIDDEN' }, false)).toBe(true);
    expect(isLegacyHidden({ visibility: 'HIDDEN' }, true)).toBe(false);
    expect(isLegacyHidden({ visibility: 'APPLICATIONS_ONLY' }, false)).toBe(false);
  });

  test('its body says applying is off, in both languages', () => {
    const key = visibilityBodyKey('HIDDEN', true);
    expect(key).not.toBe(visibilityBodyKey('HIDDEN'));
    for (const dict of [en, ar]) expect(typeof lookup(dict, key)).toBe('string');
  });
});

describe('canShareProfileLink', () => {
  test('only a public profile with the web page live gets a link', () => {
    expect(canShareProfileLink('PUBLIC', true)).toBe(true);
    expect(canShareProfileLink('PUBLIC', false)).toBe(false);
    expect(canShareProfileLink('VERIFIED_PRODUCERS', true)).toBe(false);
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

describe('the Privacy & security form', () => {
  const saved = { visibility: 'PUBLIC', prefs: { hideAge: false, governorateOnly: false } } as const;
  const modern = { knowsNewLists: true, legacyHidden: false };

  test('sends nothing when nothing changed', () => {
    expect(privacyFormPatch(saved, saved, modern)).toBeNull();
  });

  test('sends the visibility that changed', () => {
    expect(privacyFormPatch(saved, { ...saved, visibility: 'VERIFIED_PRODUCERS' }, modern)).toEqual({
      visibility: 'VERIFIED_PRODUCERS',
    });
  });

  test('never sends the switches: each saves on its own tap', () => {
    const flipped = { hideAge: true, governorateOnly: true };
    expect(privacyFormPatch(saved, { ...saved, prefs: flipped }, modern)).toBeNull();
    expect(privacyFormPatch(saved, { visibility: 'HIDDEN', prefs: flipped }, modern)).toEqual({ visibility: 'HIDDEN' });
  });

  test('speaks the old values to a server before B3a', () => {
    const old = { knowsNewLists: false, legacyHidden: false };
    expect(privacyFormPatch(saved, { ...saved, visibility: 'HIDDEN' }, old)).toEqual({ visibility: 'APPLICATIONS_ONLY' });
    expect(privacyFormPatch(saved, { ...saved, visibility: 'VERIFIED_PRODUCERS' }, old)).toBeNull();
  });

  test('sends Hidden again over the old HIDDEN, so applying opens', () => {
    const hidden = { ...saved, visibility: 'HIDDEN' } as const;
    expect(privacyFormPatch(hidden, hidden, { knowsNewLists: false, legacyHidden: true })).toEqual({
      visibility: 'APPLICATIONS_ONLY',
    });
  });

  test('leaves the switches out when the server does not send them', () => {
    expect(privacyFormPatch({ visibility: 'PUBLIC', prefs: null }, { visibility: 'PUBLIC', prefs: null }, modern)).toBeNull();
  });
});

describe('a privacy switch saves on its tap', () => {
  const prefs = { hideAge: false, governorateOnly: false };
  const forms: PrivacyForms = {
    saved: { visibility: 'PUBLIC', prefs },
    draft: { visibility: 'PUBLIC', prefs },
  };
  const view = (fields: Partial<TalentPublicView>) => fields as TalentPublicView;

  /** The screen's state, driven the way the hook drives it. */
  function screen(start: PrivacyForms) {
    let state = start;
    const seen: PrivacyForms[] = [];
    return {
      update: (next: (f: PrivacyForms) => PrivacyForms) => {
        state = next(state);
        seen.push(state);
      },
      get state() {
        return state;
      },
      seen,
    };
  }

  test('the switch moves at once; only that switch changes', () => {
    const next = prefTapped(forms, { hideAge: true });
    expect(next.draft.prefs).toEqual({ hideAge: true, governorateOnly: false });
    expect(next.saved).toBe(forms.saved);
  });

  test('a saved change stands on both sides and keeps a visibility pick not saved yet', () => {
    const picked = { ...forms, draft: { visibility: 'HIDDEN' as const, prefs: { hideAge: true, governorateOnly: false } } };
    const next = prefSaved(picked, { hideAge: true, governorateOnly: false });
    expect(next.saved).toEqual({ visibility: 'PUBLIC', prefs: { hideAge: true, governorateOnly: false } });
    expect(next.draft).toEqual({ visibility: 'HIDDEN', prefs: { hideAge: true, governorateOnly: false } });
    expect(privacyFormPatch(next.saved, next.draft, { knowsNewLists: true, legacyHidden: false })).toEqual({
      visibility: 'HIDDEN',
    });
  });

  test('a refused change puts back only that switch', () => {
    const tapped = prefTapped(prefTapped(forms, { governorateOnly: true }), { hideAge: true });
    const confirmedGov = { ...tapped, saved: { ...tapped.saved, prefs: { hideAge: false, governorateOnly: true } } };
    expect(prefRefused(confirmedGov, { hideAge: true }).draft.prefs).toEqual({ hideAge: false, governorateOnly: true });
  });

  test('sends PATCH with the tapped switch alone, and the server answer stands', async () => {
    const ui = screen(forms);
    const write = jest.fn(async () => view({ hideAge: true, locationPrecision: 'CITY' }));
    const result = await tapPrivacyPref({ hideAge: true }, { update: ui.update, write });
    expect(write).toHaveBeenCalledWith({ hideAge: true });
    expect(result.ok).toBe(true);
    // Shown before the answer, then confirmed.
    expect(ui.seen[0]?.draft.prefs?.hideAge).toBe(true);
    expect(ui.state.saved.prefs).toEqual({ hideAge: true, governorateOnly: false });
    expect(ui.state.draft.prefs).toEqual({ hideAge: true, governorateOnly: false });
    // Nothing is left for "Save preferences" to send.
    expect(privacyFormPatch(ui.state.saved, ui.state.draft, { knowsNewLists: true, legacyHidden: false })).toBeNull();
  });

  test('a refused save moves the switch back and returns the error', async () => {
    const ui = screen(forms);
    const error = new Error('offline');
    const write = jest.fn(async () => {
      throw error;
    });
    const result = await tapPrivacyPref({ hideAge: true }, { update: ui.update, write });
    expect(result).toEqual({ ok: false, error });
    expect(ui.seen[0]?.draft.prefs?.hideAge).toBe(true);
    expect(ui.state.draft.prefs).toEqual(prefs);
    expect(ui.state.saved.prefs).toEqual(prefs);
  });

  test('governorate only saves the same way', async () => {
    const ui = screen(forms);
    const write = jest.fn(async () => view({ hideAge: false, locationPrecision: 'GOVERNORATE' }));
    await tapPrivacyPref({ governorateOnly: true }, { update: ui.update, write });
    expect(write).toHaveBeenCalledWith({ locationPrecision: 'GOVERNORATE' });
    expect(ui.state.saved.prefs).toEqual({ hideAge: false, governorateOnly: true });
  });
});
