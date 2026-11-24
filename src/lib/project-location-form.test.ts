import type { GeocodedAddress } from './geo-match';
import {
  PIN_PLACE_NOTICES,
  dropPin,
  isLocationComplete,
  locationFormFromProject,
  locationPatch,
  pickPlace,
  removePin,
  type StoredProjectLocation,
} from './project-location-form';

const stored: StoredProjectLocation = {
  city: '6th of October',
  governorate: 'Giza',
  lat: 29.97,
  lng: 30.94,
  addressLine: 'Media Production City',
};

const unplaced: StoredProjectLocation = {
  city: null,
  governorate: null,
  lat: null,
  lng: null,
  addressLine: null,
};

const zayedPin = { lat: 30.04, lng: 30.98 };
const zayedAddress: GeocodedAddress = {
  region: 'Giza Governorate',
  city: 'Sheikh Zayed',
  street: 'Street 26',
  streetNumber: '12',
  isoCountryCode: 'EG',
};

describe('locationFormFromProject', () => {
  it('seeds the place, the pin and its street line from the stored project', () => {
    expect(locationFormFromProject(stored)).toEqual({
      place: { governorate: 'Giza', city: '6th of October' },
      pin: { lat: 29.97, lng: 30.94 },
      addressLine: 'Media Production City',
    });
  });

  it('starts empty for a draft with no location yet', () => {
    expect(locationFormFromProject(unplaced)).toEqual({ place: null, pin: null, addressLine: null });
  });

  it('drops a governorate outside the taxonomy so the producer picks again', () => {
    expect(locationFormFromProject({ ...stored, governorate: 'CAIRO' }).place).toBeNull();
  });

  it('has no pin unless both coordinates are stored', () => {
    expect(locationFormFromProject({ ...stored, lng: null }).pin).toBeNull();
  });
});

describe('dropPin', () => {
  it('fills the place from the pin and says so when that changes it', () => {
    const { form, notice } = dropPin(locationFormFromProject(stored), {
      ...zayedPin,
      address: zayedAddress,
    });
    expect(form.place).toEqual({ governorate: 'Giza', city: 'Sheikh Zayed' });
    expect(form.pin).toEqual(zayedPin);
    expect(notice).toEqual({
      kind: PIN_PLACE_NOTICES.AUTO_FILLED,
      place: { governorate: 'Giza', city: 'Sheikh Zayed' },
    });
  });

  it('overwrites the street line on every new pin', () => {
    const { form } = dropPin(locationFormFromProject(stored), { ...zayedPin, address: zayedAddress });
    expect(form.addressLine).toBe('12 Street 26');
  });

  it('clears the street line when the new pin names no street', () => {
    const { form } = dropPin(locationFormFromProject(stored), { ...zayedPin, address: null });
    expect(form.addressLine).toBeNull();
  });

  it('keeps the place and reports no match when the pin names no known governorate', () => {
    const { form, notice } = dropPin(locationFormFromProject(stored), {
      ...zayedPin,
      address: { region: 'Riyadh Province', street: 'King Fahd Rd', isoCountryCode: 'EG' },
    });
    expect(form.place).toEqual({ governorate: 'Giza', city: '6th of October' });
    expect(notice).toEqual({ kind: PIN_PLACE_NOTICES.NO_MATCH });
  });

  it('asks for the place when the pin names none and nothing is picked yet', () => {
    const { form, notice } = dropPin(locationFormFromProject(unplaced), {
      ...zayedPin,
      address: { region: 'Riyadh Province', isoCountryCode: 'EG' },
    });
    expect(form.place).toBeNull();
    expect(form.pin).toEqual(zayedPin);
    expect(notice).toEqual({ kind: PIN_PLACE_NOTICES.NO_MATCH_PICK_PLACE });
  });

  it('stays quiet when the pin confirms the place already picked', () => {
    const start = pickPlace(locationFormFromProject(unplaced), {
      governorate: 'Giza',
      city: 'Sheikh Zayed',
    });
    expect(dropPin(start, { ...zayedPin, address: zayedAddress }).notice).toBeNull();
  });
});

describe('pickPlace', () => {
  it('replaces the place and leaves the pin and its street line alone', () => {
    const pinned = dropPin(locationFormFromProject(unplaced), {
      ...zayedPin,
      address: zayedAddress,
    }).form;
    const picked = pickPlace(pinned, { governorate: 'Cairo', city: 'Maadi' });
    expect(picked).toEqual({
      place: { governorate: 'Cairo', city: 'Maadi' },
      pin: zayedPin,
      addressLine: '12 Street 26',
    });
  });
});

describe('removePin', () => {
  it('clears the pin and the street line it brought, and keeps the place', () => {
    expect(removePin(locationFormFromProject(stored))).toEqual({
      place: { governorate: 'Giza', city: '6th of October' },
      pin: null,
      addressLine: null,
    });
  });
});

describe('isLocationComplete', () => {
  it('needs a governorate and a city', () => {
    expect(isLocationComplete(locationFormFromProject(stored))).toBe(true);
    expect(isLocationComplete(locationFormFromProject(unplaced))).toBe(false);
    expect(isLocationComplete(locationFormFromProject({ ...stored, city: null }))).toBe(false);
  });

  it('does not need a pin', () => {
    expect(isLocationComplete(removePin(locationFormFromProject(stored)))).toBe(true);
  });
});

describe('locationPatch', () => {
  it('sends only the pin pair for an untouched form', () => {
    expect(locationPatch(locationFormFromProject(stored), stored)).toEqual({
      lat: 29.97,
      lng: 30.94,
    });
  });

  it('sends a newly picked place as a governorate + city pair', () => {
    const form = pickPlace(locationFormFromProject(unplaced), { governorate: 'Cairo', city: 'Maadi' });
    expect(locationPatch(form, unplaced)).toEqual({
      lat: null,
      lng: null,
      governorate: 'Cairo',
      city: 'Maadi',
    });
  });

  it('sends the new street line with a moved pin', () => {
    const { form } = dropPin(locationFormFromProject(stored), { ...zayedPin, address: zayedAddress });
    expect(locationPatch(form, stored)).toEqual({
      ...zayedPin,
      addressLine: '12 Street 26',
      governorate: 'Giza',
      city: 'Sheikh Zayed',
    });
  });

  it('clears the street line with a removed pin', () => {
    expect(locationPatch(removePin(locationFormFromProject(stored)), stored)).toEqual({
      lat: null,
      lng: null,
      addressLine: null,
    });
  });

  it('keeps a street line typed before the field went away while the pin is untouched', () => {
    const legacy = { ...stored, lat: null, lng: null, addressLine: '5 Tahrir St' };
    expect(locationPatch(locationFormFromProject(legacy), legacy)).toEqual({ lat: null, lng: null });
  });
});
