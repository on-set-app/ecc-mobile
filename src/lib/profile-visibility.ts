import type { BlockedProducerView, TalentPublicView, UpdateTalentPrivacyInput } from '../shared/dto/talent';
import type { LocationPrecision, ProfileVisibility } from '../shared/enums';

import { legacyProfileVisibility } from '../shared/enums/value-mapping';
import { valueLabelKey } from './value-lists';

// =============================================================================
// P-10 Share & visibility + N-07 Blocked accounts — pure rules.
// -----------------------------------------------------------------------------
// What each visibility means on the server (UX phase B3a, ecc-backend PR #58):
//   PUBLIC             — in producer search; the profile opens for producers
//                        and share links.
//   VERIFIED_PRODUCERS — like PUBLIC for a producer verified now, like
//                        HIDDEN for everyone else.
//   HIDDEN             — out of search; the profile opens only for a
//                        producer the talent applied to or is booked with.
//                        Applying stays open.
// An old build's APPLICATIONS_ONLY reads as HIDDEN (coerceProfileVisibility);
// a server before B3a is sent it for HIDDEN (legacyProfileVisibility).
// Otherwise (ecc-backend #33) a producer without an application or booking
// gets 404 TALENT_PROFILE_UNAVAILABLE (profile-load-error.ts).
// =============================================================================

/** i18n leaf under `visibility.options.<key>` for each value's one-line effect. */
const PROFILE_VISIBILITY_COPY_KEYS = {
  PUBLIC: 'public',
  VERIFIED_PRODUCERS: 'verifiedProducers',
  HIDDEN: 'hidden',
} as const satisfies Record<ProfileVisibility, string>;

/** Server code when an admin hid the profile: only support can lift it. */
export const CONTENT_HIDDEN_BY_MODERATION_CODE = 'CONTENT_HIDDEN_BY_MODERATION';

/** i18n key for a visibility's short name ("Public"). */
export function visibilityTitleKey(visibility: ProfileVisibility): string {
  return valueLabelKey('visibility', visibility);
}

/**
 * i18n key for a visibility's one-line effect. `legacyHidden`: the stored
 * value is the old HIDDEN (see isLegacyHidden), which still stops applying.
 */
export function visibilityBodyKey(visibility: ProfileVisibility, legacyHidden = false): string {
  if (visibility === 'HIDDEN' && legacyHidden) return 'visibility.options.legacyHidden.body';
  return `visibility.options.${PROFILE_VISIBILITY_COPY_KEYS[visibility]}.body`;
}

/**
 * The stored value is the old HIDDEN on a server before B3a: nobody finds
 * the talent and applying is off. It reads as Hidden, but picking Hidden
 * again sends APPLICATIONS_ONLY (the new meaning: applying stays open).
 */
export function isLegacyHidden(view: { readonly visibility?: unknown }, knowsNewLists: boolean): boolean {
  return !knowsNewLists && view.visibility === 'HIDDEN';
}

/**
 * The producer's Share on a talent profile: the public web page must be
 * live and the server must say the link opens now (`shareable`, producer
 * and admin reads only). The producer's read never carries the visibility,
 * so canShareProfileLink cannot answer this; an absent flag is "no".
 */
export function canProducerShareTalent(shareable: boolean | undefined, isPublicWebLive: boolean): boolean {
  return isPublicWebLive && shareable === true;
}

/**
 * A share link only helps when the profile opens for whoever taps it: the
 * public web page must be live and the profile PUBLIC (any other value
 * answers 404 TALENT_PROFILE_UNAVAILABLE to anyone without an application
 * or booking with the talent).
 */
export function canShareProfileLink(
  visibility: ProfileVisibility | null,
  isPublicWebLive: boolean,
): boolean {
  return isPublicWebLive && visibility === 'PUBLIC';
}

/** The list after an unblock succeeded; a new array, the input untouched. */
export function withoutBlockedProducer(
  items: readonly BlockedProducerView[],
  producerId: string,
): BlockedProducerView[] {
  return items.filter((item) => item.producerId !== producerId);
}

// =============================================================================
// What producers see: hide age, governorate only (PATCH talents/me/privacy).
// -----------------------------------------------------------------------------
// hideAge            — age and age range are null on every non-owner view.
// GOVERNORATE        — city is null on every non-owner view; the governorate
//                      still shows.
// A minor's age is hidden by the server whatever hideAge says, so the switch
// shows on and locked.
// =============================================================================

export interface PrivacyPrefs {
  readonly hideAge: boolean;
  readonly governorateOnly: boolean;
}

export const LOCATION_PRECISION = {
  CITY: 'CITY',
  GOVERNORATE: 'GOVERNORATE',
} as const satisfies Record<LocationPrecision, LocationPrecision>;

/** The stored switches, or null when the server does not send them yet. */
export function privacyPrefsOf(profile: TalentPublicView): PrivacyPrefs | null {
  if (profile.hideAge == null || profile.locationPrecision == null) return null;
  return {
    hideAge: profile.hideAge,
    governorateOnly: profile.locationPrecision === LOCATION_PRECISION.GOVERNORATE,
  };
}

/** True when the server hides the age regardless of the switch (a minor). */
export function isAgeLocked(profile: TalentPublicView): boolean {
  return profile.ageAlwaysHidden === true;
}

/** The PATCH body for one switch change. */
export function privacyPatchOf(change: Partial<PrivacyPrefs>): {
  hideAge?: boolean;
  locationPrecision?: LocationPrecision;
} {
  return {
    ...(change.hideAge !== undefined && { hideAge: change.hideAge }),
    ...(change.governorateOnly !== undefined && {
      locationPrecision: change.governorateOnly
        ? LOCATION_PRECISION.GOVERNORATE
        : LOCATION_PRECISION.CITY,
    }),
  };
}

/** What the Privacy & security form holds: the visibility and the two switches. */
export interface PrivacyForm {
  readonly visibility: ProfileVisibility | null;
  readonly prefs: PrivacyPrefs | null;
}

/** What the server last confirmed, and what the screen shows. */
export interface PrivacyForms {
  readonly saved: PrivacyForm;
  readonly draft: PrivacyForm;
}

/**
 * The PATCH for "Save preferences": the visibility, when it differs from
 * what the server last confirmed, or null. The two switches are not in it:
 * each saves on its own tap (tapPrivacyPref). Hidden is sent again over the
 * old HIDDEN (isLegacyHidden), which turns applying back on. A server
 * before B3a is sent its own value (legacyProfileVisibility); a choice it
 * does not know is left out.
 */
export function privacyFormPatch(
  saved: PrivacyForm,
  draft: PrivacyForm,
  options: { knowsNewLists: boolean; legacyHidden: boolean },
): UpdateTalentPrivacyInput | null {
  const next = draft.visibility;
  if (next === null || (next === saved.visibility && !(next === 'HIDDEN' && options.legacyHidden))) return null;
  const sent = options.knowsNewLists ? next : legacyProfileVisibility(next);
  return sent === null ? null : { visibility: sent };
}

function withPrefs(form: PrivacyForm, change: Partial<PrivacyPrefs>): PrivacyForm {
  return form.prefs ? { ...form, prefs: { ...form.prefs, ...change } } : form;
}

/** A switch was tapped: it shows the new value at once. */
export function prefTapped(forms: PrivacyForms, change: Partial<PrivacyPrefs>): PrivacyForms {
  return { ...forms, draft: withPrefs(forms.draft, change) };
}

/**
 * The server took the change: its switches stand on both sides. The
 * visibility is left as it was, so a pick not saved yet stays on screen.
 */
export function prefSaved(forms: PrivacyForms, prefs: PrivacyPrefs): PrivacyForms {
  return { saved: { ...forms.saved, prefs }, draft: { ...forms.draft, prefs } };
}

/** The server refused the change: the switch goes back to what it confirmed. */
export function prefRefused(forms: PrivacyForms, change: Partial<PrivacyPrefs>): PrivacyForms {
  const confirmed = forms.saved.prefs;
  if (!confirmed) return forms;
  const back: Partial<PrivacyPrefs> = {
    ...(change.hideAge !== undefined && { hideAge: confirmed.hideAge }),
    ...(change.governorateOnly !== undefined && { governorateOnly: confirmed.governorateOnly }),
  };
  return { ...forms, draft: withPrefs(forms.draft, back) };
}

export type PrivacyPrefResult =
  | { readonly ok: true; readonly profile: TalentPublicView }
  | { readonly ok: false; readonly error: unknown };

/**
 * One switch tap, saved at once (PATCH talents/me/privacy with that switch
 * only), as the other switches in Settings are: the switch moves, the
 * server's answer stands, and a refusal puts it back and returns the error
 * for the screen to show. `update` applies a change to the screen's forms.
 */
export async function tapPrivacyPref(
  change: Partial<PrivacyPrefs>,
  deps: {
    readonly update: (next: (forms: PrivacyForms) => PrivacyForms) => void;
    readonly write: (patch: UpdateTalentPrivacyInput) => Promise<TalentPublicView>;
  },
): Promise<PrivacyPrefResult> {
  deps.update((forms) => prefTapped(forms, change));
  try {
    const profile = await deps.write(privacyPatchOf(change));
    const prefs = privacyPrefsOf(profile);
    deps.update((forms) =>
      prefs ? prefSaved(forms, prefs) : forms.draft.prefs ? prefSaved(forms, forms.draft.prefs) : forms,
    );
    return { ok: true, profile };
  } catch (error) {
    deps.update((forms) => prefRefused(forms, change));
    return { ok: false, error };
  }
}
