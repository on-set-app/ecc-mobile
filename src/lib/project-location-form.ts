import type { LatLng } from './geo-egypt';
import { addressLineFromGeocode, matchGeocodedAddress, type GeocodedAddress } from './geo-match';
import { toLocationValue, type LocationValue } from './location-search';

// =============================================================================
// The project's location, as the Dates & location step edits it (production
// round 2, decisions 1, 6 and 7).
// -----------------------------------------------------------------------------
// Three parts, one public and two private:
//
//   place        governorate + city, picked in the LocationSheet. Public on
//                the call; required before Save & continue and submit.
//   pin          the map pin. Optional; owner + booked talent only.
//   addressLine  the pin's street line. Never typed any more: every new pin
//                overwrites it from the reverse geocode, and removing the pin
//                clears it, so booked talent still get a street name.
//
// Pin vs sheet — the last thing the producer did wins:
//
//   * Dropping or moving a pin fills the place from its geocode when that
//     names a taxonomy place. That is the moment the producer points at the
//     spot, so the pin speaks for it.
//   * Picking in the sheet afterwards replaces the place and leaves the pin
//     where it is. The pin does not take the place back: its auto-fill runs
//     only when the pin itself is placed again. A Giza pin under a Cairo
//     label is the producer's own call (a unit base across the border, say),
//     and fighting it on every save would be worse than trusting them.
//
// Kept free of React and the API client so the rules are unit-tested.
// =============================================================================

export interface ProjectLocationForm {
  readonly place: LocationValue | null;
  readonly pin: LatLng | null;
  readonly addressLine: string | null;
}

/** The stored fields this form edits (a subset of ProjectView). */
export interface StoredProjectLocation {
  readonly city: string | null;
  readonly governorate: string | null;
  readonly lat: number | null;
  readonly lng: number | null;
  readonly addressLine: string | null;
}

export const PIN_PLACE_NOTICES = {
  /** The pin named no taxonomy governorate; the place stayed as it was. */
  NO_MATCH: 'noMatch',
  /** The pin named no taxonomy governorate and no place is picked yet. */
  NO_MATCH_PICK_PLACE: 'noMatchPickPlace',
  /** The pin's place replaced the one the form held. */
  AUTO_FILLED: 'autoFilled',
} as const satisfies Record<string, string>;

export type PinPlaceNotice =
  | { readonly kind: typeof PIN_PLACE_NOTICES.NO_MATCH }
  | { readonly kind: typeof PIN_PLACE_NOTICES.NO_MATCH_PICK_PLACE }
  | { readonly kind: typeof PIN_PLACE_NOTICES.AUTO_FILLED; readonly place: LocationValue };

export interface DroppedPin extends LatLng {
  /** The OS reverse geocode of the pin; null when it failed or found nothing. */
  readonly address: GeocodedAddress | null;
}

export interface PinDropResult {
  readonly form: ProjectLocationForm;
  /** What to tell the producer about the place, if anything. */
  readonly notice: PinPlaceNotice | null;
}

/** The location patch fields; absent keys are left as stored. */
export interface ProjectLocationPatch {
  lat: number | null;
  lng: number | null;
  addressLine?: string | null;
  governorate?: LocationValue['governorate'];
  city?: string;
}

/**
 * The form for a saved project. A governorate outside the taxonomy (an older
 * client's value) seeds no place, so the producer picks again rather than the
 * step re-sending something the server now refuses.
 */
export function locationFormFromProject(project: StoredProjectLocation): ProjectLocationForm {
  return {
    place: toLocationValue(project.governorate, project.city),
    pin:
      project.lat !== null && project.lng !== null ? { lat: project.lat, lng: project.lng } : null,
    addressLine: project.addressLine,
  };
}

const samePlace = (a: LocationValue | null, b: LocationValue | null): boolean =>
  a?.governorate === b?.governorate && a?.city === b?.city;

/** A new or moved pin: the place from its geocode, the street line always. */
export function dropPin(form: ProjectLocationForm, picked: DroppedPin): PinDropResult {
  const match = matchGeocodedAddress(picked.address, { city: form.place?.city ?? null });
  const pin = { lat: picked.lat, lng: picked.lng };
  const addressLine = addressLineFromGeocode(picked.address);
  if (match.status === 'none') {
    // "Your selection stays" only makes sense when there is one; otherwise
    // point the producer at the place row.
    return {
      form: { ...form, pin, addressLine },
      notice: {
        kind: form.place ? PIN_PLACE_NOTICES.NO_MATCH : PIN_PLACE_NOTICES.NO_MATCH_PICK_PLACE,
      },
    };
  }
  const place: LocationValue = { governorate: match.governorate, city: match.city };
  return {
    form: { place, pin, addressLine },
    notice: samePlace(place, form.place) ? null : { kind: PIN_PLACE_NOTICES.AUTO_FILLED, place },
  };
}

/** A sheet pick: replaces the place, never moves or drops the pin. */
export function pickPlace(form: ProjectLocationForm, place: LocationValue): ProjectLocationForm {
  return { ...form, place };
}

/** Removing the pin takes its street line with it (decision 7). */
export function removePin(form: ProjectLocationForm): ProjectLocationForm {
  return { ...form, pin: null, addressLine: null };
}

/** Governorate and city both set — what submit (and Save & continue) needs. */
export function isLocationComplete(form: ProjectLocationForm): boolean {
  return form.place !== null && (form.place.city?.trim() ?? '') !== '';
}

/**
 * The PATCH fields for this form against what is stored.
 *
 *   lat/lng      always, as a pair; null clears a removed pin.
 *   addressLine  only when it changed — a new pin overwrote it or a removed
 *                pin cleared it. A street line typed before the field went
 *                away survives a save that never touched the pin.
 *   place        only when it moved. The server can set or move a location
 *                but never clear one, and an unchanged place is not re-sent.
 */
export function locationPatch(
  form: ProjectLocationForm,
  stored: StoredProjectLocation,
): ProjectLocationPatch {
  const addressChanged = (form.addressLine ?? null) !== (stored.addressLine ?? null);
  return {
    lat: form.pin?.lat ?? null,
    lng: form.pin?.lng ?? null,
    ...(addressChanged ? { addressLine: form.addressLine } : {}),
    ...placePatch(form.place, stored),
  };
}

function placePatch(
  place: LocationValue | null,
  stored: StoredProjectLocation,
): Pick<ProjectLocationPatch, 'governorate' | 'city'> {
  if (!place?.city) return {};
  if (place.governorate === stored.governorate && place.city === stored.city) return {};
  return { governorate: place.governorate, city: place.city };
}
