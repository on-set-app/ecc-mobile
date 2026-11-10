import { calendarDaysAgo } from './chat-time';
import { formatDayYear, formatTime, type DateLang } from './date-format';
import { AR_INTL_LOCALE } from './intl-locale';
import {
  CLIENT_LINK_ERROR_CODES,
  CLIENT_LINK_EXTEND_DAYS,
  CLIENT_LINK_MAX_ENTRIES,
  CLIENT_LINK_NAME_MAX,
  ClientLinkStatuses,
  type ClientLinkEntryView,
  type ClientLinkPickView,
  type ClientLinkStatus,
  type ClientLinkView,
  type UpdateClientLinkInput,
} from '../shared/dto/client-link';
import type { ApplicationView } from '../shared/dto/application';
import type { ProjectStats, RoleView } from '../shared/dto/project';

// =============================================================================
// client-links — pure logic behind R-18 (Client links), R-18-new (create
// sheet) and the link detail screen. No React, so it is tested in node.
// Every date is written in the device's local time zone.
// =============================================================================

type Translate = (key: string, options?: Record<string, unknown>) => string;

/** Inside this window an expiry reads "today, 6 PM" / "tomorrow, 6 PM" (DESIGN.md). */
export const RELATIVE_EXPIRY_WINDOW_MS = 48 * 60 * 60 * 1000;
/** How many links' "picks seen" stamps the device keeps. */
export const CLIENT_LINK_SEEN_MAX = 200;

type LinkTiming = Pick<ClientLinkView, 'status' | 'expiresAt'>;

function isPast(iso: string, now: Date): boolean {
  const at = Date.parse(iso);
  return Number.isFinite(at) && at <= now.getTime();
}

/**
 * The status as of `now`: the server's word, except that an ACTIVE link whose
 * expiry passed while the screen was open reads EXPIRED (the server stops
 * serving it at that moment too).
 */
export function effectiveStatus(link: LinkTiming, now: Date = new Date()): ClientLinkStatus {
  if (link.status === ClientLinkStatuses.Active && isPast(link.expiresAt, now)) {
    return ClientLinkStatuses.Expired;
  }
  return link.status;
}

export function isLinkActive(link: LinkTiming, now: Date = new Date()): boolean {
  return effectiveStatus(link, now) === ClientLinkStatuses.Active;
}

/** Active links and the rest, each keeping the server's newest-first order. */
export function partitionLinks<T extends LinkTiming>(
  links: readonly T[],
  now: Date = new Date(),
): { active: T[]; inactive: T[] } {
  const active: T[] = [];
  const inactive: T[] = [];
  for (const link of links) (isLinkActive(link, now) ? active : inactive).push(link);
  return { active, inactive };
}

export function activeLinkCount(links: readonly LinkTiming[], now: Date = new Date()): number {
  return links.filter((l) => isLinkActive(l, now)).length;
}

/** The project screen's row subtitle: "2 active", or the invitation to share. */
export function projectRowSubtitle(
  links: readonly LinkTiming[] | null,
  t: Translate,
  now: Date = new Date(),
): string {
  const count = links ? activeLinkCount(links, now) : 0;
  return count > 0 ? t('clientLinks.row.active', { count }) : t('clientLinks.row.prompt');
}

/** "Sun 8 Nov" / "الأحد، 8 نوفمبر", in local time. */
export function weekdayDay(iso: string, lang: DateLang): string {
  return new Date(iso).toLocaleDateString(lang === 'ar' ? AR_INTL_LOCALE : 'en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

/** When an active link stops working: "Expires today, 6:00 PM" · "Expires Sun 8 Nov". */
export function expiresLine(
  expiresAt: string,
  lang: DateLang,
  t: Translate,
  now: Date = new Date(),
): string {
  const at = new Date(expiresAt);
  if (Number.isNaN(at.getTime())) return '';
  const ahead = at.getTime() - now.getTime();
  if (ahead > 0 && ahead <= RELATIVE_EXPIRY_WINDOW_MS) {
    const daysAhead = -calendarDaysAgo(expiresAt, now);
    const time = formatTime(at, lang);
    if (daysAhead <= 0) return t('clientLinks.expires.today', { time });
    if (daysAhead === 1) return t('clientLinks.expires.tomorrow', { time });
  }
  return t('clientLinks.expires.on', { date: weekdayDay(expiresAt, lang) });
}

/** An active card's meta line: "Expires Sun 8 Nov · 14 views". */
export function activeMetaLine(
  link: Pick<ClientLinkView, 'expiresAt' | 'viewCount'>,
  lang: DateLang,
  t: Translate,
  now: Date = new Date(),
): string {
  return `${expiresLine(link.expiresAt, lang, t, now)} · ${t('clientLinks.views', { count: link.viewCount })}`;
}

/** What tapping an inactive link does: back on, or seven more days. */
export type InactiveAction = 'turnOn' | 'extend';

export function inactiveAction(link: LinkTiming, now: Date = new Date()): InactiveAction {
  return isPast(link.expiresAt, now) ? 'extend' : 'turnOn';
}

/**
 * The PATCH behind "Extend 7 days". A link that was also turned off comes
 * back on with it: extending a link nobody can open would do nothing.
 */
export function extendPatch(link: LinkTiming): UpdateClientLinkInput {
  return link.status === ClientLinkStatuses.Off
    ? { extendByDays: CLIENT_LINK_EXTEND_DAYS, disabled: false }
    : { extendByDays: CLIENT_LINK_EXTEND_DAYS };
}

/** The status line of an inactive link: "Turned off" / "Expired 28 Oct". */
export function inactiveStatusLine(
  link: LinkTiming,
  lang: DateLang,
  t: Translate,
  now: Date = new Date(),
): string {
  return inactiveAction(link, now) === 'extend'
    ? t('clientLinks.status.expiredOn', { date: formatDayYear(link.expiresAt, lang, now) })
    : t('clientLinks.status.offLine');
}

/** The "Expired or turned off" row: "Expired 28 Oct · tap to extend". */
export function inactiveSubtitle(
  link: LinkTiming,
  lang: DateLang,
  t: Translate,
  now: Date = new Date(),
): string {
  const hint =
    inactiveAction(link, now) === 'extend'
      ? t('clientLinks.inactive.tapToExtend')
      : t('clientLinks.inactive.tapToTurnOn');
  return `${inactiveStatusLine(link, lang, t, now)} · ${hint}`;
}

/** The one line any link carries, whatever its state. */
export function statusLine(
  link: Pick<ClientLinkView, 'status' | 'expiresAt' | 'viewCount'>,
  lang: DateLang,
  t: Translate,
  now: Date = new Date(),
): string {
  return isLinkActive(link, now)
    ? activeMetaLine(link, lang, t, now)
    : `${inactiveStatusLine(link, lang, t, now)} · ${t('clientLinks.views', { count: link.viewCount })}`;
}

/** "N people". */
export function peopleCountLabel(count: number, t: Translate): string {
  return t('clientLinks.people', { count });
}

/**
 * A card's second line: "Lead — Daniel's sister · 2 people". Counts the
 * people the client actually sees when the server says so.
 */
export function linkDetailLine(
  link: Pick<ClientLinkView, 'roleTitle' | 'entryCount'> & { visibleEntryCount?: number | null },
  t: Translate,
): string {
  return `${link.roleTitle} · ${peopleCountLabel(link.visibleEntryCount ?? link.entryCount, t)}`;
}

/** The URL as shown (no scheme). The full URL is what is copied and shared. */
export function displayUrl(url: string): string {
  return url.replace(/^https?:\/\//i, '');
}

/** What the share sheet sends: one sentence, then the URL on its own line. */
export function shareMessage(link: Pick<ClientLinkView, 'roleTitle' | 'url'>, t: Translate): string {
  return t('clientLinks.shareMessage', { role: link.roleTitle, url: link.url });
}

/**
 * The copy for a client-link server code the screens name, or null to let
 * the shared API error copy speak.
 */
export function clientLinkErrorMessage(code: string | undefined, t: Translate): string | null {
  if (code === CLIENT_LINK_ERROR_CODES.ActiveLimit) return t('clientLinks.limitReached');
  if (code === CLIENT_LINK_ERROR_CODES.EntryLimit) {
    return t('clientLinks.new.entryLimit', { count: CLIENT_LINK_MAX_ENTRIES });
  }
  if (code === CLIENT_LINK_ERROR_CODES.ProjectNotLive) return t('clientLinks.errors.projectNotLive');
  if (code === CLIENT_LINK_ERROR_CODES.ApplicationsInvalid) {
    return t('clientLinks.errors.applicationsInvalid');
  }
  return null;
}

/** After this code the sheet's people list is stale and is fetched again. */
export function shouldRefetchPeople(code: string | undefined): boolean {
  return code === CLIENT_LINK_ERROR_CODES.ApplicationsInvalid;
}

/**
 * The toast after Create. With a PIN it names the PIN to send separately;
 * the PIN never goes in the shared message itself.
 */
export function createdToastMessage(link: Pick<ClientLinkView, 'pin'>, t: Translate): string {
  return link.pin
    ? t('clientLinks.new.createdWithPin', { pin: link.pin })
    : t('clientLinks.new.created');
}

// ----- Entries on the detail screen ------------------------------------------

/** Absent reads as shown (servers before visibleToClient). */
export function isEntryVisible(entry: Pick<ClientLinkEntryView, 'visibleToClient'>): boolean {
  return entry.visibleToClient !== false;
}

/** The people the client page shows right now. */
export function visibleEntryCount(
  entries: readonly Pick<ClientLinkEntryView, 'visibleToClient'>[],
): number {
  return entries.filter(isEntryVisible).length;
}

// ----- Picks: "seen" is kept on the device -----------------------------------

/** linkId → the latest submission time the producer has looked at. */
export type SeenMap = Readonly<Record<string, string>>;

type LinkPicks = Pick<ClientLinkView, 'id' | 'latestSubmissionAt'>;

export function hasUnseenPicks(link: LinkPicks, seen: SeenMap): boolean {
  if (!link.latestSubmissionAt) return false;
  const latest = Date.parse(link.latestSubmissionAt);
  if (!Number.isFinite(latest)) return false;
  const seenAt = seen[link.id] ? Date.parse(seen[link.id]) : Number.NaN;
  return !Number.isFinite(seenAt) || latest > seenAt;
}

/** Links with picks the producer has not opened, newest submission first. */
export function unseenPickLinks<T extends LinkPicks>(links: readonly T[], seen: SeenMap): T[] {
  return links
    .filter((l) => hasUnseenPicks(l, seen))
    .sort((a, b) => Date.parse(b.latestSubmissionAt ?? '') - Date.parse(a.latestSubmissionAt ?? ''));
}

/** The map with `linkId` marked seen up to `submittedAt`; the oldest stamps drop past the cap. */
export function withSeen(
  seen: SeenMap,
  linkId: string,
  submittedAt: string,
  max: number = CLIENT_LINK_SEEN_MAX,
): SeenMap {
  const entries = Object.entries({ ...seen, [linkId]: submittedAt })
    .sort((a, b) => Date.parse(b[1]) - Date.parse(a[1]))
    .slice(0, Math.max(1, max));
  return Object.fromEntries(entries);
}

/** A stored map back. Missing or corrupt → empty; non-string values are dropped. */
export function parseSeenMap(raw: string | null): SeenMap {
  if (!raw) return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).filter(
        (e): e is [string, string] => typeof e[1] === 'string',
      ),
    );
  } catch {
    return {};
  }
}

/** When picks arrived: "Today, 11:20 AM" · "Yesterday, 11:20 AM" · "8 Nov, 11:20 AM". */
export function submittedLabel(
  iso: string,
  lang: DateLang,
  t: Translate,
  now: Date = new Date(),
): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  const time = formatTime(at, lang);
  const daysAgo = calendarDaysAgo(iso, now);
  if (daysAgo <= 0) return t('clientLinks.time.today', { time });
  if (daysAgo === 1) return t('clientLinks.time.yesterday', { time });
  return t('clientLinks.time.onDay', { date: formatDayYear(at, lang, now), time });
}

function hasComment(pick: ClientLinkPickView): boolean {
  return (pick.comment ?? '').trim().length > 0;
}

/**
 * The picks worth showing: favourites first, then anyone the client wrote
 * about. A person with neither says nothing, so they are left out. The
 * client's own order is kept inside each group.
 */
export function orderedPicks(picks: readonly ClientLinkPickView[]): ClientLinkPickView[] {
  return [
    ...picks.filter((p) => p.favourite),
    ...picks.filter((p) => !p.favourite && hasComment(p)),
  ];
}

/** "2 favourites · 1 comment", or "No favourites". */
export function picksSummary(picks: readonly ClientLinkPickView[], t: Translate): string {
  const favourites = picks.filter((p) => p.favourite).length;
  const comments = picks.filter(hasComment).length;
  const parts = [
    favourites > 0
      ? t('clientLinks.picks.favourites', { count: favourites })
      : t('clientLinks.picks.noFavourites'),
  ];
  if (comments > 0) parts.push(t('clientLinks.picks.comments', { count: comments }));
  return parts.join(' · ');
}

// ----- Create sheet ----------------------------------------------------------

export type PersonFolder = 'shortlist' | 'to_review';

export interface PickPerson {
  readonly applicationId: string;
  readonly name: string;
  readonly folder: PersonFolder;
  readonly checked: boolean;
}

function toPerson(app: ApplicationView, folder: PersonFolder, checked: boolean): PickPerson {
  return {
    applicationId: app.id,
    name: app.talent?.displayName ?? '',
    folder,
    checked,
  };
}

/**
 * The sheet's starting list: the shortlist in shortlist order, checked (up to
 * the per-link cap), then everyone still to review, unchecked. An applicant
 * in both pages (a move between fetches) appears once, as shortlisted.
 */
export function defaultPeople(
  shortlist: readonly ApplicationView[],
  others: readonly ApplicationView[],
  max: number = CLIENT_LINK_MAX_ENTRIES,
): PickPerson[] {
  const seen = new Set<string>();
  const people: PickPerson[] = [];
  for (const app of shortlist) {
    if (seen.has(app.id)) continue;
    seen.add(app.id);
    people.push(toPerson(app, 'shortlist', people.length < max));
  }
  for (const app of others) {
    if (seen.has(app.id)) continue;
    seen.add(app.id);
    people.push(toPerson(app, 'to_review', false));
  }
  return people;
}

/** The index of the nearest checked person above (-1) or below (+1) `index`, or -1. */
function checkedNeighbour(people: readonly PickPerson[], index: number, direction: -1 | 1): number {
  for (let i = index + direction; i >= 0 && i < people.length; i += direction) {
    if (people[i].checked) return i;
  }
  return -1;
}

/** Whether a checked person can move up (-1) or down (+1) among the checked. */
export function canMoveChecked(
  people: readonly PickPerson[],
  index: number,
  direction: -1 | 1,
): boolean {
  return Boolean(people[index]?.checked) && checkedNeighbour(people, index, direction) !== -1;
}

/**
 * Move a checked person one place in the order the client sees: swap with
 * the nearest CHECKED person in that direction (unchecked rows in between
 * stay put). `position` is their new 1-based place, for the announcement;
 * null when nothing moved.
 */
export function moveChecked(
  people: readonly PickPerson[],
  index: number,
  direction: -1 | 1,
): { people: PickPerson[]; position: number | null } {
  const target = canMoveChecked(people, index, direction) ? checkedNeighbour(people, index, direction) : -1;
  if (target === -1) return { people: [...people], position: null };
  const next = [...people];
  [next[index], next[target]] = [next[target], next[index]];
  return { people: next, position: positionOf(next, target) };
}

export function selectedCount(people: readonly PickPerson[]): number {
  return people.filter((p) => p.checked).length;
}

/**
 * Check or uncheck one person. Checking past the cap is refused (the list
 * comes back unchanged and `refused` says why nothing happened).
 */
export function togglePerson(
  people: readonly PickPerson[],
  applicationId: string,
  max: number = CLIENT_LINK_MAX_ENTRIES,
): { people: PickPerson[]; refused: boolean } {
  const person = people.find((p) => p.applicationId === applicationId);
  if (!person) return { people: [...people], refused: false };
  if (!person.checked && selectedCount(people) >= max) {
    return { people: [...people], refused: true };
  }
  return {
    people: people.map((p) => (p.applicationId === applicationId ? { ...p, checked: !p.checked } : p)),
    refused: false,
  };
}

/** The application ids to send, in the order the client will see them. */
export function selectedIds(people: readonly PickPerson[]): string[] {
  return people.filter((p) => p.checked).map((p) => p.applicationId);
}

/** 1-based place among the checked people, or null when unchecked. */
export function positionOf(people: readonly PickPerson[], index: number): number | null {
  if (!people[index]?.checked) return null;
  return people.slice(0, index + 1).filter((p) => p.checked).length;
}

/** "{role} shortlist", cut to the name limit. */
export function defaultLinkName(roleTitle: string, t: Translate): string {
  return Array.from(t('clientLinks.new.defaultName', { role: roleTitle }))
    .slice(0, CLIENT_LINK_NAME_MAX)
    .join('')
    .trim();
}

export function canCreateLink(input: {
  name: string;
  roleId: string | null;
  people: readonly PickPerson[];
  busy: boolean;
}): boolean {
  const name = input.name.trim();
  return (
    !input.busy &&
    input.roleId !== null &&
    name.length > 0 &&
    name.length <= CLIENT_LINK_NAME_MAX &&
    selectedCount(input.people) > 0
  );
}

/**
 * Roles a link can be made for: those with someone shortlisted. Without the
 * counts (stats failed) every role is offered and the people list decides.
 */
export function rolesForLinks(
  roles: readonly RoleView[],
  stats: Pick<ProjectStats, 'roles'> | null,
): RoleView[] {
  if (!stats) return [...roles];
  const shortlisted = new Set(stats.roles.filter((r) => r.shortlisted > 0).map((r) => r.roleId));
  return roles.filter((r) => shortlisted.has(r.id));
}
