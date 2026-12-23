import type { TFunction } from 'i18next';

import { formatDateRange, formatDayYear } from './date-format';
import { cityLabel } from './location-labels';
import { formatEgp } from './pay-display';
import { shootWindowDays, type ShootWindow } from './shoot-window';
import type { BookingView } from '../shared/dto/booking';

// =============================================================================
// The facts of a booking as the ticket and the booking screens print them.
// One place, so the thread's offer card, the booking screen and the bookings
// list never word the same fee or date two ways.
// =============================================================================

/** Characters of the booking id shown as its reference. */
const REFERENCE_LENGTH = 6;

/**
 * A short, stable reference for talking about a booking ("Offer · 4F2A9C").
 * The tail of the id — real data, set in the slate mono face, never a
 * stand-in for a localised word.
 */
export function bookingReference(bookingId: string): string {
  return bookingId.slice(-REFERENCE_LENGTH).toUpperCase();
}

/** The fee as the producer set it: an amount, or the pay status in words. Plain text, never a tag. */
export function bookingFee(booking: BookingView, lang: 'en' | 'ar', t: TFunction): string {
  return booking.agreedPayStatus === 'PAID' && booking.agreedPayAmountEgp != null
    ? formatEgp(booking.agreedPayAmountEgp, lang)
    : t(`projects.role.payStatus.${booking.agreedPayStatus}`, {
        defaultValue: booking.agreedPayStatus,
      });
}

/** The talent's terms rows: the fee and the usage rights, worded for the status. */
export interface TalentTerms {
  /** "Proposed rate" on an open offer; "Pay" once answered (the agreed fee). */
  feeLabelKey: 'bookings.rateLabel' | 'bookings.payLabel';
  fee: string;
  /** The producer's own words, or null when they left it to discuss directly. */
  usageTerms: string | null;
}

/**
 * The fee and usage rights the talent agreed to. Shown in every status: on
 * the offer they are what is proposed; once booked or completed they are
 * what was agreed, and the talent still needs them on the shoot day.
 */
export function talentTerms(booking: BookingView, lang: 'en' | 'ar', t: TFunction): TalentTerms {
  const usage = booking.usageTerms?.trim();
  return {
    feeLabelKey: booking.status === 'ISSUED' ? 'bookings.rateLabel' : 'bookings.payLabel',
    fee: bookingFee(booking, lang, t),
    usageTerms: usage ? usage : null,
  };
}

/** A "YYYY-MM-DD" shoot day as a local-noon Date, so no time zone moves it a day. */
function dayToDate(day: string): Date {
  const [y, m, d] = day.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

/** True when the listed days run without a gap (12, 13, 14 …). */
function isContiguous(days: readonly string[]): boolean {
  for (let i = 1; i < days.length; i += 1) {
    const gap = (dayToDate(days[i]).getTime() - dayToDate(days[i - 1]).getTime()) / 86_400_000;
    if (Math.round(gap) !== 1) return false;
  }
  return true;
}

/**
 * Shoot days in the app's one date format (date-format.ts): "7–15 Dec",
 * "16 Dec – 20 Jan", one day as "7 Dec". Listed days with gaps say how many
 * there are over their span ("3 days · 7–15 Dec"). Null when the project has
 * not published dates.
 */
export function shootSpan(window: ShootWindow, lang: 'en' | 'ar', t: TFunction): string | null {
  const days = shootWindowDays(window);
  if (days.length === 0) {
    return window.shootStart ? formatDateRange(window.shootStart, window.shootEnd, lang) : null;
  }
  const first = dayToDate(days[0]);
  const last = dayToDate(days[days.length - 1]);
  if (days.length === 1) return formatDayYear(first, lang);
  const range = formatDateRange(first, last, lang);
  return isContiguous(days) ? range : `${t('roles.shootDaysCount', { count: days.length })} · ${range}`;
}

/** Shoot days of a booking's role, or null when not published. */
export function bookingDates(booking: BookingView, lang: 'en' | 'ar', t: TFunction): string | null {
  return booking.role ? shootSpan(booking.role, lang, t) : null;
}

/**
 * Where the shoot is. The street address only exists on the talent's read of
 * an accepted booking (the server withholds it otherwise), so this falls back
 * to the city without ever hinting that an address is being held back.
 */
export function bookingPlace(booking: BookingView, lang: 'en' | 'ar'): string | null {
  const role = booking.role;
  if (!role) return null;
  if (role.addressLine) return role.addressLine;
  const city = role.city?.trim();
  return city ? cityLabel(city, lang) : null;
}
