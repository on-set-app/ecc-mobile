import type { TFunction } from 'i18next';

import { formatCalendarDay } from '@/src/lib/calendar-days';
import { formatMonthYear, type DateLang } from '@/src/lib/date-format';
import { SLOT_LABELS } from '@/src/lib/freshness';
import type {
  AvailabilityRow,
  LabelledShot,
  LookPart,
  MeasurementRow,
  ProfileAvailability,
} from '@/src/lib/profile-view-model';
import { LOOK_KEY } from '@/src/screens/profile-complete/labels';
import type { BrandCategory, TalentCategory } from '@/src/shared/enums';
import {
  LOOK_CHANGE_CHIP_LABELS_EN,
  LOOK_CHANGE_CHIPS,
  type LookChangeChip,
} from '@/src/shared/taxonomy/attributes';
import {
  brandCategoryLabelFor,
  isNotOpenToChip,
  NOT_OPEN_TO_CHIP_LABELS_EN,
} from '@/src/shared/taxonomy/profile';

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

/** "Headshot", "Full body", "Natural"… */
export function shotLabel(t: TFunction, slot: LabelledShot): string {
  if (slot === 'NATURAL') return t('profile.gallery.slot.NATURAL');
  const { key, defaultValue } = SLOT_LABELS[slot];
  return t(key, { defaultValue });
}

/** "Jan 2026" for a `YYYY-MM` month. */
export function yearMonthLabel(month: string, lang: DateLang): string {
  return formatMonthYear(`${month}-01T00:00:00.000Z`, lang);
}

/** A brand category in the reader's language (the shared taxonomy's labels). */
/** A brand category's label; an unknown one reads as OTHER. */
export function brandCategoryLabel(category: BrandCategory, lang: DateLang): string {
  return brandCategoryLabelFor(category, lang);
}

/** A "Not open to" chip: English label in English, the canonical value in Arabic. */
export function notOpenToLabel(value: string, lang: DateLang): string {
  if (lang === 'en' && isNotOpenToChip(value)) return NOT_OPEN_TO_CHIP_LABELS_EN[value];
  return value;
}

/** "Open to work", "Busy until 15 Jan", "Busy", "Not looking". */
export function availabilityLabel(t: TFunction, availability: ProfileAvailability, lang: DateLang): string {
  switch (availability.status) {
    case 'OPEN':
      return t('profile.availability.status.OPEN');
    case 'NOT_LOOKING':
      return t('profile.availability.status.NOT_LOOKING');
    case 'BUSY':
      return availability.busyUntil !== null
        ? t('profile.availability.status.busyUntil', {
            date: formatCalendarDay(availability.busyUntil, lang),
          })
        : t('profile.availability.status.BUSY');
    default:
      // A status a newer server adds: its own words, not a crash.
      return String(availability.status);
  }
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
  lang: DateLang,
): { title: string; value: string } {
  switch (row.key) {
    case 'status':
      return { title: t('profile.availability.statusRow'), value: availabilityLabel(t, row.availability, lang) };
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
    case 'chest':
      return t('profile.spec.chest');
    case 'waist':
      return t('profile.spec.waist');
    case 'hips':
      return t('profile.spec.hips');
    case 'clothing':
      return t('profile.spec.clothing');
    case 'shoe':
      return t('profile.spec.shoeSize');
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
