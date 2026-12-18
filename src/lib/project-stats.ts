import type { ApplicationFolder } from '../shared/enums';
import type { FunnelCounts, ProjectStats, RoleStats } from '../shared/dto/project';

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
  return {
    projectId,
    submitted: 0,
    shortlisted: 0,
    booked: 0,
    rejected: 0,
    newCount: 0,
    roles: [],
  };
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
 * The footer of a project card: "24 applied · 5 shortlisted · 2 booked".
 *
 * Returns the parts rather than a joined string so the copy layer owns the
 * separator and the pluralisation — i18next needs `count` by that exact
 * name, and a helper that pre-formats numbers into a sentence takes that
 * away from it.
 */
export interface CardCounters {
  /**
   * Everyone who ever applied: the four folders added up (the funnel is a
   * partition, so nobody is counted twice). The two numbers after it are
   * how far they got.
   */
  applied: number;
  shortlisted: number;
  booked: number;
  /** Unseen live applications. Rendered as a badge, not a counter. */
  newCount: number;
}

export function toCardCounters(stats: ProjectStats): CardCounters {
  return {
    applied: stats.submitted + stats.shortlisted + stats.booked + stats.rejected,
    shortlisted: stats.shortlisted,
    booked: stats.booked,
    newCount: stats.newCount,
  };
}

/**
 * Live applications on a role — the ones still waiting on someone.
 *
 * Derived rather than sent, because the wire shape is the partitioned funnel
 * and "live" is a view of it. Sending both would let them disagree.
 */
export function liveOnRole(role: RoleStats): number {
  return role.submitted + role.shortlisted;
}

/**
 * Q2.8 (P-06) — what one dashboard role row says about itself.
 *
 * The row used to fall back to `liveOnRole`, which counts SUBMITTED +
 * SHORTLISTED only. A role whose applicants have all been booked has zero
 * live ones, so it printed "No applicants" directly under a CASTING card
 * reading "Booked 2" — two numbers about the same role contradicting each
 * other on one screen. Booked is the fallback's fallback: the row says
 * "No applicants" only when there genuinely have never been any.
 *
 * Returns parts rather than a string so the copy layer keeps the separator
 * and i18next keeps `count` under that exact name.
 */
export type RoleAttentionPart =
  | { kind: 'new'; count: number }
  | { kind: 'applied'; count: number }
  | { kind: 'booked'; count: number };

export function roleAttentionParts(role: RoleStats): RoleAttentionPart[] {
  const parts: RoleAttentionPart[] = [];
  // Dropped when zero rather than printed as "0 new", which reads as a
  // problem instead of as nothing to do.
  if (role.newCount > 0) parts.push({ kind: 'new', count: role.newCount });
  if (parts.length > 0) return parts;

  const live = liveOnRole(role);
  if (live > 0) return [{ kind: 'applied', count: live }];
  if (role.booked > 0) return [{ kind: 'booked', count: role.booked }];
  return [{ kind: 'applied', count: 0 }];
}

/**
 * Counts for the applicant folder segments, from the same aggregate the
 * dashboard uses.
 *
 * Takes either a project row or one role's row — the applicant list is
 * scoped to a role when it was opened from a dashboard row, and a segment
 * labelled "Shortlist 12" above a list of 3 is worse than no number at all.
 */
export function folderCounts(counts: FunnelCounts): Record<ApplicationFolder, number> {
  return {
    to_review: counts.submitted,
    shortlist: counts.shortlisted,
    booked: counts.booked,
    no: counts.rejected,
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
