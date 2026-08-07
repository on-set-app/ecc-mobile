import type { ProjectStats, RoleStats } from '../shared/dto/project';

// =============================================================================
// Project stats — turning the aggregate into things a screen can render.
// -----------------------------------------------------------------------------
// The server omits projects that have no roles: there is nothing to count,
// so there is no row. Every consumer therefore has to answer "what does a
// missing project mean", and the answer must be the same everywhere —
// all-zeroes, never a spinner that never resolves and never a dash that
// reads as "unknown".
// =============================================================================

/** All-zeroes. What a project with no roles, or no stats yet, shows. */
export function emptyStats(projectId: string): ProjectStats {
  return { projectId, applied: 0, shortlisted: 0, booked: 0, newCount: 0, roles: [] };
}

export type StatsIndex = Map<string, ProjectStats>;

export function indexStats(rows: readonly ProjectStats[]): StatsIndex {
  return new Map(rows.map((row) => [row.projectId, row]));
}

/**
 * Stats for one project, or zeroes.
 *
 * Takes the index as `null` while the request is still in flight, which is
 * a different thing from "the project has none" — callers that want to hide
 * the counters until they are real check the index for null themselves.
 */
export function statsByProjectId(
  index: StatsIndex | null,
  projectId: string,
): ProjectStats {
  return index?.get(projectId) ?? emptyStats(projectId);
}

/**
 * The one-line summary under a project card: "12 applied · 3 shortlisted".
 *
 * Returns the parts rather than a joined string so the copy layer owns the
 * separator and the pluralisation — i18next needs `count` by that exact
 * name, and a helper that pre-formats numbers into a sentence takes that
 * away from it.
 */
export interface CardCounters {
  applied: number;
  shortlisted: number;
  booked: number;
  /** Unseen live applications. Rendered as a badge, not a counter. */
  newCount: number;
}

export function toCardCounters(stats: ProjectStats): CardCounters {
  return {
    applied: stats.applied,
    shortlisted: stats.shortlisted,
    booked: stats.booked,
    newCount: stats.newCount,
  };
}

/** Whether a card has anything worth printing. A row of zeroes is noise. */
export function hasAnyCount(counters: CardCounters): boolean {
  return (
    counters.applied > 0 ||
    counters.shortlisted > 0 ||
    counters.booked > 0 ||
    counters.newCount > 0
  );
}

/**
 * Roles worth surfacing first on the dashboard: the ones with unseen
 * applicants, most-unseen first, then the rest in the server's order
 * (creation order — how the producer built the project).
 *
 * Stable within each group: two roles with the same newCount keep their
 * relative order, so the list does not reshuffle between refreshes.
 */
export function orderRolesByAttention(roles: readonly RoleStats[]): RoleStats[] {
  const withNew: RoleStats[] = [];
  const rest: RoleStats[] = [];
  for (const role of roles) {
    (role.newCount > 0 ? withNew : rest).push(role);
  }
  withNew.sort((a, b) => b.newCount - a.newCount);
  return [...withNew, ...rest];
}
