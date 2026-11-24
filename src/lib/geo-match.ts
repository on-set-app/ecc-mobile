import { EgyptGovernorates, MajorCities, type EgyptGovernorate } from '../shared/taxonomy/egypt';

import { cityLabel, governorateLabel } from './location-labels';

// =============================================================================
// Reverse-geocode → taxonomy (production round 1, decision 2).
// -----------------------------------------------------------------------------
// expo-location hands back whatever the OS geocoder says — Apple on iOS,
// Google's Android Geocoder on Android — in the DEVICE language, with its own
// spellings: "Cairo Governorate", "محافظة القاهرة", "Al Qalyubiyah",
// "Kafr El-Sheikh". The app stores taxonomy keys, so this module folds both
// scripts to a comparison key and looks the result up against the taxonomy
// (English key + Arabic label + a few known transliterations).
//
// It only claims a match it can stand behind: an exact key equality after
// folding. Anything fuzzier would happily file a Giza shoot under Cairo, and
// a wrong governorate is worse than asking the producer to pick one.
// =============================================================================

/** The subset of expo-location's LocationGeocodedAddress we read. */
export interface GeocodedAddress {
  name?: string | null;
  street?: string | null;
  streetNumber?: string | null;
  district?: string | null;
  city?: string | null;
  subregion?: string | null;
  region?: string | null;
  isoCountryCode?: string | null;
}

export type GeoMatch =
  | { status: 'matched'; governorate: EgyptGovernorate; city: string }
  | { status: 'governorateOnly'; governorate: EgyptGovernorate; city: string }
  | { status: 'none' };

// Words the geocoders wrap around a name that the taxonomy does not carry.
const NOISE_WORDS = ['governorate', 'government', 'province', 'city', 'markaz', 'qism'];
// Stored already folded (ة → ه), since they are compared after folding.
const AR_NOISE_WORDS = ['محافظه', 'مدينه', 'مركز', 'قسم'];
// Latin article forms ("Al Minya", "El-Arish", "Ash Sharqia").
const LATIN_ARTICLES = new Set(['al', 'el', 'ad', 'ar', 'as', 'ash', 'at', 'az', 'an', 'adh']);
const ARABIC_DIACRITICS = /[ً-ٰٟـ]/g;

/**
 * A comparison key: lowercase, no diacritics or tatweel, alef/yaa/taa-marbuta
 * folded, noise words and articles dropped, then every space removed — so
 * "Port Said", "Portsaid" and "بور سعيد" / "بورسعيد" all meet.
 */
export function foldPlaceName(raw: string): string {
  let s = raw.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
  s = s
    .replace(ARABIC_DIACRITICS, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ');
  const words = s
    .split(' ')
    .filter((w) => w.length > 0)
    .filter((w) => !NOISE_WORDS.includes(w) && !AR_NOISE_WORDS.includes(w))
    .filter((w) => !LATIN_ARTICLES.has(w))
    // The Arabic article is a prefix, not a word.
    .map((w) => (w.startsWith('ال') && w.length > 3 ? w.slice(2) : w));
  return words.join('');
}

// Transliterations the OS geocoders are known to emit that differ from the
// taxonomy key after folding.
export const GOVERNORATE_ALIASES: Partial<Record<EgyptGovernorate, readonly string[]>> = {
  Cairo: ['Al Qahirah', 'Qahira'],
  Giza: ['Al Jizah', 'Gizeh'],
  Alexandria: ['Al Iskandariyah', 'Iskandariya'],
  Qalyubia: ['Al Qalyubiyah', 'Qalyubiyya', 'Kalyubia'],
  Sharqia: ['Ash Sharqiyah', 'Sharkia', 'Sharqiya'],
  Dakahlia: ['Ad Daqahliyah', 'Daqahlia', 'Dakahlya'],
  Gharbia: ['Al Gharbiyah', 'Gharbiya'],
  Monufia: ['Al Minufiyah', 'Menofia', 'Menoufia', 'Minufiya'],
  Beheira: ['Al Buhayrah', 'Buhayrah', 'Behira'],
  'Kafr El Sheikh': ['Kafr ash Shaykh', 'Kafr el-Sheikh', 'Kafr Elsheikh'],
  Damietta: ['Dumyat', 'Domyat'],
  'Port Said': ['Bur Said', 'Bur Saʻid'],
  Ismailia: ['Al Ismailiyah', 'Ismailiya'],
  Suez: ['As Suways', 'Suways'],
  'North Sinai': ['Shamal Sina', "Shamal Sina'"],
  'South Sinai': ['Janub Sina', "Janub Sina'"],
  'Red Sea': ['Al Bahr al Ahmar', 'Red Sea Governorate'],
  'New Valley': ['Al Wadi al Jadid', 'Wadi El Gedid'],
  Matrouh: ['Matruh', 'Marsa Matruh Governorate', 'Mersa Matruh'],
  'Beni Suef': ['Bani Suwayf', 'Beni Sweif'],
  Fayoum: ['Al Fayyum', 'Faiyum', 'Fayum'],
  Minya: ['Al Minya', 'Menia'],
  Asyut: ['Assiut', 'Asyout', 'Assyout'],
  Sohag: ['Suhaj', 'Souhag'],
  Qena: ['Qina', 'Kena'],
  Luxor: ['Al Uqsur', 'Luxur'],
  Aswan: ['Assuan'],
};

export const CITY_ALIASES: Record<string, readonly string[]> = {
  '6th of October': ['6th October', '6 October', 'October City', 'Sixth of October'],
  '10th of Ramadan': ['10th Ramadan', '10 Ramadan', 'Tenth of Ramadan'],
  'Nasr City': ['Madinat Nasr'],
  Heliopolis: ['Misr El Gedida', 'Masr El Gedida'],
  'New Cairo': ['Al Qahirah al Jadidah', 'New Cairo City'],
  'Shubra El Kheima': ['Shubra al Khaymah'],
  'Mahalla El Kubra': ['Al Mahallah al Kubra', 'El Mahalla'],
  'Shibin El Kom': ['Shibin al Kawm'],
  'Sharm El Sheikh': ['Sharm ash Shaykh'],
  Hurghada: ['Al Ghardaqah'],
  'Marsa Matruh': ['Mersa Matruh', 'Matruh'],
  'El Arish': ['Al Arish', 'Arish'],
  Damanhur: ['Damanhour'],
  Zagazig: ['Az Zaqaziq'],
  Mansoura: ['Al Mansurah'],
};

function buildIndex<K extends string>(entries: readonly (readonly [K, readonly string[]])[]) {
  const index = new Map<string, K>();
  for (const [key, names] of entries) {
    for (const name of names) {
      const folded = foldPlaceName(name);
      // First writer wins; the taxonomy key is always listed first.
      if (folded && !index.has(folded)) index.set(folded, key);
    }
  }
  return index;
}

const GOVERNORATE_INDEX = buildIndex(
  EgyptGovernorates.map(
    (g) => [g, [g, governorateLabel(g, 'ar'), ...(GOVERNORATE_ALIASES[g] ?? [])]] as const,
  ),
);

// city → its governorate. Every taxonomy city belongs to exactly one.
const CITY_OWNER = new Map<string, EgyptGovernorate>(
  EgyptGovernorates.flatMap((g) => MajorCities[g].map((c) => [c, g] as const)),
);
const CITY_INDEX = buildIndex(
  [...CITY_OWNER.keys()].map(
    (c) => [c, [c, cityLabel(c, 'ar'), ...(CITY_ALIASES[c] ?? [])]] as const,
  ),
);

/** The taxonomy governorate a geocoder string names, if any. */
export function matchGovernorate(raw: string | null | undefined): EgyptGovernorate | null {
  if (!raw) return null;
  return GOVERNORATE_INDEX.get(foldPlaceName(raw)) ?? null;
}

/** The taxonomy city a geocoder string names, if any. */
export function matchCity(raw: string | null | undefined): string | null {
  if (!raw) return null;
  return CITY_INDEX.get(foldPlaceName(raw)) ?? null;
}

/**
 * Governorate + city for a reverse-geocode result.
 *
 * Governorate: `region` first (that is where both geocoders put it), then
 * the finer fields — Apple sometimes leaves region as the city name.
 * City: the most specific field that names a taxonomy city IN that
 * governorate. A city match alone is enough when the region was not
 * recognised, because each taxonomy city has one owner.
 * No city match → `governorateOnly`, with the producer's current city kept
 * when it belongs to the governorate, else the governorate's own city.
 */
export function matchGeocodedAddress(
  address: GeocodedAddress | null | undefined,
  current: { city: string | null | undefined } = { city: null },
): GeoMatch {
  if (!address) return { status: 'none' };
  if (address.isoCountryCode && address.isoCountryCode.toUpperCase() !== 'EG') {
    return { status: 'none' };
  }
  const fine = [address.district, address.city, address.subregion, address.name];
  const governorate =
    [address.region, address.subregion, address.city].map(matchGovernorate).find(Boolean) ?? null;

  const cityHits = fine.map(matchCity).filter((c): c is string => c !== null);
  const city = governorate ? cityHits.find((c) => CITY_OWNER.get(c) === governorate) : cityHits[0];

  if (city) {
    const owner = CITY_OWNER.get(city) as EgyptGovernorate;
    return { status: 'matched', governorate: owner, city };
  }
  if (!governorate) return { status: 'none' };
  const cities = MajorCities[governorate];
  const keep = current.city && cities.includes(current.city) ? current.city : null;
  return {
    status: 'governorateOnly',
    governorate,
    city: keep ?? (cities.includes(governorate) ? governorate : cities[0]),
  };
}

// Google's Android geocoder returns a plus code ("8HJ4+2X") as `name` when
// there is no building name.
export const PLUS_CODE = /^[23456789CFGHJMPQRVWX]{2,8}\+[23456789CFGHJMPQRVWX]{0,3}\b/i;

/** A street line to prefill the address field with, or null. */
export function addressLineFromGeocode(address: GeocodedAddress | null | undefined): string | null {
  if (!address) return null;
  const street = [address.streetNumber, address.street]
    .map((p) => p?.trim())
    .filter(Boolean)
    .join(' ');
  const name = address.name?.trim() ?? '';
  const nameUseful =
    name.length > 0 &&
    !PLUS_CODE.test(name) &&
    ![address.city, address.region, address.subregion, address.district]
      .map((v) => v?.trim())
      .includes(name);
  const primary = nameUseful ? name : street;
  const parts = [primary, address.district?.trim()].filter(
    (p, i, all): p is string => Boolean(p) && all.indexOf(p) === i,
  );
  if (parts.length === 0) return null;
  // Drop the district when the name already spells it out.
  const line = parts.length === 2 && parts[0].includes(parts[1]) ? parts[0] : parts.join(', ');
  return line.slice(0, 300);
}
