import type { TFunction } from 'i18next';

import { formatCalendarDay } from '@/src/lib/calendar-days';
import { countryLabel } from '@/src/lib/country-labels';
import { formatMonthYear, joinList, type DateLang } from '@/src/lib/date-format';
import { designValueLabelKey, type DesignValueList } from '@/src/lib/design-fields';
import { SLOT_LABELS } from '@/src/lib/freshness';
import { governorateLabel, locationLabel } from '@/src/lib/location-labels';
import type {
  AppearanceRow,
  AvailabilityRow,
  ExperienceRow,
  LabelledShot,
  MeasurementRow,
  ProfileAvailability,
  TrustRow,
} from '@/src/lib/profile-view-model';
import { LOOK_KEY } from '@/src/screens/profile-edit/look-labels';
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

/** A design field's value (B9): "Short beard", "Intermediate", "Film & TV"… */
export function designValueLabel(t: TFunction, list: DesignValueList, value: string): string {
  return t(designValueLabelKey(list, value), { defaultValue: value });
}

/** Several values of one design list, joined for one row ("Drama, Comedy, Thriller"). */
export function designValuesLabel(
  t: TFunction,
  list: DesignValueList,
  values: readonly string[],
  lang: DateLang,
): string {
  return joinList(
    values.map((value) => designValueLabel(t, list, value)),
    lang,
  );
}

/** Label and value of an "Appearance" row ("Hair": "Black · Curly · Short"). */
export function appearanceRowWords(
  t: TFunction,
  row: AppearanceRow,
  lang: DateLang = 'en',
): { title: string; value: string } {
  switch (row.key) {
    case 'nationality':
      return { title: t('profileFields.rows.nationality'), value: countryLabel(row.code, lang) };
    case 'facialHair':
      return { title: t('profileFields.rows.facialHair'), value: designValueLabel(t, 'facialHair', row.value) };
    case 'gender':
      return { title: t('profile.book.gender'), value: t(valueLabelKey('gender', row.value), { defaultValue: row.value }) };
    case 'eyes':
      return { title: t('profile.book.eyes'), value: t(valueLabelKey('eyeColor', row.value), { defaultValue: row.value }) };
    case 'hair':
      return {
        title: t('profile.book.hair'),
        value: row.parts
          .map((part) =>
            part.field === 'hairColor'
              ? t(valueLabelKey('hairColor', part.value), { defaultValue: part.value })
              : t(`hub.opt.${part.field}.${part.value}`, { defaultValue: part.value }),
          )
          .join(' · '),
      };
    case 'skin':
      return { title: t('profile.book.skin'), value: t(`hub.opt.skinTone.${row.value}`, { defaultValue: row.value }) };
    case 'build':
      return { title: t('profile.book.build'), value: t(valueLabelKey('build', row.value), { defaultValue: row.value }) };
    case 'height':
      return { title: t('profile.spec.height'), value: t('profile.spec.cm', { n: row.cm }) };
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
    case 'basedIn':
      return { title: t('profile.book.basedIn'), value: locationLabel(row.city, row.governorate, lang) };
    case 'travel':
      return row.governorates.length > 0
        ? {
            title: t('profile.book.workLocations'),
            value: row.governorates.map((g) => governorateLabel(g, lang)).join(lang === 'ar' ? '، ' : ', '),
          }
        : { title: t('profile.book.travel'), value: t(valueLabelKey('travel', row.readiness)) };
    case 'travelOpen':
      return { title: t('profile.book.travel'), value: t('profile.book.openToTravel') };
    case 'remoteWork':
      return {
        title: t('profileFields.rows.remoteWork'),
        value: row.available ? t('profileFields.rows.remoteAvailable') : t('profileFields.rows.remoteUnavailable'),
      };
    case 'schedule':
      return { title: t('profileFields.rows.schedule'), value: designValueLabel(t, 'workSchedule', row.value) };
    case 'passport':
      return {
        title: t('profile.book.passport'),
        value: row.hasPassport ? t('profile.book.yes') : t('profile.book.no'),
      };
  }
}

/** Label and value of a "Professional experience" row. */
export function experienceRowWords(t: TFunction, row: ExperienceRow): { title: string; value: string } {
  switch (row.key) {
    case 'acting':
      return { title: t('profileFields.rows.experienceActing'), value: designValueLabel(t, 'experienceLevel', row.level) };
    case 'modeling':
      return {
        title: t('profileFields.rows.experienceModeling'),
        value: designValueLabel(t, 'experienceLevel', row.level),
      };
    case 'commercial':
      return {
        title: t('profileFields.rows.experienceCommercial'),
        value: designValueLabel(t, 'experienceLevel', row.level),
      };
    case 'completedBookings':
      return { title: t('profile.book.completedBookings'), value: String(row.count) };
  }
}

/** Label and value of a "Reviews & trust" row. */
export function trustRowWords(t: TFunction, row: TrustRow, lang: DateLang): { title: string; value: string } {
  switch (row.key) {
    case 'identity':
      return {
        title: t('profile.book.identity'),
        value: row.verified ? t('profile.verified') : t('profile.book.notVerified'),
      };
    case 'reviews':
      return { title: t('profile.book.reviewsRow'), value: t('profile.book.ratingOutOf', { avg: row.average.toFixed(1) }) };
    case 'photos':
      return {
        title: t('profile.book.profilePhotos'),
        value:
          row.recent || row.oldest === null
            ? t('profile.book.recentlyUpdated')
            : t('profile.book.photosFrom', { month: formatMonthYear(row.oldest, lang) }),
      };
  }
}

/** Label of a "Measurements" cell. */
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
    case 'weight':
      return t('profile.spec.weight');
  }
}

/** The value of a "Measurements" cell. */
export function measurementValue(t: TFunction, row: MeasurementRow): string {
  switch (row.key) {
    case 'clothing':
    case 'topSize':
      return t(valueLabelKey('clothingSize', row.size), { defaultValue: row.size });
    case 'shoe':
      return t('profile.spec.shoeEu', { n: row.eu });
    case 'weight':
      return t('profile.spec.kg', { n: row.kg });
    default:
      return t('profile.spec.cm', { n: row.cm });
  }
}
