import type { BlockedProducerView } from '../shared/dto/talent';
import type { ProfileVisibility } from '../shared/enums';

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
 * A share link only helps when the profile opens for whoever taps it: the
 * public web page must be live and the profile PUBLIC (any other value
 * answers 404 to non-owners).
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
