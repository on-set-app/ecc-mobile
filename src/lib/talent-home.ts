import type { TFunction } from 'i18next';

import type { MissingItemKey } from '../shared/constants/completeness';
import type { BookingView } from '../shared/dto/booking';
import type { DiscoverRoleView } from '../shared/dto/discovery';
import type { HubInvitation, HubNextDeadline, HubNextShoot } from '../shared/dto/hub';

import { isolate } from './bidi';
import { bookingDates, bookingFee, bookingPlace, shootSpan } from './booking-facts';
import { daysBetween, toCalendarDay } from './calendar-days';
import { formatWeekdayDay, joinList, type DateLang } from './date-format';
import { hasShootEnded, matchTierOf } from './discover-chips';
import { cityLabel } from './location-labels';
import { shootWindowDays } from './shoot-window';

// =============================================================================
// Talent Today (simplification step 5, mockup "TalentToday").
// -----------------------------------------------------------------------------
// One ordered list, in the order of what needs the talent first:
//   1. the offer waiting longest for an answer (card, amber "View offer"),
//   2. "Up next": the next shoot, invitations to apply, the saved role
//      closing soonest, the profile nudge; each row only when it has data,
//   3. "Roles for you": a few matched roles.
// Every decision and every string is built here, away from the screen, so
// the ordering, the omissions and the en/ar wording are tested in Jest.
// =============================================================================

/** Rows under "Roles for you". The Roles tab has the rest. */
export const HOME_ROLE_SUGGESTIONS = 3;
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
  /** "Offer · sent Tue 6 Jan" */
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
 * Bookings carry no answer-by date, so the card says when the offer was sent.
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
    label: t('home.offers.label', { date: formatWeekdayDay(first.issuedAt, lang) }),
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
  | (RowText & { readonly kind: 'profile' });

/** The own-profile fields the nudge reads: the server's completeness logic. */
export interface ProfileCompleteness {
  readonly completeness: number;
  readonly missingItems: readonly string[];
}

export interface UpNextInput {
  readonly nextShoot: HubNextShoot | null;
  /** The hub's invitation list: capped at 5 by the server, names the projects. */
  readonly invitations: readonly HubInvitation[];
  /** The uncapped count (`counters.pendingInvitations`); absent on an older backend. */
  readonly pendingInvitations?: number;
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

/** "2 invitations to apply" / "In Apps · Ramadan series, Music video". */
function invitationsRow(
  invitations: readonly HubInvitation[],
  count: number,
  lang: DateLang,
  t: TFunction,
): UpNextRow {
  const projects = [...new Set(invitations.map((row) => row.projectTitle))].map(isolate);
  return {
    kind: 'invitations',
    title: t('home.upNext.invites', { count }),
    subtitle: t('home.upNext.invitesWhere', { projects: joinList(projects, lang) }),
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
 */
function profileRow(profile: ProfileCompleteness, t: TFunction): UpNextRow | null {
  if (profile.completeness >= COMPLETE) return null;
  const photos = profile.missingItems.filter((key) => PHOTO_ITEMS.has(key));
  const first = profile.missingItems[0];
  const title =
    photos.length >= PHOTO_COUNT_FROM
      ? t('home.upNext.photos', { count: photos.length })
      : first !== undefined
        ? t([`profile.next.${first}`, 'profile.next.generic'])
        : t('profile.next.generic');
  return { kind: 'profile', title, subtitle: t('profile.next.why') };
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
  // The list is capped, so the count comes from the uncapped counter when
  // the server sends it, and never reads below what the list shows.
  const invitationCount = Math.max(input.pendingInvitations ?? 0, input.invitations.length);
  const rows: (UpNextRow | null)[] = [
    input.nextShoot ? shootRow(input.nextShoot, lang, t, now) : null,
    input.invitations.length > 0
      ? invitationsRow(input.invitations, invitationCount, lang, t)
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
        !hasShootEnded(role.project.shootEnd),
    )
    .slice(0, max);
}

export interface RoleRow {
  readonly roleId: string;
  /** "Mother · Ramadan series" */
  readonly title: string;
  /** "Strong match · Cairo"; no match words below the Good tier. */
  readonly subtitle: string;
}

export function roleRows(
  roles: readonly DiscoverRoleView[],
  lang: DateLang,
  t: TFunction,
): RoleRow[] {
  return roles.map((role) => {
    const tier = matchTierOf(role.matchPct);
    const match =
      tier === 'STRONG' ? t('search.match.strong') : tier === 'GOOD' ? t('search.match.good') : null;
    const city = role.project.city?.trim();
    return {
      roleId: role.id,
      title: dotted([isolate(role.title), isolate(role.project.title)]),
      subtitle: dotted([match, city ? cityLabel(city, lang) : null]),
    };
  });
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
 * What the screen draws below the title once the reads have settled:
 *   error — every list read failed: the full-screen error with Retry.
 *   list  — the sections that loaded. `upNextError` puts an inline error
 *           with Retry where "Up next" would be (the hub read failed).
 *           `footer` is the all-clear state only when nothing is drawn and
 *           nothing failed; when nothing is drawn because a side read
 *           failed, a retry line instead, never "Nothing needs you".
 */
export type TodayLayout =
  | { readonly kind: 'error' }
  | {
      readonly kind: 'list';
      readonly upNextError: boolean;
      readonly footer: 'allClear' | 'retry' | null;
    };

export function todayLayout(reads: TodayReads, content: TalentHomeContent): TodayLayout {
  if (reads.hubFailed && reads.offersFailed && reads.rolesFailed) return { kind: 'error' };
  const empty = isTalentHomeEmpty(content);
  // A failed hub read already shows its own retry in the Up next slot.
  const footer = !empty || reads.hubFailed ? null : reads.offersFailed || reads.rolesFailed ? 'retry' : 'allClear';
  return { kind: 'list', upNextError: reads.hubFailed, footer };
}
