import type { BlockedProducerView, TalentPublicView } from '../shared/dto/talent';
import type { LocationPrecision, ProfileVisibility } from '../shared/enums';

// =============================================================================
// P-10 Share & visibility + N-07 Blocked accounts — pure rules.
// -----------------------------------------------------------------------------
// What each visibility means on the server (ecc-backend talent module):
//   PUBLIC            — in producer search; the profile opens for producers
//                       and share links.
//   APPLICATIONS_ONLY — out of search; producers see the talent only through
//                       an application to their role.
//   HIDDEN            — out of search, and applying to new roles is refused.
//                       Applications already sent stay with the producers.
// Either way (ecc-backend #33) the profile opens for a producer holding a
// non-withdrawn application from the talent or an ACCEPTED booking; anyone
// else gets 404 TALENT_PROFILE_UNAVAILABLE (profile-load-error.ts).
// =============================================================================

/** The order the choices are listed in, most open first. */
export const PROFILE_VISIBILITY_OPTIONS = [
  'PUBLIC',
  'APPLICATIONS_ONLY',
  'HIDDEN',
] as const satisfies readonly ProfileVisibility[];

/** i18n leaf under `visibility.options.<key>` for each value. */
export const PROFILE_VISIBILITY_COPY_KEYS = {
  PUBLIC: 'public',
  APPLICATIONS_ONLY: 'applicationsOnly',
  HIDDEN: 'hidden',
} as const satisfies Record<ProfileVisibility, string>;

/** Server code when an admin hid the profile: only support can lift it. */
export const CONTENT_HIDDEN_BY_MODERATION_CODE = 'CONTENT_HIDDEN_BY_MODERATION';

/** i18n key for a visibility's short name ("Public"). */
export function visibilityTitleKey(visibility: ProfileVisibility): string {
  return `visibility.options.${PROFILE_VISIBILITY_COPY_KEYS[visibility]}.title`;
}

/** i18n key for a visibility's one-line effect. */
export function visibilityBodyKey(visibility: ProfileVisibility): string {
  return `visibility.options.${PROFILE_VISIBILITY_COPY_KEYS[visibility]}.body`;
}

/**
 * Hiding stops new applications, so it asks first (story AC: "Choosing
 * Hidden confirms"). Every other change saves on tap.
 */
export function visibilityNeedsConfirm(
  next: ProfileVisibility,
  current: ProfileVisibility | null,
): boolean {
  return next === 'HIDDEN' && current !== 'HIDDEN';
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
