import type { TFunction } from 'i18next';

import { formatMonthYear, type DateLang } from '@/src/lib/date-format';
import { SLOT_LABELS, type TypedPhotoSlot } from '@/src/lib/freshness';
import type { AvailabilityRow, LookPart, MeasurementRow } from '@/src/lib/profile-view-model';
import { LOOK_KEY } from '@/src/screens/profile-complete/labels';
import type { TalentCategory } from '@/src/shared/enums';
import {
  LOOK_CHANGE_CHIP_LABELS_EN,
  LOOK_CHANGE_CHIPS,
  type LookChangeChip,
} from '@/src/shared/taxonomy/attributes';

// =============================================================================
// Words for the profile view model's descriptors. The view model decides
// what shows; these helpers only say it, in the reader's language, through
// the vocabulary the editors already use (hub.opt.*, gallery slot names, the
// category options), so a value reads the same on the profile and in the
// form that set it.
// =============================================================================

/** "Actor", "Commercial Talent"… */
export function categoryLabel(t: TFunction, category: TalentCategory): string {
  return t(`projects.role.categoryOptions.${category}`, { defaultValue: category });
}

/** "Headshot", "Full body"… */
export function shotLabel(t: TFunction, slot: TypedPhotoSlot): string {
  const { key, defaultValue } = SLOT_LABELS[slot];
  return t(key, { defaultValue });
}

export function monthLabel(lang: DateLang) {
  return (iso: string) => formatMonthYear(iso, lang);
}

/** One look fact, as the hub writes it ("74 kg", "M", "Black", "Curly"…). */
export function lookPartLabel(t: TFunction, part: LookPart): string {
  switch (part.field) {
    case 'weightKg':
      return t('profile.spec.kg', { n: part.value });
    case 'shoeSizeEu':
      return t('profile.spec.shoeEu', { n: part.value });
    default:
      return t(`hub.opt.${part.field}.${part.value}`, { defaultValue: part.value });
  }
}

/** A look-change chip: English label in English, the canonical value in Arabic. */
export function lookChangeLabel(t: TFunction, value: string, lang: DateLang): string {
  if (!(LOOK_CHANGE_CHIPS as readonly string[]).includes(value)) return value;
  const chip = value as LookChangeChip;
  return t(`hub.opt.look.${LOOK_KEY[chip]}`, {
    defaultValue: lang === 'en' ? LOOK_CHANGE_CHIP_LABELS_EN[chip] : chip,
  });
}

/** Label and value of an "Availability & travel" row. */
export function availabilityRowWords(
  t: TFunction,
  row: AvailabilityRow,
): { title: string; value: string } {
  switch (row.key) {
    case 'travel':
      return {
        title: t('profile.stats.travel'),
        value: t(`hub.opt.travelReadiness.${row.readiness}`, { defaultValue: row.readiness }),
      };
    case 'travelOpen':
      return { title: t('profile.stats.travel'), value: t('profile.stats.travelYes') };
    case 'passport':
      return {
        title: t('profile.availability.passport'),
        value: row.hasPassport ? t('profile.availability.yes') : t('profile.availability.no'),
      };
  }
}

/** Label of a "Measurements" row. */
export function measurementTitle(t: TFunction, row: MeasurementRow): string {
  switch (row.key) {
    case 'height':
      return t('profile.spec.height');
    case 'clothing':
      return t('profile.spec.clothing');
    case 'shoe':
      return t('profile.spec.shoeSize');
    default:
      return t(`profile.measure.${row.key}`);
  }
}

/** The filled value of a "Measurements" row, or null for an empty one. */
export function measurementValue(t: TFunction, row: MeasurementRow): string | null {
  switch (row.key) {
    case 'clothing':
      return row.size !== null
        ? t(`hub.opt.clothingSize.${row.size}`, { defaultValue: row.size })
        : null;
    case 'shoe':
      return row.eu !== null ? t('profile.spec.shoeEu', { n: row.eu }) : null;
    default:
      return row.cm !== null ? t('profile.spec.cm', { n: row.cm }) : null;
  }
}
