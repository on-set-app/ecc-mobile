import {
  DISCOVER_QUERY_MAX_LENGTH,
  DISCOVER_QUERY_MIN_LENGTH,
} from '../shared/constants/discovery';
import type {
  DiscoverRoleView,
  DiscoverRolesQuery,
  DiscoverRolesResult,
} from '../shared/dto/discovery';

import { collectPages } from './collect-pages';

// =============================================================================
// Talent project page, round 4 (design canvas "Project page B, picked").
// -----------------------------------------------------------------------------
// There is no talent-side "project with its roles" endpoint. The page opens
// from a role (`GET /discover/roles/:id` carries the project), and finds the
// project's other open roles through the existing feed: a free-text search on
// the project's title (the feed's `q` covers project titles), narrowed to the
// project's type, newest first, then kept only where `project.id` matches.
// Up to three pages are read, stopping once a page past the project's block
// of roles has none of them. The role the talent came from is always listed.
//
// The backend has been asked for a real project-roles endpoint; when it
// lands, only `loadProjectRoles` changes. Until then the count is shown only
// when the lookup ran to an answer (`exhaustive`), never on a guess.
// =============================================================================

/** Largest feed page the API serves. */
export const PROJECT_ROLES_FETCH_LIMIT = 50;
export const PROJECT_ROLES_MAX_PAGES = 3;

/** The feed query for a project's siblings, or null when the title can't be searched. */
export function projectRolesQuery(title: string): string | null {
  const q = title.trim().slice(0, DISCOVER_QUERY_MAX_LENGTH).trim();
  return q.length >= DISCOVER_QUERY_MIN_LENGTH ? q : null;
}

/**
 * The project's roles: the seed role plus every feed role on the same
 * project, once each, oldest first (the order the producer added them).
 */
export function projectRolesOf(
  seed: DiscoverRoleView,
  feed: readonly DiscoverRoleView[],
): DiscoverRoleView[] {
  const byId = new Map<string, DiscoverRoleView>([[seed.id, seed]]);
  for (const role of feed) {
    if (role.project.id === seed.project.id && !byId.has(role.id)) byId.set(role.id, role);
  }
  return [...byId.values()].sort(
    (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
  );
}

export type ProjectPay =
  | { kind: 'shared'; payStatus: string; payAmountEgp: number | null }
  | { kind: 'varies' };

/**
 * Pay belongs to a role, not a project. The header line states it only when
 * every listed role pays the same; otherwise each role row says its own.
 */
export function sharedProjectPay(roles: readonly DiscoverRoleView[]): ProjectPay {
  const first = roles[0];
  if (!first) return { kind: 'varies' };
  const same = roles.every(
    (r) => r.payStatus === first.payStatus && r.payAmountEgp === first.payAmountEgp,
  );
  return same
    ? { kind: 'shared', payStatus: first.payStatus, payAmountEgp: first.payAmountEgp }
    : { kind: 'varies' };
}

export interface ProjectRoles {
  roles: DiscoverRoleView[];
  /**
   * True when the lookup read every page that could hold this project's
   * roles. False when the title can't be searched or the page cap was hit
   * while roles were still turning up: the list may be short, so the page
   * shows no count and no project-wide pay.
   */
  exhaustive: boolean;
}

/**
 * Every open role on the seed's project. Rejects when the feed read fails;
 * the page then lists the seed alone, without a count.
 */
export async function loadProjectRoles(
  seed: DiscoverRoleView,
  fetchFeed: (query: Partial<DiscoverRolesQuery>) => Promise<DiscoverRolesResult>,
): Promise<ProjectRoles> {
  const q = projectRolesQuery(seed.project.title);
  if (!q) return { roles: [seed], exhaustive: false };
  const onProject = (role: DiscoverRoleView) => role.project.id === seed.project.id;
  let pastBlock = false;
  const read = await collectPages(
    (cursor) =>
      fetchFeed({
        q,
        projectType: seed.project.type,
        sort: 'NEWEST',
        limit: PROJECT_ROLES_FETCH_LIMIT,
        cursor,
      }),
    PROJECT_ROLES_MAX_PAGES,
    // A project's roles sit together in the newest-first feed: once they
    // have turned up and a later page has none, there are no more.
    (page, all) => {
      pastBlock = all.some(onProject) && !page.some(onProject);
      return pastBlock;
    },
  );
  return {
    roles: projectRolesOf(seed, read.items),
    exhaustive: read.complete || pastBlock,
  };
}
