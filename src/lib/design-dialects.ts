import { DIALECT_OTHER, type Dialect } from '../shared/enums';

// =============================================================================
// The design's dialect names on the server's 14 dialects (UX phase B9).
// -----------------------------------------------------------------------------
// The design lists Arabic dialects by country (Lebanese, Syrian, Saudi,
// Moroccan …). The server keeps its 14 values, so the app offers the regions
// instead: Levantine, Gulf and Maghrebi, each standing for its countries.
// Nothing new is ever sent: every name below maps to a value the server
// already stores. A name not listed reads as Other.
// =============================================================================

/** The countries each regional dialect stands for, as the design names them. */
export const REGIONAL_DIALECT_NAMES = {
  LEVANTINE: ['Levantine', 'Lebanese', 'Syrian', 'Palestinian', 'Jordanian'],
  KHALEEJI: ['Gulf', 'Saudi', 'Emirati', 'Kuwaiti', 'Qatari', 'Bahraini', 'Omani'],
  MAGHREBI: ['Maghrebi', 'Moroccan', 'Tunisian', 'Algerian', 'Libyan'],
} as const satisfies Partial<Record<Dialect, readonly string[]>>;

/** Every dialect name the design uses, in English and Arabic, and its server value. */
const DESIGN_DIALECT_NAMES: Readonly<Record<string, Dialect>> = {
  egyptian: 'EGYPTIAN',
  cairene: 'EGYPTIAN',
  saidi: 'SAIDI',
  alexandrian: 'ALEXANDRIAN',
  bedouin: 'BEDOUIN',
  iraqi: 'IRAQI',
  sudanese: 'SUDANESE',
  // Arabic names.
  'مصري': 'EGYPTIAN',
  'قاهري': 'EGYPTIAN',
  'صعيدي': 'SAIDI',
  'إسكندراني': 'ALEXANDRIAN',
  'بدوي': 'BEDOUIN',
  'عراقي': 'IRAQI',
  'سوداني': 'SUDANESE',
  'شامي': 'LEVANTINE',
  'لبناني': 'LEVANTINE',
  'سوري': 'LEVANTINE',
  'فلسطيني': 'LEVANTINE',
  'أردني': 'LEVANTINE',
  'خليجي': 'KHALEEJI',
  'سعودي': 'KHALEEJI',
  'مغربي': 'MAGHREBI',
  'تونسي': 'MAGHREBI',
  'جزائري': 'MAGHREBI',
  ...Object.fromEntries(
    Object.entries(REGIONAL_DIALECT_NAMES).flatMap(([dialect, names]) =>
      names.map((name) => [name.toLowerCase(), dialect as Dialect]),
    ),
  ),
};

/** The server dialect for a name the design uses (any case, " dialect" dropped); Other when unknown. */
export function dialectForDesignName(name: string): Dialect {
  const key = name
    .trim()
    .toLowerCase()
    .replace(/\s+dialect$/, '')
    .replace(/^لهجة\s+/, '')
    .trim();
  return DESIGN_DIALECT_NAMES[key] ?? DIALECT_OTHER;
}
