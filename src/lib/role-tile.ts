import type { TFunction } from 'i18next';

import type { DiscoverRoleView } from '../shared/dto/discovery';

import { isolate } from './bidi';
import type { DateLang } from './date-format';
import { deadlineStateOf, deadlineWordingOf, hasShootEnded, matchTierOf } from './discover-chips';
import { cityLabel } from './location-labels';
import { talentCategoryLabel } from './talent-types';

// =============================================================================
// The three lines of a role tile (Today's "Roles for you", the Roles grid,
// Saved roles), as the Tile draws them:
//   title     the role · the project
//   subtitle  the talent type · the city
//   meta      where the talent stands with it: closed or ended first, then
//             their application's status, else the fee and either a
//             deadline inside the warning window ("2 days left") or the
//             match tier, else "Open role".
// Said once per tile: the status sits here and nowhere else on it.
// =============================================================================

const DOT = ' · ';

export interface RoleTileText {
  readonly title: string;
  readonly subtitle: string;
  readonly meta: string;
}

function dotted(parts: readonly (string | null | undefined)[]): string {
  return parts.filter((part): part is string => Boolean(part)).join(DOT);
}

/**
 * `pay` is the fee as the app words it (usePayLabel), or null to leave it
 * out. `now` is for tests.
 */
export function roleTileText(
  role: DiscoverRoleView,
  lang: DateLang,
  t: TFunction,
  pay: string | null,
  now: Date = new Date(),
): RoleTileText {
  const city = role.project.city?.trim();
  const title = dotted([isolate(role.title), isolate(role.project.title)]);
  const subtitle = dotted([
    talentCategoryLabel(t, role.category),
    city ? cityLabel(city, lang) : null,
  ]);

  let meta: string;
  if (role.closedAt !== null || deadlineStateOf(role.project.applyDeadline, now)?.expired) {
    // Closed by the producer, or its apply-by date has passed: a saved role
    // keeps its card in the Closed group, labelled the same either way.
    meta = t('search.closed');
  } else if (hasShootEnded(role.project.shootEnd, now)) {
    meta = t('search.ended');
  } else if (role.myApplicationStatus) {
    meta = t(`applications.status.${role.myApplicationStatus}`, {
      defaultValue: role.myApplicationStatus,
    });
  } else {
    meta =
      dotted([pay ? isolate(pay) : null, urgentDeadline(role, t, now) ?? matchLabel(role, t)]) ||
      t('roleTile.open');
  }
  return { title, subtitle, meta };
}

function matchLabel(role: DiscoverRoleView, t: TFunction): string | null {
  const tier = matchTierOf(role.matchPct);
  return tier === 'STRONG' ? t('search.match.strong') : tier === 'GOOD' ? t('search.match.good') : null;
}

/** "Closes today", "2 days left": only inside the warning window. */
function urgentDeadline(role: DiscoverRoleView, t: TFunction, now: Date): string | null {
  const state = deadlineStateOf(role.project.applyDeadline, now);
  if (!state) return null;
  switch (deadlineWordingOf(state)) {
    case 'closing':
      return t('search.deadline.closing');
    case 'closesToday':
      return t('search.deadline.closesToday');
    case 'daysLeft':
      return t('search.deadline.daysLeft', { count: state.days });
    case 'applyBy':
      return null;
  }
}

/**
 * Items in rows of two for a two-column grid; the last row may hold one
 * (it keeps a half-width tile, never a stretched one).
 */
export function inPairs<T>(items: readonly T[]): (readonly [T] | readonly [T, T])[] {
  const rows: (readonly [T] | readonly [T, T])[] = [];
  for (let i = 0; i < items.length; i += 2) {
    const second = items[i + 1];
    rows.push(i + 1 < items.length ? [items[i], second as T] : [items[i]]);
  }
  return rows;
}

/**
 * Whether any of `fields` contains the search text, ignoring case; an empty
 * search matches everything. Narrows the Roles tab's Invited and Applied
 * lists, which are read whole.
 */
export function matchesQuery(query: string, fields: readonly (string | null | undefined)[]): boolean {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return true;
  return fields.some((field) => field?.toLocaleLowerCase().includes(needle));
}

export type GridRow<T> =
  | { readonly kind: 'pair'; readonly items: readonly [T] | readonly [T, T] }
  | { readonly kind: 'full'; readonly item: T };

/**
 * A mixed list as grid rows: each run of `tiled` items in rows of two, any
 * other item on a row of its own (a group header, an Undo line).
 */
export function gridRows<T>(items: readonly T[], tiled: (item: T) => boolean): GridRow<T>[] {
  const rows: GridRow<T>[] = [];
  let run: T[] = [];
  const flush = () => {
    for (const pair of inPairs(run)) rows.push({ kind: 'pair', items: pair });
    run = [];
  };
  for (const item of items) {
    if (tiled(item)) {
      run.push(item);
    } else {
      flush();
      rows.push({ kind: 'full', item });
    }
  }
  flush();
  return rows;
}
