import type { TFunction } from 'i18next';

// =============================================================================
// One sentence for an applicant funnel, used by every producer surface that
// counts applicants (Projects tab card, project screen, per-role rows).
// -----------------------------------------------------------------------------
// The server's FunnelCounts PARTITION applications into folders: an
// application is in exactly one of to_review (`submitted`), shortlist or
// booked. So the project's numbers are the sum of its roles' numbers, and a
// sentence built from the same three fields agrees everywhere. (The old
// screen printed the project's `submitted` as "6 applied" next to role rows
// that counted submitted + shortlisted as "applicants" — 5 + 2 ≠ 6.)
// Zero parts are left out; nothing at all reads "No applicants".
// =============================================================================

export interface FunnelLike {
  submitted: number;
  shortlisted: number;
  booked: number;
}

export function funnelSentence(t: TFunction, c: FunnelLike): string {
  const parts = [
    c.submitted > 0 ? t('projects.counts.toReview', { count: c.submitted }) : null,
    c.shortlisted > 0 ? t('projects.counts.shortlisted', { count: c.shortlisted }) : null,
    c.booked > 0 ? t('projects.counts.booked', { count: c.booked }) : null,
  ].filter(Boolean);
  return parts.length > 0
    ? parts.join(' · ')
    : t('projects.dashboard.roleApplied', { count: 0 });
}
