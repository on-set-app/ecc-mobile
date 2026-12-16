import {
  DISCOVER_QUERY_MAX_LENGTH,
  DISCOVER_QUERY_MIN_LENGTH,
} from '../shared/constants/discovery';
import type { DiscoverRoleView } from '../shared/dto/discovery';

// =============================================================================
// Talent project page, round 4 (design canvas "Project page B, picked").
// -----------------------------------------------------------------------------
// There is no talent-side "project with its roles" endpoint. The page opens
// from a role (`GET /discover/roles/:id` carries the project), and finds the
// project's other open roles through the existing feed: a free-text search on
// the project's title (the feed's `q` covers project titles), narrowed to the
// project's type, then kept only where `project.id` matches. That is a
// best-effort read of one feed page, not a guarantee that every role shows; a
// project with more matching roles than one page holds can miss some. The
// role the talent came from is always listed.
// =============================================================================

/**
 * Role page param `intent`: open with the apply step started (the fit check,
 * then the note sheet), as the project page's Apply buttons do.
 */
export const ROLE_INTENT_APPLY = 'apply';

/** Largest feed page the API serves. */
export const PROJECT_ROLES_FETCH_LIMIT = 50;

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
