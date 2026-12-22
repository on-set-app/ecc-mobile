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

/**
 * The one PATCH for "Save preferences": only what differs from what the
 * server last confirmed, or null when nothing does. Hidden is sent again
 * over the old HIDDEN (isLegacyHidden), which turns applying back on. A
 * server before B3a is sent its own value (legacyProfileVisibility); a
 * choice it does not know is left out.
 */
export function privacyFormPatch(
  saved: PrivacyForm,
  draft: PrivacyForm,
  options: { knowsNewLists: boolean; legacyHidden: boolean },
): UpdateTalentPrivacyInput | null {
  const patch: UpdateTalentPrivacyInput = {};
  const next = draft.visibility;
  if (next !== null && (next !== saved.visibility || (next === 'HIDDEN' && options.legacyHidden))) {
    const sent = options.knowsNewLists ? next : legacyProfileVisibility(next);
    if (sent !== null) patch.visibility = sent;
  }
  if (draft.prefs && saved.prefs) {
    Object.assign(
      patch,
      privacyPatchOf({
        ...(draft.prefs.hideAge !== saved.prefs.hideAge && { hideAge: draft.prefs.hideAge }),
        ...(draft.prefs.governorateOnly !== saved.prefs.governorateOnly && {
          governorateOnly: draft.prefs.governorateOnly,
        }),
      }),
    );
  }
  return Object.keys(patch).length > 0 ? patch : null;
}
