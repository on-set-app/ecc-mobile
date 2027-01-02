import type { TFunction } from 'i18next';

import type { MissingItemKey } from '../shared/constants/completeness';
import type { BookingView } from '../shared/dto/booking';
import type { DiscoverRoleView } from '../shared/dto/discovery';
import type { HubInvitation, HubNextDeadline, HubNextShoot } from '../shared/dto/hub';

import { calendarDayToLocalDate } from './apply-deadline';
import { isolate } from './bidi';
import { bookingDates, bookingFee, bookingPlace, shootSpan } from './booking-facts';
import { daysBetween, toCalendarDay } from './calendar-days';
import { formatWeekdayDay, joinList, type DateLang } from './date-format';
import { deadlineStateOf, hasShootEnded } from './discover-chips';
import { cityLabel } from './location-labels';
import { formatEgp } from './pay-display';
import { missingItemRoute, PROFILE_GALLERY_ROUTE } from './profile-edit-routes';
import { shootWindowDays } from './shoot-window';
import { talentCategoryLabel } from './talent-types';

// =============================================================================
// Talent Today (simplification step 5).
// -----------------------------------------------------------------------------
// One ordered list, in the order of what needs the talent first:
//   1. the offer waiting longest for an answer (card, amber "View offer"),
//   2. "Up next": the next shoot, invitations to apply, the saved role
//      closing soonest, the profile nudge; each row only when it has data,
//   3. "Roles for you": a few matched roles.
// A section with nothing real in it shows one sample of what will appear
// there (homeSamples, below), marked "Example", never a real item.
// Every decision and every string is built here, away from the screen, so
// the ordering, the omissions and the en/ar wording are tested in Jest.
// =============================================================================

/** Rows under "Roles for you". The Roles tab has the rest. */
export const HOME_ROLE_SUGGESTIONS = 4;
/** One feed page is enough to fill the suggestions after filtering. */
export const HOME_ROLE_FETCH_LIMIT = 10;
/**
 * Offers are read whole, page by page (collectPages), so the oldest offer is
 * never on an unread page. 50 a page is the API maximum; 3 pages bound the
 * screen's cost.
 */
export const HOME_LIST_PAGE_LIMIT = 50;
export const HOME_LIST_MAX_PAGES = 3;

/** Relative wording ("Shoot tomorrow") only inside 48 hours (DESIGN.md). */
const TODAY = 0;
const TOMORROW = 1;
/** The server reports a finished profile as 100. */
const COMPLETE = 100;

/**
 * Missing comp-card items that are photos to add. `primary_photo` is not:
 * it asks the talent to pick a cover among photos they already have.
 */
const PHOTO_ITEMS: ReadonlySet<string> = new Set<MissingItemKey>([
  'headshot',
  'full_body',
  'profile_shot',
  'three_quarter',
  'digitals',
]);
/** From this many missing photos the nudge counts them ("Add 2 photos"). */
const PHOTO_COUNT_FROM = 2;

const DOT = ' · ';

function dotted(parts: readonly (string | null | undefined)[]): string {
  return parts.filter((part): part is string => Boolean(part)).join(DOT);
}

function isolated(part: string | null | undefined): string | null {
  return part ? isolate(part) : null;
}

/** Whole platform days from `now` to `iso`; negative for the past. */
function daysFromNow(iso: string, now: Date): number {
  return daysBetween(toCalendarDay(now), toCalendarDay(new Date(iso)));
}

// ---------------------------------------------------------------------------
// Offer card
// ---------------------------------------------------------------------------

export interface OfferLine {
  readonly bookingId: string;
  /** "Lead in Summer juice ad" */
  readonly title: string;
  /** "EGP 4,000 · 12–14 Jan · Giza": fee, shoot dates, place. */
  readonly terms: string;
}

export interface OfferCardModel extends OfferLine {
  /** "Offer · answer by Fri 9 Jan", or "Offer · sent Tue 6 Jan" with no reply-by day. */
  readonly label: string;
  /** The other offers, oldest first, behind the "N more offers" link. */
  readonly others: readonly OfferLine[];
}

function offerLine(offer: BookingView, lang: DateLang, t: TFunction): OfferLine {
  const role = offer.role;
  return {
    bookingId: offer.id,
    title: role
      ? t('home.offers.roleIn', { role: isolate(role.title), project: isolate(role.projectTitle) })
      : t('home.offers.fallbackTitle'),
    terms: dotted([
      isolated(bookingFee(offer, lang, t)),
      isolated(bookingDates(offer, lang, t)),
      isolated(bookingPlace(offer, lang)),
    ]),
  };
}

/**
 * The offer card, or null when no offer waits. `offers` comes from
 * pendingOffersOf: oldest first, the one most at risk of being withdrawn.
 * The chip names the producer's reply-by day when the offer has one (the
 * design's "answer by"), else the day the offer was sent.
 */
export function offerCard(
  offers: readonly BookingView[],
  lang: DateLang,
  t: TFunction,
): OfferCardModel | null {
  const [first, ...rest] = offers;
  if (!first) return null;
  return {
    ...offerLine(first, lang, t),
    label: first.replyBy
      ? t('home.offers.answerBy', { date: formatWeekdayDay(calendarDayToLocalDate(first.replyBy), lang) })
      : t('home.offers.label', { date: formatWeekdayDay(first.issuedAt, lang) }),
    others: rest.map((offer) => offerLine(offer, lang, t)),
  };
}

// ---------------------------------------------------------------------------
// Up next
// ---------------------------------------------------------------------------

interface RowText {
  readonly title: string;
  readonly subtitle: string;
}

export type UpNextRow =
  | (RowText & { readonly kind: 'shoot'; readonly bookingId: string })
  | (RowText & { readonly kind: 'invitations' })
  | (RowText & { readonly kind: 'deadline'; readonly roleId: string })
  | (RowText & { readonly kind: 'profile'; readonly route: string });

/** The own-profile fields the nudge reads: the server's completeness logic. */
export interface ProfileCompleteness {
  readonly completeness: number;
  readonly missingItems: readonly string[];
}

export interface UpNextInput {
  readonly nextShoot: HubNextShoot | null;
  /** The hub's invitation list: capped at 5 by the server, names the projects. */
  readonly invitations: readonly HubInvitation[];
  readonly nextDeadline: HubNextDeadline | null;
  /** Null until the own profile has been read: no nudge then. */
  readonly profile: ProfileCompleteness | null;
}

function isMultiDay(shoot: HubNextShoot): boolean {
  // Listed shoot days decide on their own; the derived start/end only
  // speak for a RANGE shoot.
  const days = shootWindowDays(shoot);
  if (days.length > 0) return days.length > 1;
  return (
    shoot.shootEnd !== null &&
    toCalendarDay(new Date(shoot.shootEnd)) !== toCalendarDay(new Date(shoot.shootStart))
  );
}

/** "Shoot today", "Shoot tomorrow", "Shoot Sun 4 Jan" or "Shoot 12–14 Jan". */
function shootRow(shoot: HubNextShoot, lang: DateLang, t: TFunction, now: Date): UpNextRow {
  const days = daysFromNow(shoot.shootStart, now);
  const when = isMultiDay(shoot)
    ? (shootSpan(shoot, lang, t) ?? formatWeekdayDay(shoot.shootStart, lang))
    : formatWeekdayDay(shoot.shootStart, lang);
  const title =
    days === TODAY
      ? t('home.upNext.shootToday')
      : days === TOMORROW
        ? t('home.upNext.shootTomorrow')
        : t('home.upNext.shoot', { when });
  // The street address exists only when the server reveals it; else the city.
  const place = shoot.addressLine ?? (shoot.city ? cityLabel(shoot.city, lang) : null);
  return {
    kind: 'shoot',
    bookingId: shoot.bookingId,
    title,
    subtitle: dotted([isolate(shoot.roleTitle), isolate(shoot.projectTitle), isolated(place)]),
  };
}

/** "Invitations to apply" / "Ramadan series, Music video" (the design's row). */
function invitationsRow(invitations: readonly HubInvitation[], lang: DateLang, t: TFunction): UpNextRow {
  const projects = [...new Set(invitations.map((row) => row.projectTitle))].map(isolate);
  return {
    kind: 'invitations',
    title: t('home.upNext.invites'),
    subtitle: joinList(projects, lang),
  };
}

/** "Saved role closes Fri 9 Jan" / "Lead · Summer juice ad". */
function deadlineRow(
  deadline: HubNextDeadline,
  lang: DateLang,
  t: TFunction,
  now: Date,
): UpNextRow | null {
  const days = daysFromNow(deadline.applyDeadline, now);
  if (days < TODAY) return null;
  const title =
    days === TODAY
      ? t('home.upNext.deadlineToday')
      : days === TOMORROW
        ? t('home.upNext.deadlineTomorrow')
        : t('home.upNext.deadline', { when: formatWeekdayDay(deadline.applyDeadline, lang) });
  return {
    kind: 'deadline',
    roleId: deadline.roleId,
    title,
    subtitle: dotted([isolate(deadline.roleTitle), isolate(deadline.projectTitle)]),
  };
}

/**
 * The completeness nudge, from the server's completeness and missing items
 * (the profile's progress row reads the same fields): "Add 2 photos to your
 * profile" when two or more photos are missing, else the first missing item
 * in the server's order ("Add a short bio"). Null when the profile is done.
 * `route`: the editor that adds that item (missingItemRoute).
 */
function profileRow(profile: ProfileCompleteness, t: TFunction): UpNextRow | null {
  if (profile.completeness >= COMPLETE) return null;
  const photos = profile.missingItems.filter((key) => PHOTO_ITEMS.has(key));
  const first = profile.missingItems[0];
  const countsPhotos = photos.length >= PHOTO_COUNT_FROM;
  const title = countsPhotos
    ? t('home.upNext.photos', { count: photos.length })
    : first !== undefined
      ? t([`profile.next.${first}`, 'profile.next.generic'])
      : t('profile.next.generic');
  // The row opens the editor that adds what it names (Manage media for photos).
  const route = countsPhotos ? PROFILE_GALLERY_ROUTE : missingItemRoute(first);
  return { kind: 'profile', title, subtitle: t('profile.next.why'), route };
}

/**
 * The "Up next" rows, in order: next shoot, invitations, the saved role
 * closing soonest, the profile nudge. A row with nothing to say is left out;
 * no rows means the card is not drawn.
 */
export function upNextRows(
  input: UpNextInput,
  lang: DateLang,
  t: TFunction,
  now: Date = new Date(),
): UpNextRow[] {
  const rows: (UpNextRow | null)[] = [
    input.nextShoot ? shootRow(input.nextShoot, lang, t, now) : null,
    input.invitations.length > 0
      ? invitationsRow(input.invitations, lang, t)
      : null,
    input.nextDeadline ? deadlineRow(input.nextDeadline, lang, t, now) : null,
    input.profile ? profileRow(input.profile, t) : null,
  ];
  return rows.filter((row): row is UpNextRow => row !== null);
}

// ---------------------------------------------------------------------------
// Roles for you
// ---------------------------------------------------------------------------

/**
 * Roles worth showing on Today: still open, not already applied to, and not
 * finished shooting. Feed order (best match first) is kept.
 */
export function homeRoleSuggestions(
  roles: readonly DiscoverRoleView[],
  max: number = HOME_ROLE_SUGGESTIONS,
): DiscoverRoleView[] {
  return roles
    .filter(
      (role) =>
        role.myApplicationStatus === null &&
        role.closedAt === null &&
        deadlineStateOf(role.project.applyDeadline)?.expired !== true &&
        !hasShootEnded(role.project.shootEnd),
    )
    .slice(0, max);
}

// ---------------------------------------------------------------------------
// Empty, partial failure, full failure
// ---------------------------------------------------------------------------

export interface TalentHomeContent {
  offers: number;
  upNext: number;
  roles: number;
  /** One-time prompt cards (round 4 set 3). */
  prompts: number;
}

/** True when no section has anything: the screen shows its one empty state. */
export function isTalentHomeEmpty(content: TalentHomeContent): boolean {
  return (
    content.offers === 0 && content.upNext === 0 && content.roles === 0 && content.prompts === 0
  );
}

/** Which of Today's reads failed on the last load. */
export interface TodayReads {
  /** GET /talents/me/hub: the shoot, the saved deadline, the invitations. */
  readonly hubFailed: boolean;
  readonly offersFailed: boolean;
  readonly rolesFailed: boolean;
}

/**
 * Which sections show their sample: one made-up item, marked "Example",
 * standing in for what will appear there, with a button to somewhere real.
 * A section gets its sample when its read succeeded and came back empty; a
 * failed read shows no sample (nothing is known about it, and its retry
 * says so). The sample goes as soon as the section has something real.
 * Prompts have no sample: they are questions, not something that arrives.
 */
export interface HomeSamples {
  readonly offer: boolean;
  readonly upNext: boolean;
  readonly roles: boolean;
}

export function homeSamples(reads: TodayReads, content: TalentHomeContent): HomeSamples {
  return {
    offer: !reads.offersFailed && content.offers === 0,
    upNext: !reads.hubFailed && content.upNext === 0,
    roles: !reads.rolesFailed && content.roles === 0,
  };
}

/**
 * What the screen draws below the title once the reads have settled:
 *   error — every list read failed: the full-screen error with Retry.
 *   list  — the sections that loaded, and the samples of the empty ones
 *           (homeSamples). `upNextError` puts an inline error with Retry
 *           where "Up next" would be (the hub read failed). `footer` is a
 *           retry line when nothing real is drawn because a side read
 *           failed. With nothing failed, an empty Today is its samples:
 *           they say what will come and where to go, so no all-clear line.
 */
export type TodayLayout =
  | { readonly kind: 'error' }
  | {
      readonly kind: 'list';
      readonly upNextError: boolean;
      readonly samples: HomeSamples;
      readonly footer: 'retry' | null;
    };

export function todayLayout(reads: TodayReads, content: TalentHomeContent): TodayLayout {
  if (reads.hubFailed && reads.offersFailed && reads.rolesFailed) return { kind: 'error' };
  const empty = isTalentHomeEmpty(content);
  // A failed hub read already shows its own retry in the Up next slot.
  const footer = empty && !reads.hubFailed && (reads.offersFailed || reads.rolesFailed) ? 'retry' : null;
  return { kind: 'list', upNextError: reads.hubFailed, samples: homeSamples(reads, content), footer };
}

// ---------------------------------------------------------------------------
// Samples: made-up, generic, worded here in en and ar
// ---------------------------------------------------------------------------

/** The sample offer's reply-by day and the sample shoot, days from today. */
const SAMPLE_REPLY_IN_DAYS = 3;
const SAMPLE_SHOOT_IN_DAYS = 12;
const SAMPLE_OFFER_FEE_EGP = 5000;
const SAMPLE_ROLE_FEE_EGP = 3000;
/** Cities stored as the API stores them (cityLabel translates). */
const SAMPLE_OFFER_CITY = 'Giza';
const SAMPLE_ROLE_CITY = 'Cairo';
const SAMPLE_ROLE_CATEGORY = 'ACTOR';
const DAY_MS = 24 * 60 * 60 * 1000;

function daysAhead(now: Date, days: number): Date {
  return new Date(now.getTime() + days * DAY_MS);
}

/** "Example, …": the sample tag is said first, so it is never taken for a real item. */
function exampleLabel(t: TFunction, parts: readonly string[]): string {
  return [t('home.samples.tag'), ...parts].filter(Boolean).join(', ');
}

export interface SampleOfferModel {
  /** "Offer · answer by Tue 5 Jan": dated from today, so it never looks old. */
  readonly label: string;
  /** "Lead in Juice commercial" */
  readonly title: string;
  /** "EGP 5,000 · Thu 14 Jan · Giza" */
  readonly terms: string;
  readonly accessibilityLabel: string;
}

/** The sample offer card: the same three lines a real offer has. */
export function sampleOffer(lang: DateLang, t: TFunction, now: Date = new Date()): SampleOfferModel {
  const label = t('home.offers.answerBy', {
    date: formatWeekdayDay(daysAhead(now, SAMPLE_REPLY_IN_DAYS), lang),
  });
  const title = t('home.offers.roleIn', {
    role: isolate(t('home.samples.offer.role')),
    project: isolate(t('home.samples.offer.project')),
  });
  const terms = dotted([
    isolate(formatEgp(SAMPLE_OFFER_FEE_EGP, lang)),
    isolate(formatWeekdayDay(daysAhead(now, SAMPLE_SHOOT_IN_DAYS), lang)),
    isolate(cityLabel(SAMPLE_OFFER_CITY, lang)),
  ]);
  return { label, title, terms, accessibilityLabel: exampleLabel(t, [label, title, terms]) };
}

export interface SampleRowModel extends RowText {
  readonly accessibilityLabel: string;
}

/** The sample "Up next" row: a shoot, as a booked offer becomes one. */
export function sampleUpNextRow(lang: DateLang, t: TFunction, now: Date = new Date()): SampleRowModel {
  const title = t('home.upNext.shoot', {
    when: formatWeekdayDay(daysAhead(now, SAMPLE_SHOOT_IN_DAYS), lang),
  });
  const subtitle = dotted([
    isolate(t('home.samples.offer.role')),
    isolate(t('home.samples.offer.project')),
    isolate(cityLabel(SAMPLE_OFFER_CITY, lang)),
  ]);
  return { title, subtitle, accessibilityLabel: exampleLabel(t, [title, subtitle]) };
}

export interface SampleRoleModel {
  /** "Supporting role · Family drama series", as a role tile's title. */
  readonly title: string;
  /** "Actor · Cairo" */
  readonly subtitle: string;
  /** "EGP 3,000" */
  readonly meta: string;
  readonly accessibilityLabel: string;
}

/** The sample role: a role tile's three lines (role-tile.ts). */
export function sampleRole(lang: DateLang, t: TFunction): SampleRoleModel {
  const title = dotted([isolate(t('home.samples.role.role')), isolate(t('home.samples.role.project'))]);
  const subtitle = dotted([
    talentCategoryLabel(t, SAMPLE_ROLE_CATEGORY),
    cityLabel(SAMPLE_ROLE_CITY, lang),
  ]);
  const meta = isolate(formatEgp(SAMPLE_ROLE_FEE_EGP, lang));
  return { title, subtitle, meta, accessibilityLabel: exampleLabel(t, [title, subtitle, meta]) };
}
