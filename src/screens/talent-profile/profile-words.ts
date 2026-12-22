import type { TFunction } from 'i18next';

import { formatCalendarDay } from '@/src/lib/calendar-days';
import { formatMonthYear, type DateLang } from '@/src/lib/date-format';
import { SLOT_LABELS } from '@/src/lib/freshness';
import { governorateLabel } from '@/src/lib/location-labels';
import type {
  AvailabilityRow,
  LabelledShot,
  LookPart,
  MeasurementRow,
  ProfileAvailability,
} from '@/src/lib/profile-view-model';
import { LOOK_KEY } from '@/src/screens/profile-complete/labels';
import { modelingKindLabelKey, talentCategoryLabel } from '@/src/lib/talent-types';
import { valueLabelKey } from '@/src/lib/value-lists';
import type { TalentCategory } from '@/src/shared/enums';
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
// the vocabulary the editors already use (values.*, hub.opt.*, gallery slot
// names, the category options), so a value reads the same on the profile
// and in the form that set it.
// =============================================================================

/** "Actor", "Model"…: a stored category as the design's 5 show it. */
export function categoryLabel(t: TFunction, category: TalentCategory): string {
  return talentCategoryLabel(t, category);
}

/** "Fashion / editorial", "Any kind"…: the kind of modeling, a detail under Model. */
export function modelingKindLabel(t: TFunction, kind: string): string {
  return t(modelingKindLabelKey(kind), { defaultValue: kind });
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

/**
 * A brand category in the reader's language (the shared taxonomy's labels).
 * Takes any string: a category a newer server adds reads as Other.
 */
export function brandCategoryLabel(category: string, lang: DateLang): string {
  return brandCategoryLabelFor(category, lang);
}

/** A "Not open to" chip: English label in English, the canonical value in Arabic. */
export function notOpenToLabel(value: string, lang: DateLang): string {
  if (lang === 'en' && isNotOpenToChip(value)) return NOT_OPEN_TO_CHIP_LABELS_EN[value];
  return value;
}

/** "Open to work", "Limited availability", "Available from 15 Jan"… */
export function availabilityLabel(t: TFunction, availability: ProfileAvailability, lang: DateLang): string {
  const { status, availableFrom } = availability;
  if (availableFrom !== null && status !== 'OPEN') {
    const date = formatCalendarDay(availableFrom, lang);
    return status === 'LIMITED'
      ? t('profile.availability.limitedFrom', { date })
      : t('profile.availability.notAvailableFrom', { date });
  }
  return t(valueLabelKey('availability', status));
}

export function monthLabel(lang: DateLang) {
  return (iso: string) => formatMonthYear(iso, lang);
}

/** One look fact, as the hub writes it ("74 kg", "M", "Black", "Curly"…). */
export function lookPartLabel(t: TFunction, part: LookPart): string {
  switch (part.field) {
    case 'weightKg':
      return t('profile.spec.kg', { n: part.value });
    case 'build':
      return t(valueLabelKey('build', part.value), { defaultValue: part.value });
    case 'hairColor':
      return t(valueLabelKey('hairColor', part.value), { defaultValue: part.value });
    case 'eyeColor':
      return t(valueLabelKey('eyeColor', part.value), { defaultValue: part.value });
    case 'clothingSize':
      return t(valueLabelKey('clothingSize', part.value), { defaultValue: part.value });
    case 'topSize':
      return t('profile.look.topShort', {
        size: t(valueLabelKey('clothingSize', part.value), { defaultValue: part.value }),
      });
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
        value:
          row.governorates.length > 0
            ? row.governorates.map((g) => governorateLabel(g, lang)).join(lang === 'ar' ? '، ' : ', ')
            : t(valueLabelKey('travel', row.readiness)),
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
    case 'inseam':
      return t('profile.spec.inseam');
    case 'shoulders':
      return t('profile.spec.shoulders');
    case 'clothing':
      return t('profile.spec.clothing');
    case 'topSize':
      return t('profile.spec.topSize');
    case 'shoe':
      return t('profile.spec.shoeSize');
  }
}

/** The filled value of a "Measurements" row, or null for an empty one. */
export function measurementValue(t: TFunction, row: MeasurementRow): string | null {
  switch (row.key) {
    case 'clothing':
    case 'topSize':
      return row.size !== null ? t(valueLabelKey('clothingSize', row.size), { defaultValue: row.size }) : null;
    case 'shoe':
      return row.eu !== null ? t('profile.spec.shoeEu', { n: row.eu }) : null;
    default:
      return row.cm !== null ? t('profile.spec.cm', { n: row.cm }) : null;
  }
}
