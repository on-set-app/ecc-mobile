import { z } from 'zod';

import {
  DialectValues,
  GenderValues,
  PayStatusValues,
  ProjectPermissionValues,
  ProjectStatusValues,
  ProjectTypeValues,
  RoleAgeGroupValues,
  RoleGenderValues,
  RolePayStatusValues,
  ShootModeValues,
  ShootModes,
  TalentCategoryValues,
  type ShootMode,
} from '../enums';

import { TalentCategoryField } from './category';
import { WithConsentsInput, type WithConsents } from './consent';
import { AddRoleCriteriaFields, RoleCriteriaViewFields, UpdateRoleCriteriaFields } from './role-criteria';
import { MEDIA_ALLOWED_IMAGE_TYPES, MEDIA_MAX_IMAGE_BYTES } from './media';
import { EgyptGovernorates } from '../taxonomy/egypt';

// Mirrors ecc-backend/src/shared/dto/project.ts. Manual sync; only the
// surfaces the mobile actually consumes (CreateProjectInput on the wizard,
// UpdateProjectInput on edit, ListMyProjectsQuery on the dashboard,
// ProjectView / RoleView for reads). Admin-side schemas are intentionally
// omitted — admin moderation lives off the mobile client.

// Single-language fields. Whatever the producer types is what we store.
// RN's Text auto-detects writing direction from the rendered string.
const Title = z.string().trim().min(2).max(120);
const Description = z.string().trim().min(10).max(5000);
const City = z.string().trim().min(1).max(80);
// Q2.9: taxonomy key, localised client-side. A free string here let a
// legacy or hand-typed value reach the column that every filter matches on.
const Governorate = z.enum(EgyptGovernorates);

// ON-SET Phase 8 — the shoot's street address. The one project field that is
// NOT public: it is where a named person will physically be on a known date.
// Absent from every public and discovery read; revealed to a talent only
// once they hold an ACCEPTED booking (see BookingRolePreview.addressLine).
const AddressLine = z.string().trim().min(1).max(300);

// =============================================================================
// Cover image (ON-SET Phase 9). No queue of its own: `coverKey` rides
// UpdateProjectInput, which the server gates to DRAFT/REJECTED, so a cover
// can only be set on a project that has not been approved yet — the admin
// who approves it is looking at that image. A PUBLISHED project's cover is
// frozen for the same reason its roles are.
//
// The client hands back the KEY it was given, never a URL. The response
// carries no publicUrl and must never gain one.
// =============================================================================
export const CreateProjectCoverUrlInput = z.object({
  contentType: z.enum(MEDIA_ALLOWED_IMAGE_TYPES),
  sizeBytes: z.number().int().positive().max(MEDIA_MAX_IMAGE_BYTES),
});
export type CreateProjectCoverUrlInput = z.infer<typeof CreateProjectCoverUrlInput>;

export const ProjectCoverUrlView = z.object({
  key: z.string(),
  uploadUrl: z.string().url(),
  // zod v4 needs both key and value types here; the backend's v3 mirror
  // writes z.record(z.string()). Shape parity, not byte parity.
  headers: z.record(z.string(), z.string()),
  expiresAt: z.string().datetime(),
});
export type ProjectCoverUrlView = z.infer<typeof ProjectCoverUrlView>;

// =============================================================================
// Shoot dates cannot be in the past.
// -----------------------------------------------------------------------------
// One day of slack, so a date typed as local midnight in Cairo (UTC+2/+3) is
// never rejected as "yesterday" by a UTC server.
//
// `applyDeadline` is deliberately not checked here, nor against shootStart
// below (production round 4, SET1-CONTRACT §G). Its rules compare Cairo
// calendar days — not before today, not after the first shoot day — and an
// instant comparison refuses input those rules allow (a deadline on the day
// of a shoot start stored at Cairo midnight). The day rules live in
// src/lib/apply-deadline.ts, which the Dates step and the review screen run
// before anything is sent; the server answers with PROJECT_APPLY_DEADLINE_*.
// =============================================================================
export const SCHEDULE_PAST_GRACE_MS = 24 * 60 * 60 * 1000;

export function isNotInThePast(iso: string, now: number = Date.now()): boolean {
  return new Date(iso).getTime() >= now - SCHEDULE_PAST_GRACE_MS;
}

const SCHEDULE_FIELDS = ['shootStart', 'shootEnd'] as const;

function refineScheduleNotPast(
  d: {
    shootStart?: string | null;
    shootEnd?: string | null;
  },
  ctx: z.RefinementCtx,
): void {
  for (const field of SCHEDULE_FIELDS) {
    const value = d[field];
    if (typeof value === 'string' && !isNotInThePast(value)) {
      ctx.addIssue({
        code: 'custom',
        path: [field],
        message: `${field} cannot be in the past`,
      });
    }
  }
}

// =============================================================================
// Shoot days + map pin (production round 1, decisions 2 and 3). Mirrors the
// backend. RANGE: every day shootStart..shootEnd, shootDays empty. DAYS: the
// shoot is exactly `shootDays` (YYYY-MM-DD) and shootStart/shootEnd are
// DERIVED = first/last day at T00:00:00.000Z (the DateField encoding) — the
// client may omit them, and parsing fills them in. lat/lng are the map pin,
// private exactly like addressLine.
// =============================================================================
export const SHOOT_DAYS_MAX = 60;
const SHOOT_DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar day in `YYYY-MM-DD` form (rejects 2026-02-30). */
export function isShootDay(value: string): boolean {
  if (!SHOOT_DAY_PATTERN.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** The instant a derived shootStart/shootEnd is stored at for `day`. */
export function shootDayToIso(day: string): string {
  return `${day}T00:00:00.000Z`;
}

/** Sorted, de-duplicated copy — the canonical stored form. */
export function normalizeShootDays(days: readonly string[]): string[] {
  return [...new Set(days)].sort();
}

const ShootDay = z
  .string()
  .refine(isShootDay, { message: 'shootDays entries must be YYYY-MM-DD dates' });
const ShootDays = z
  .array(ShootDay)
  .max(SHOOT_DAYS_MAX)
  .refine((days) => new Set(days).size === days.length, {
    message: 'shootDays must not repeat a day',
  });
const Latitude = z.number().min(-90).max(90);
const Longitude = z.number().min(-180).max(180);

interface ShootScheduleFields {
  shootMode?: ShootMode;
  shootDays?: string[];
  shootStart?: string | null;
  shootEnd?: string | null;
}

/** DAYS: sort the days and derive shootStart/shootEnd. Pure, idempotent. */
export function deriveShootWindow<T extends ShootScheduleFields>(input: T): T {
  if (input.shootMode !== ShootModes.Days || !input.shootDays?.length) return input;
  const days = normalizeShootDays(input.shootDays);
  return {
    ...input,
    shootDays: days,
    shootStart: shootDayToIso(days[0]),
    shootEnd: shootDayToIso(days[days.length - 1]),
  };
}

function refineShootMode(d: ShootScheduleFields, ctx: z.RefinementCtx): void {
  if (d.shootDays !== undefined && d.shootMode === undefined) {
    ctx.addIssue({
      code: 'custom',
      path: ['shootMode'],
      message: 'shootMode is required when shootDays is sent',
    });
  }
  if (d.shootMode === ShootModes.Days && !d.shootDays?.length) {
    ctx.addIssue({
      code: 'custom',
      path: ['shootDays'],
      message: 'shootDays is required when shootMode is DAYS',
    });
  }
  if (d.shootMode === ShootModes.Range && (d.shootDays?.length ?? 0) > 0) {
    ctx.addIssue({
      code: 'custom',
      path: ['shootDays'],
      message: 'shootDays must be empty when shootMode is RANGE',
    });
  }
}

/** lat and lng travel together: both set, both null, or both omitted. */
function refineLatLngPair(
  d: { lat?: number | null; lng?: number | null },
  ctx: z.RefinementCtx,
): void {
  const state = (v: number | null | undefined) =>
    v === undefined ? 'absent' : v === null ? 'null' : 'set';
  const latState = state(d.lat);
  if (latState !== state(d.lng)) {
    ctx.addIssue({
      code: 'custom',
      path: [latState === 'absent' ? 'lat' : 'lng'],
      message: 'lat and lng must be sent together',
    });
  }
}

/**
 * Round 4 set 3 (contract §3.3): a project's type is a key from the
 * admin-managed list (GET /v1/taxonomy/project-types). The old enum stays
 * for set-2 builds and old servers.
 */
const ProjectTypeKey = z.string().trim().min(1);

/**
 * §3.3: a create needs `typeKey` or the old `type`. The backend's #22 report:
 * `typeKey` wins when both are sent; this build never sends both
 * (src/lib/project-types.ts, projectTypeFields).
 */
function refineProjectTypeGiven(
  d: { typeKey?: string; type?: string },
  ctx: z.RefinementCtx,
): void {
  if (d.typeKey === undefined && d.type === undefined) {
    ctx.addIssue({ code: 'custom', path: ['type'], message: 'typeKey or type is required' });
  }
}

export const CreateProjectInput = z
  .object({
    title: Title,
    /** Preferred (§3.3). Must exist and not be archived, else 400 PROJECT_TYPE_INVALID. */
    typeKey: ProjectTypeKey.optional(),
    /** Kept for set-2 builds and old servers; maps to LEGACY_PROJECT_TYPE_MAP[type]. */
    type: z.enum(ProjectTypeValues).optional(),
    description: Description,
    // Production round 2 (decision 6): optional until submit — the wizard
    // asks for the location on its second step. Submit refuses a project
    // missing either (PROJECT_LOCATION_REQUIRED).
    city: City.optional(),
    governorate: Governorate.optional(),
    addressLine: AddressLine.optional(),
    // Omitted = RANGE. Plain optionals — no .default() (zod v4 keeps defaults
    // through .partial()).
    shootMode: z.enum(ShootModeValues).optional(),
    shootDays: ShootDays.optional(),
    shootStart: z.string().datetime().optional(),
    shootEnd: z.string().datetime().optional(),
    // ON-SET Phase 7 — applications close at the end of this Cairo day.
    // Optional on the draft; submit requires it (round 4, G).
    applyDeadline: z.string().datetime().optional(),
    lat: Latitude.optional(),
    lng: Longitude.optional(),
  })
  .superRefine(refineProjectTypeGiven)
  .superRefine(refineShootMode)
  .superRefine(refineLatLngPair)
  .transform((d) => deriveShootWindow(d))
  .refine(
    (d) =>
      d.shootStart === undefined ||
      d.shootEnd === undefined ||
      new Date(d.shootEnd).getTime() >= new Date(d.shootStart).getTime(),
    { path: ['shootEnd'], message: 'shootEnd must be on or after shootStart' },
  )
  .superRefine(refineScheduleNotPast);
export type CreateProjectInput = z.infer<typeof CreateProjectInput>;

export const UpdateProjectInput = z
  .object({
    title: Title.optional(),
    /**
     * §3.3: sent only when the type changes. An unchanged project whose type
     * was archived later stays editable because this is left out.
     */
    typeKey: ProjectTypeKey.optional(),
    type: z.enum(ProjectTypeValues).optional(),
    description: Description.optional(),
    city: City.optional(),
    governorate: Governorate.optional(),
    addressLine: AddressLine.nullable().optional(),
    // The key from POST /projects/:id/cover-url. Null clears the cover.
    coverKey: z.string().trim().min(1).max(300).nullable().optional(),
    // shootMode and shootDays travel together; RANGE clears the stored days.
    shootMode: z.enum(ShootModeValues).optional(),
    shootDays: ShootDays.optional(),
    shootStart: z.string().datetime().nullable().optional(),
    shootEnd: z.string().datetime().nullable().optional(),
    applyDeadline: z.string().datetime().nullable().optional(),
    // Null clears the pin; lat and lng move together.
    lat: Latitude.nullable().optional(),
    lng: Longitude.nullable().optional(),
  })
  .superRefine(refineShootMode)
  .superRefine(refineLatLngPair)
  .transform((d) => deriveShootWindow(d))
  .refine(
    (d) => {
      const hasStart = d.shootStart !== undefined && d.shootStart !== null;
      const hasEnd = d.shootEnd !== undefined && d.shootEnd !== null;
      if (!hasStart || !hasEnd) return true;
      return new Date(d.shootEnd as string).getTime() >= new Date(d.shootStart as string).getTime();
    },
    { path: ['shootEnd'], message: 'shootEnd must be on or after shootStart' },
  )
  .superRefine(refineScheduleNotPast);
export type UpdateProjectInput = z.infer<typeof UpdateProjectInput>;

/**
 * ON-SET Phase 7 — bring back roles the deadline cron auto-closed. A new
 * deadline is required, not optional: reopening without moving the date
 * forward hands the roles straight back to the cron.
 */
export const ReopenApplicationsInput = z.object({
  applyDeadline: z.string().datetime(),
});
export type ReopenApplicationsInput = z.infer<typeof ReopenApplicationsInput>;

export const ListMyProjectsQuery = z.object({
  status: z.enum(ProjectStatusValues).optional(),
});
export type ListMyProjectsQuery = z.infer<typeof ListMyProjectsQuery>;

// Production round 2 (decision 14): a role may ask for a height and/or weight
// range. The bounds are the talent's own (CreateTalentProfileInput heightCm /
// weightKg), so any talent value can be compared with any role range. Each
// side is optional; min <= max only when both are set.
export const ROLE_HEIGHT_CM_MIN = 100;
export const ROLE_HEIGHT_CM_MAX = 230;
export const ROLE_WEIGHT_KG_MIN = 30;
export const ROLE_WEIGHT_KG_MAX = 200;

const RoleHeightCm = z.number().int().min(ROLE_HEIGHT_CM_MIN).max(ROLE_HEIGHT_CM_MAX);
const RoleWeightKg = z.number().int().min(ROLE_WEIGHT_KG_MIN).max(ROLE_WEIGHT_KG_MAX);

/** The range pairs a role carries, and the field an inverted pair is reported on. */
const ROLE_RANGE_PAIRS = [
  ['ageMin', 'ageMax'],
  ['heightMinCm', 'heightMaxCm'],
  ['weightMinKg', 'weightMaxKg'],
] as const;

type RoleRangeFields = Partial<Record<(typeof ROLE_RANGE_PAIRS)[number][number], number | null>>;

/** min <= max for every pair whose two sides are both set in this body. */
function refineRoleRanges(d: RoleRangeFields, ctx: z.RefinementCtx): void {
  for (const [minKey, maxKey] of ROLE_RANGE_PAIRS) {
    const min = d[minKey];
    const max = d[maxKey];
    if (min === undefined || min === null) continue;
    if (max === undefined || max === null) continue;
    if (min > max) {
      ctx.addIssue({
        code: 'custom',
        path: [maxKey],
        message: `${maxKey} must be on or after ${minKey}`,
      });
    }
  }
}

// =============================================================================
// AddRoleInput — full role body. Used at POST /projects/:id/roles.
// =============================================================================
export const AddRoleInput = z
  .object({
    title: Title,
    headcount: z.number().int().positive().max(99).default(1),
    // Production round 1 (decision 4): required, men or women only.
    gender: z.enum(RoleGenderValues),
    // UX phase B3a: the look and level criteria, absent = any.
    ...AddRoleCriteriaFields,
    ageMin: z.number().int().min(0).max(120).optional(),
    ageMax: z.number().int().min(0).max(120).optional(),
    // Decision 14 — optional look ranges, each side open.
    heightMinCm: RoleHeightCm.optional(),
    heightMaxCm: RoleHeightCm.optional(),
    weightMinKg: RoleWeightKg.optional(),
    weightMaxKg: RoleWeightKg.optional(),
    // Accepts legacy values; stored canonical.
    category: TalentCategoryField,
    requiredSkills: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
    // ON-SET Phase 9 — the softer half of the ask. Neither list blocks an
    // application; both rank. See backend shared/matching/skill-hits.ts.
    preferredSkills: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
    // B7: KID ("guardian-managed minors only") is accepted only while the
    // server's guardian switch is on (off: 400 VALIDATION_FAILED, as
    // before). A KID role needs an ageMax and both bounds at most 17 (400
    // ROLE_KID_AGE_RANGE `params.field`), and a verified project owner (403
    // PRODUCER_NOT_VERIFIED). The app sends KID only with the switch on.
    ageGroup: z.enum(RoleAgeGroupValues).optional(),
    dialects: z.array(z.enum(DialectValues)).max(5).default([]),
    // Production round 1 (decision 6): PAID or UNPAID only on write. The
    // amount stays optional even when PAID.
    payStatus: z.enum(RolePayStatusValues),
    payAmountEgp: z.number().int().nonnegative().max(10_000_000).optional(),
    description: Description,
  })
  // ageMin/ageMax, heightMinCm/heightMaxCm, weightMinKg/weightMaxKg.
  .superRefine(refineRoleRanges)
  .refine((d) => !d.requiredSkills.some((skill) => d.preferredSkills.includes(skill)), {
    path: ['preferredSkills'],
    // A skill in both lists is a producer contradicting themselves, and it
    // would double-count in the ranking.
    message: 'A skill cannot be both required and preferred',
  })
  .refine(
    (d) => d.payStatus === 'PAID' || d.payAmountEgp === undefined,
    { path: ['payAmountEgp'], message: 'payAmountEgp only applies when payStatus is PAID' },
  );
export type AddRoleInput = z.infer<typeof AddRoleInput>;

// UpdateRoleInput — partial body for PATCH /roles/:id. Re-states the
// cross-field refines since Zod can't apply them to a .partial() schema.
// Cross-state checks (patch ⊕ DB) live in backend ProjectService.
export const UpdateRoleInput = z
  .object({
    title: Title.optional(),
    headcount: z.number().int().positive().max(99).optional(),
    // Production round 1: a role always has a gender — no null.
    gender: z.enum(RoleGenderValues).optional(),
    // UX phase B3a: absent leaves a criterion, null means any.
    ...UpdateRoleCriteriaFields,
    ageMin: z.number().int().min(0).max(120).nullable().optional(),
    ageMax: z.number().int().min(0).max(120).nullable().optional(),
    // Decision 14 — null clears a side.
    heightMinCm: RoleHeightCm.nullable().optional(),
    heightMaxCm: RoleHeightCm.nullable().optional(),
    weightMinKg: RoleWeightKg.nullable().optional(),
    weightMaxKg: RoleWeightKg.nullable().optional(),
    category: TalentCategoryField.optional(),
    requiredSkills: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
    preferredSkills: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
    ageGroup: z.enum(RoleAgeGroupValues).nullable().optional(),
    dialects: z.array(z.enum(DialectValues)).max(5).optional(),
    payStatus: z.enum(RolePayStatusValues).optional(),
    payAmountEgp: z.number().int().nonnegative().max(10_000_000).nullable().optional(),
    description: Description.optional(),
  })
  // Within-patch range consistency (age, height, weight). A patch carrying
  // one side is checked against the stored row by the backend.
  .superRefine(refineRoleRanges)
  // A patch carrying only one of the two lists is checked against the stored
  // row by the backend — the same split the pay fields use.
  .refine(
    (d) => {
      if (d.requiredSkills === undefined || d.preferredSkills === undefined) return true;
      const preferred = d.preferredSkills;
      return !d.requiredSkills.some((skill) => preferred.includes(skill));
    },
    {
      path: ['preferredSkills'],
      message: 'A skill cannot be both required and preferred',
    },
  )
  .refine(
    (d) => {
      if (d.payStatus !== undefined && d.payStatus !== 'PAID') {
        return d.payAmountEgp === undefined || d.payAmountEgp === null;
      }
      return true;
    },
    {
      path: ['payAmountEgp'],
      message: 'payAmountEgp must be cleared when payStatus is not PAID',
    },
  );
export type UpdateRoleInput = z.infer<typeof UpdateRoleInput>;

export const RoleView = z.object({
  id: z.string(),
  projectId: z.string(),
  title: z.string(),
  headcount: z.number().int(),
  gender: z.enum(GenderValues).nullable(),
  ageMin: z.number().int().nullable(),
  ageMax: z.number().int().nullable(),
  // Production round 2 (decision 14) — null = that side is open.
  heightMinCm: z.number().int().nullable(),
  heightMaxCm: z.number().int().nullable(),
  weightMinKg: z.number().int().nullable(),
  weightMaxKg: z.number().int().nullable(),
  // Deprecated scalar (= categories[0]) kept for shipped clients.
  category: z.enum(TalentCategoryValues),
  // ON-SET Phase 2: multi-category targeting — always canonical.
  categories: z.array(z.enum(TalentCategoryValues)),
  requiredSkills: z.array(z.string()),
  // ON-SET Phase 9 — ranks below requiredSkills. Neither blocks an apply.
  preferredSkills: z.array(z.string()),
  // ON-SET Phase 9 — null on every role written before the composer, and on
  // any role whose producer did not say. KID is writable only behind the
  // guardian switch (B7); with it off a KID role is a legacy minor role.
  ageGroup: z.enum(RoleAgeGroupValues).nullable(),
  dialects: z.array(z.enum(DialectValues)),
  payStatus: z.enum(PayStatusValues),
  payAmountEgp: z.number().int().nullable(),
  description: z.string(),
  closedAt: z.string().datetime().nullable(),
  // ON-SET Phase 7 — set by the deadline cron alongside closedAt, and by
  // nothing else. Marks the rows reopen is allowed to touch.
  autoClosedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  // UX phase B3a: the ten criteria (a server before B3a sends none), null = any.
  ...RoleCriteriaViewFields,
});
export type RoleView = z.infer<typeof RoleView>;

export const ProjectView = z.object({
  id: z.string(),
  producerId: z.string(),
  title: z.string(),
  /** Kept for set-2 builds: the type key's legacyType (§3.3). */
  type: z.enum(ProjectTypeValues),
  /** Round 4 set 3 (§3.3): the type's key. Absent on an older server. */
  typeKey: z.string().optional(),
  description: z.string(),
  // Production round 2 (decision 6): null on a draft that has not picked its
  // location yet. Talent-facing project reads stay non-null (only projects
  // past submit reach them).
  city: z.string().nullable(),
  governorate: z.string().nullable(),
  // ON-SET Phase 8. ProjectView is producer-owned and admin-visible only —
  // both already know where their own shoot is — so it is unconditional here.
  addressLine: z.string().nullable(),
  // ON-SET Phase 9 — public once the project is. Null on everything that
  // never got one.
  coverUrl: z.string().url().nullable(),
  shootStart: z.string().datetime().nullable(),
  shootEnd: z.string().datetime().nullable(),
  // Production round 1. DAYS: the shoot is exactly shootDays and
  // shootStart/shootEnd are its first/last day. RANGE: shootDays is [].
  shootMode: z.enum(ShootModeValues),
  shootDays: z.array(z.string()),
  // ON-SET Phase 7 — null means applications never close on a timer.
  applyDeadline: z.string().datetime().nullable(),
  // Production round 1 — the map pin; owner/admin view, like addressLine.
  lat: z.number().nullable(),
  lng: z.number().nullable(),
  status: z.enum(ProjectStatusValues),
  rolesFrozen: z.boolean(),
  // Round 4 (role deadline, ecc-backend #35): the server's own answer to
  // "can a role be added now?" — true only for PUBLISHED, or DRAFT with
  // rolesFrozen false, before the deadline's Cairo day has passed. Optional:
  // older servers and cached responses lack it, and the app then decides
  // (src/lib/role-add-window.ts).
  canAddRoles: z.boolean().optional(),
  moderatedAt: z.string().datetime().nullable(),
  moderatedBy: z.string().nullable(),
  // ON-SET Phase 9 — when the producer wrapped this. Null on every status
  // except CLOSED, and null on CLOSED rows that predate the column.
  closedAt: z.string().datetime().nullable(),
  // UX B3b: when the project was first published (null if never). Optional:
  // older servers lack it, and the app then reads "never" (role-removal.ts).
  firstPublishedAt: z.string().datetime().nullable().optional(),
  // UX B3b: set only on a DRAFT the producer archived from live; every move
  // out of DRAFT clears it. Optional: older servers lack it (not archived).
  archivedAt: z.string().datetime().nullable().optional(),
  rejectionReason: z.string().nullable(),
  roles: z.array(RoleView),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  // UX phase B6 (project team): the caller's permission on the project and
  // the project's company name, on GET /projects/me, GET /projects/:id and an
  // accepted invite. Absent on writes and on an older server (no teams: the
  // caller is the owner).
  myPermission: z.enum(ProjectPermissionValues).optional(),
  ownerName: z.string().optional(),
});
export type ProjectView = z.infer<typeof ProjectView>;

// =============================================================================
// ProjectStats (ON-SET Phase 9) — the producer dashboard's numbers.
// -----------------------------------------------------------------------------
// One shape serving two surfaces: the counts on the project cards in the
// projects tab, and the tiles + per-role rows on a project's dashboard. They
// are the same numbers from the same aggregate — a card that says "12
// applied" opening onto a dashboard that says 11 is the failure this
// consolidation exists to prevent.
// =============================================================================

/**
 * The applicant funnel, partitioned. Every application sits in exactly one of
 * these, so they sum to the total ever received and can be added across roles
 * without double-counting. The four map one-to-one onto the producer's
 * applicant folders: to_review / shortlist / booked / no.
 */
export const FunnelCounts = z.object({
  submitted: z.number().int(),
  shortlisted: z.number().int(),
  booked: z.number().int(),
  /** The "No" folder — producer-rejected plus talent-withdrawn. */
  rejected: z.number().int(),
});
export type FunnelCounts = z.infer<typeof FunnelCounts>;

export const RoleStats = FunnelCounts.extend({
  roleId: z.string(),
  title: z.string(),
  /**
   * Live applications the producer has never acknowledged. Counts unseen,
   * not "arrived recently". Cleared by markApplicationsSeen, never by a GET.
   */
  newCount: z.number().int(),
});
export type RoleStats = z.infer<typeof RoleStats>;

export const ProjectStats = FunnelCounts.extend({
  projectId: z.string(),
  /** Sum of every role's newCount — what the project card badges. */
  newCount: z.number().int(),
  // Roles with no applications are still listed, with zeroes. An absent row
  // would read on the dashboard as a role that does not exist.
  roles: z.array(RoleStats),
});
export type ProjectStats = z.infer<typeof ProjectStats>;

export const MarkApplicationsSeenInput = z.object({
  // Scope to one role, or omit for every role on the project.
  roleId: z.string().trim().min(1).optional(),
});
export type MarkApplicationsSeenInput = z.infer<typeof MarkApplicationsSeenInput>;

export const MarkApplicationsSeenResult = z.object({
  /** Rows this call stamped. Zero on a repeat — it is idempotent. */
  marked: z.number().int(),
});
export type MarkApplicationsSeenResult = z.infer<typeof MarkApplicationsSeenResult>;

// POST /v1/projects/:id/submit (DRAFT → review). It took no body before;
// contract B5 adds an optional JSON body with the PROJECT_LEGITIMATE_CASTING
// tick. No body, or `{}`, is still accepted.
export const SubmitProjectInput = WithConsentsInput;
export type SubmitProjectBody = WithConsents;
