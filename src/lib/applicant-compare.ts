// Type-only imports: erased at compile, so jest loads this module without
// zod, React Native or the network layer.
import type { ApplicationView } from '../shared/dto/application';
import type { RoleView } from '../shared/dto/project';
import type { TalentPublicView } from '../shared/dto/talent';
import type { TapeRequestView } from '../shared/dto/tape-request';
import type { ApplicationStatus } from '../shared/enums';

import { applicantRoleHint, type AgeFit } from './applicant-role-context';
import { rangeFit, type RangeFit } from './role-look';

// =============================================================================
// Applicant compare (ON-SET 2, R-13) — the pure half of the Compare screen.
// -----------------------------------------------------------------------------
// The producer picks 2–4 applicants of one role in the list's Select mode and
// sees them side by side against the role's brief. Everything here is data
// shaping: which ids, what each column says about each requirement, and
// which actions a column offers. The screen only renders and localises.
// =============================================================================

export const COMPARE_MIN = 2;
export const COMPARE_MAX = 4;
/** How ids travel in the route params: `?ids=a,b,c`. */
const IDS_SEPARATOR = ',';

const SHORTLISTABLE: readonly ApplicationStatus[] = ['SUBMITTED'];
/** Mirrors the backend's LEAVABLE: what a reject may still move. */
const REJECTABLE: readonly ApplicationStatus[] = ['SUBMITTED', 'SHORTLISTED'];
const TAPE_REQUESTED = 'REQUESTED';

/** Whether a selection can open Compare: 2–4 people, all for the same role. */
export function canCompare(selected: readonly Pick<ApplicationView, 'roleId'>[]): boolean {
  if (selected.length < COMPARE_MIN || selected.length > COMPARE_MAX) return false;
  return selected.every((app) => app.roleId === selected[0].roleId);
}

/** Ids for the route param. */
export function serializeCompareIds(ids: readonly string[]): string {
  return ids.join(IDS_SEPARATOR);
}

/**
 * Ids from the route param: trimmed, de-duplicated, at most COMPARE_MAX. A
 * hand-edited or stale link never makes the screen fetch twenty people.
 */
export function parseCompareIds(raw: string | readonly string[] | undefined): string[] {
  if (raw === undefined) return [];
  const parts = (typeof raw === 'string' ? [raw] : raw).flatMap((p) => p.split(IDS_SEPARATOR));
  const ids = parts.map((p) => p.trim()).filter((p) => p.length > 0);
  return [...new Set(ids)].slice(0, COMPARE_MAX);
}

/** Whether an application can still be rejected (bulk or single). */
export function isRejectable(status: ApplicationStatus): boolean {
  return REJECTABLE.includes(status);
}

export type CompareTape = 'received' | 'requested' | 'none';

/**
 * One tape state per applicant. A submitted tape wins over an open request
 * (the producer has something to watch); null requests (the call failed)
 * fall back to the denormalised flag alone.
 */
export function compareTapeState(
  hasTape: boolean,
  requests: readonly Pick<TapeRequestView, 'status'>[] | null,
): CompareTape {
  if (hasTape) return 'received';
  if (requests?.some((r) => r.status === TAPE_REQUESTED)) return 'requested';
  return 'none';
}

export interface HitCount {
  readonly hits: number;
  readonly total: number;
}

/** The role's requirement side of the table (the label column). */
export interface CompareRequirements {
  readonly ageMin: number | null;
  readonly ageMax: number | null;
  // Production round 2 (decision 14): the optional look ranges.
  readonly heightMinCm: number | null;
  readonly heightMaxCm: number | null;
  readonly weightMinKg: number | null;
  readonly weightMaxKg: number | null;
  /** The project's governorate: where the shoot is. */
  readonly governorate: string | null;
  readonly dialects: readonly string[];
  readonly requiredSkillCount: number;
}

/** The role fields the table reads its look rows from. */
type RoleLookFields = 'heightMinCm' | 'heightMaxCm' | 'weightMinKg' | 'weightMaxKg';

export function compareRequirements(
  role: Pick<RoleView, 'ageMin' | 'ageMax' | 'dialects' | 'requiredSkills' | RoleLookFields>,
  projectGovernorate: string | null,
): CompareRequirements {
  return {
    ageMin: role.ageMin,
    ageMax: role.ageMax,
    heightMinCm: role.heightMinCm,
    heightMaxCm: role.heightMaxCm,
    weightMinKg: role.weightMinKg,
    weightMaxKg: role.weightMaxKg,
    governorate: projectGovernorate || null,
    dialects: role.dialects,
    requiredSkillCount: role.requiredSkills.length,
  };
}

/** One applicant's column. */
export interface CompareColumn {
  readonly applicationId: string;
  readonly talentId: string;
  readonly name: string;
  readonly photoUrl: string | null;
  readonly verified: boolean;
  readonly status: ApplicationStatus;
  readonly age: number | null;
  readonly ageFit: AgeFit;
  readonly heightCm: number | null;
  /** Null when the role sets no height range; `missing` when none is given. */
  readonly heightFit: RangeFit | null;
  readonly weightKg: number | null;
  readonly weightFit: RangeFit | null;
  readonly governorate: string | null;
  /** Null when the role names no dialects (nothing to count against). */
  readonly dialectHits: HitCount | null;
  readonly dialects: readonly string[];
  readonly languages: readonly string[];
  /** Must-have skills, from the score the server froze at apply time. */
  readonly requiredSkills: HitCount | null;
  readonly tape: CompareTape;
  readonly canShortlist: boolean;
  readonly canReject: boolean;
}

export interface CompareSource {
  readonly app: ApplicationView;
  /** The public comp card (height, weight, dialects, languages); null if unavailable. */
  readonly profile: Pick<
    TalentPublicView,
    'heightCm' | 'weightKg' | 'dialects' | 'languages' | 'governorate'
  > | null;
  readonly tapeRequests: readonly Pick<TapeRequestView, 'status'>[] | null;
}

export function compareColumn(
  source: CompareSource,
  role: Pick<RoleView, 'title' | 'gender' | 'ageMin' | 'ageMax' | 'dialects' | RoleLookFields>,
  castingOpen: boolean,
): CompareColumn | null {
  const { app, profile, tapeRequests } = source;
  const talent = app.talent;
  if (!talent) return null;
  const heightCm = profile?.heightCm ?? null;
  const weightKg = profile?.weightKg ?? null;
  const dialects = profile?.dialects ?? [];
  const roleDialects = new Set<string>(role.dialects);
  return {
    applicationId: app.id,
    talentId: talent.id,
    name: talent.displayName,
    photoUrl: talent.primaryPhotoUrl,
    verified: talent.verifiedAt !== null,
    status: app.status,
    age: talent.ageYears,
    ageFit: applicantRoleHint(talent, role).ageFit,
    heightCm,
    heightFit: rangeFit(heightCm, role.heightMinCm, role.heightMaxCm),
    weightKg,
    weightFit: rangeFit(weightKg, role.weightMinKg, role.weightMaxKg),
    governorate: talent.governorate || profile?.governorate || null,
    dialectHits:
      roleDialects.size > 0
        ? { hits: dialects.filter((d) => roleDialects.has(d)).length, total: roleDialects.size }
        : null,
    dialects,
    languages: profile?.languages ?? [],
    requiredSkills:
      app.skillMatch && app.skillMatch.requiredTotal > 0
        ? { hits: app.skillMatch.requiredHits, total: app.skillMatch.requiredTotal }
        : null,
    tape: compareTapeState(app.hasTape, tapeRequests),
    canShortlist: castingOpen && SHORTLISTABLE.includes(app.status),
    canReject: isRejectable(app.status),
  };
}

/** Column width for `count` columns in `available` points, or the scroll minimum. */
export function compareColumnWidth(available: number, count: number, minWidth: number): number {
  if (count <= 0) return minWidth;
  const even = Math.floor(available / count);
  return even >= minWidth ? even : minWidth;
}
