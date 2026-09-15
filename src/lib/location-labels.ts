import { EgyptGovernorates, type EgyptGovernorate } from '../shared/taxonomy/egypt';

// =============================================================================
// Location labels (V-05, V-06, T-07).
// -----------------------------------------------------------------------------
// Governorates and cities are taxonomy KEYS on the wire — every write and
// every filter sends `Cairo`, not `القاهرة`. They were also rendered as keys,
// so Arabic screens read "Cairo, Giza, Alexandria …" (V-06) and search cards
// printed the uppercased pair as "CAIRO, CAIRO" (V-05).
//
// `src/shared/taxonomy/egypt.ts` is a byte-for-byte mirror of the backend's
// copy, so the display side lives here instead of drifting it. English is the
// key itself; Arabic comes from the maps below.
//
// Unknown values pass through unchanged. Rows predate the taxonomy and a
// free-typed city is still a real place — rendering it as stored beats
// rendering nothing.
// =============================================================================

const GOVERNORATE_KEYS: ReadonlySet<string> = new Set<string>(EgyptGovernorates);

export function isEgyptGovernorate(value: unknown): value is EgyptGovernorate {
  return typeof value === 'string' && GOVERNORATE_KEYS.has(value);
}

const GOVERNORATE_AR: Record<EgyptGovernorate, string> = {
  Cairo: 'القاهرة',
  Giza: 'الجيزة',
  Alexandria: 'الإسكندرية',
  Qalyubia: 'القليوبية',
  Sharqia: 'الشرقية',
  Dakahlia: 'الدقهلية',
  Gharbia: 'الغربية',
  Monufia: 'المنوفية',
  Beheira: 'البحيرة',
  'Kafr El Sheikh': 'كفر الشيخ',
  Damietta: 'دمياط',
  'Port Said': 'بورسعيد',
  Ismailia: 'الإسماعيلية',
  Suez: 'السويس',
  'North Sinai': 'شمال سيناء',
  'South Sinai': 'جنوب سيناء',
  'Red Sea': 'البحر الأحمر',
  'New Valley': 'الوادي الجديد',
  Matrouh: 'مطروح',
  'Beni Suef': 'بني سويف',
  Fayoum: 'الفيوم',
  Minya: 'المنيا',
  Asyut: 'أسيوط',
  Sohag: 'سوهاج',
  Qena: 'قنا',
  Luxor: 'الأقصر',
  Aswan: 'أسوان',
};

// Only the cities that are NOT also a governorate name; those fall through to
// the governorate map, so "Cairo the city" and "Cairo the governorate" can
// never be translated two different ways.
const CITY_AR: Record<string, string> = {
  '10th of Ramadan': 'العاشر من رمضان',
  '6th of October': 'السادس من أكتوبر',
  Banha: 'بنها',
  Dahab: 'دهب',
  Damanhur: 'دمنهور',
  Dokki: 'الدقي',
  Downtown: 'وسط البلد',
  'El Arish': 'العريش',
  'El Gouna': 'الجونة',
  Heliopolis: 'مصر الجديدة',
  Hurghada: 'الغردقة',
  'Kafr El Dawar': 'كفر الدوار',
  Kharga: 'الخارجة',
  Maadi: 'المعادي',
  'Mahalla El Kubra': 'المحلة الكبرى',
  Mansoura: 'المنصورة',
  'Marsa Alam': 'مرسى علم',
  'Marsa Matruh': 'مرسى مطروح',
  Mohandessin: 'المهندسين',
  Montazah: 'المنتزه',
  'Nasr City': 'مدينة نصر',
  'New Cairo': 'القاهرة الجديدة',
  'New Damietta': 'دمياط الجديدة',
  Qalyub: 'قليوب',
  'Sadat City': 'مدينة السادات',
  'Sharm El Sheikh': 'شرم الشيخ',
  'Sheikh Zayed': 'الشيخ زايد',
  'Shibin El Kom': 'شبين الكوم',
  'Shubra El Kheima': 'شبرا الخيمة',
  'Sidi Gaber': 'سيدي جابر',
  Smouha: 'سموحة',
  Talkha: 'طلخا',
  Tanta: 'طنطا',
  Zagazig: 'الزقازيق',
  Zamalek: 'الزمالك',
};

export type LocationLang = 'ar' | 'en';

/** English is the stored key; Arabic comes from the map, else the key. */
export function governorateLabel(value: string, lang: LocationLang): string {
  if (lang !== 'ar') return value;
  return isEgyptGovernorate(value) ? GOVERNORATE_AR[value] : value;
}

export function cityLabel(value: string, lang: LocationLang): string {
  if (lang !== 'ar') return value;
  return CITY_AR[value] ?? governorateLabel(value, lang);
}

/**
 * "Nasr City, Cairo" / "مدينة نصر، القاهرة" — one line for a place.
 *
 * Two things it refuses to print:
 *
 *   "Cairo, Cairo" (V-05). A city that IS its governorate says the same word
 *   twice, and the taxonomy's default city for most governorates is exactly
 *   that. The governorate alone is the whole address.
 *
 *   A blank city (T-07). Signup stores `city: ''`, and the call sites used
 *   `city ?? governorate` — an empty string is not nullish, so it won, and
 *   "BASED IN" rendered empty for every talent created through the funnel.
 *   Trimmed-empty is treated as absent here so no caller has to remember.
 */
export function locationLabel(
  city: string | null | undefined,
  governorate: string | null | undefined,
  lang: LocationLang,
): string {
  const gov = (governorate ?? '').trim();
  const town = (city ?? '').trim();
  const govText = gov ? governorateLabel(gov, lang) : '';
  if (!town) return govText;
  const townText = cityLabel(town, lang);
  if (!govText || townText === govText) return townText;
  // Arabic uses its own comma; a Latin one in an RTL run sits on the wrong
  // side of the word it follows.
  return lang === 'ar' ? `${townText}، ${govText}` : `${townText}, ${govText}`;
}
