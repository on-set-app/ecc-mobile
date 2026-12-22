import { z } from 'zod';
import { SKILL_GROUPS, SKILL_LEVELS, type SkillLevelScale } from './skills';

// =============================================================================
// Admin-managed skills taxonomy (production round 3, decision 4).
// -----------------------------------------------------------------------------
// Hand-ported from the backend's src/shared/taxonomy/skill-taxonomy.ts — keep
// the behavior identical.
//
// The live taxonomy is database data: SkillGroup → SkillSection → Skill, edited
// from the admin back-office and read by every client from
// GET /v1/taxonomy/skills. This file is the wire contract for that read and
// for the admin CRUD under /v1/admin/skill-taxonomy/**, plus pure helpers that
// turn a taxonomy into lookups.
//
// Storage rule (unchanged since Phase 2): talent and role rows store a skill's
// `value`. `value` is permanent — admins edit `label`, never `value`. Skills
// that existed before round 3 keep their Arabic value; a skill created from
// the admin gets its normalized Arabic label as value at creation time.
//
// Archived groups and skills stay in the public read, flagged, so a stored
// pick still renders its label; pickers hide them (`pickableGroups`).
//
// `SKILL_TAXONOMY_SEED` is the frozen first version (from the static
// SKILL_GROUPS) — the seed migration inserted exactly this, and the app
// bundles it as its first-launch/offline fallback. Never edit it to change
// the live taxonomy; use the admin.
// =============================================================================

// Round 4 set 3 (B2, SET3-CONTRACT §2.2): BACKGROUND and LICENCE added.
// UX phase B3a: STUNT and ACCENT.
export const SkillLevelScaleValues = [
  'LANG',
  'PRO',
  'BACKGROUND',
  'LICENCE',
  'STUNT',
  'ACCENT',
] as const satisfies readonly SkillLevelScale[];

/**
 * Who sees a group in the pickers.
 *   ALL    — everyone
 *   ADULTS — hidden for kid-talent accounts (was `kidHide` on a group)
 *   KIDS   — shown only for kid-talent accounts (was `kidOnly`)
 */
export const SkillGroupAudienceValues = ['ALL', 'ADULTS', 'KIDS'] as const;
export type SkillGroupAudience = (typeof SkillGroupAudienceValues)[number];

/**
 * Group icons are SF Symbol names from this allow-list (DESIGN.md bans emoji
 * as icons). The app maps each to an SF Symbol on iOS and a Material icon on
 * Android; the admin shows the English label. Adding an option means adding
 * its Android mapping in the app first.
 */
export const SKILL_GROUP_ICON_OPTIONS = [
  { value: 'theatermasks', label: 'Theatre masks' },
  { value: 'mic', label: 'Microphone' },
  { value: 'figure.dance', label: 'Dancer' },
  { value: 'soccerball', label: 'Football' },
  { value: 'music.note', label: 'Music note' },
  { value: 'car', label: 'Car' },
  { value: 'wrench.and.screwdriver', label: 'Tools' },
  { value: 'backpack', label: 'School bag' },
  { value: 'globe', label: 'Globe' },
  { value: 'figure.run', label: 'Runner' },
  { value: 'dumbbell', label: 'Dumbbell' },
  { value: 'figure.martial.arts', label: 'Martial arts' },
  { value: 'figure.pool.swim', label: 'Swimmer' },
  { value: 'guitars', label: 'Guitars' },
  { value: 'paintbrush', label: 'Paintbrush' },
  { value: 'paintpalette', label: 'Palette' },
  { value: 'camera', label: 'Camera' },
  { value: 'fork.knife', label: 'Fork and knife' },
  { value: 'scissors', label: 'Scissors' },
  { value: 'pawprint', label: 'Paw print' },
  { value: 'airplane', label: 'Airplane' },
  { value: 'bicycle', label: 'Bicycle' },
  { value: 'sailboat', label: 'Sailboat' },
  { value: 'gamecontroller', label: 'Game controller' },
  { value: 'book', label: 'Book' },
  { value: 'star', label: 'Star' },
  { value: 'sparkles', label: 'Sparkles' },
  { value: 'heart', label: 'Heart' },
  { value: 'person.2', label: 'People' },
] as const;

export type SkillGroupIcon = (typeof SKILL_GROUP_ICON_OPTIONS)[number]['value'];

export const SkillGroupIconValues = SKILL_GROUP_ICON_OPTIONS.map(
  (option) => option.value,
) as unknown as readonly [SkillGroupIcon, ...SkillGroupIcon[]];

export function isSkillGroupIcon(value: unknown): value is SkillGroupIcon {
  return typeof value === 'string' && (SkillGroupIconValues as readonly string[]).includes(value);
}

export const SKILL_TAXONOMY_LABEL_MAX_LENGTH = 60;
/** Upper bound for any reorder list (largest sibling set). */
export const SKILL_TAXONOMY_REORDER_MAX = 500;
const ID_MAX_LENGTH = 64;

// -----------------------------------------------------------------------------
// Public read — GET /v1/taxonomy/skills
// Response header ETag: "skills-r<revision>"; send If-None-Match to get 304.
// -----------------------------------------------------------------------------

export const LocalizedLabelView = z.object({ ar: z.string(), en: z.string() });
export type LocalizedLabelView = z.infer<typeof LocalizedLabelView>;

export const SkillItemView = z.object({
  id: z.string(),
  /** Permanent stored value (what talent/role rows hold). */
  value: z.string(),
  label: LocalizedLabelView,
  /** Safety-sensitive: the UI shows a warning tooltip. */
  warn: z.boolean(),
  hideForKids: z.boolean(),
  archived: z.boolean(),
});
export type SkillItemView = z.infer<typeof SkillItemView>;

export const SkillSectionView = z.object({
  id: z.string(),
  /** Null = untitled section (the group's only/first list). */
  title: LocalizedLabelView.nullable(),
  /** When set, a pick in this section may carry a level from this scale. */
  levels: z.enum(SkillLevelScaleValues).nullable(),
  skills: z.array(SkillItemView),
});
export type SkillSectionView = z.infer<typeof SkillSectionView>;

export const SkillGroupView = z.object({
  id: z.string(),
  /** Stable machine key ("perform", "sport", …). Never changes. */
  slug: z.string(),
  icon: z.string(),
  name: LocalizedLabelView,
  audience: z.enum(SkillGroupAudienceValues),
  archived: z.boolean(),
  sections: z.array(SkillSectionView),
});
export type SkillGroupView = z.infer<typeof SkillGroupView>;

/** One level of a scale. `value` is what a pick stores (permanent). */
export const SkillLevelView = z.object({
  /** Non-blank: a blank value drops the entry (mobile then uses its bundled ladder). */
  value: z.string().trim().min(1),
  label: LocalizedLabelView,
});
// Type names differ from the schema names (unlike the rest of this file) to
// stay inside the lint warning baseline (no-redeclare).
export type SkillLevelEntry = z.infer<typeof SkillLevelView>;

/**
 * UX phase B3a: a level that left its ladder. It stays in `levels` (right
 * after the rung it ranks as) so shipped builds keep it; `rankAs` is that
 * rung's value. A picker offers only the current rungs.
 */
export const SkillLegacyLevelView = SkillLevelView.extend({
  rankAs: z.string().trim().min(1),
});
export type SkillLegacyLevelEntry = z.infer<typeof SkillLegacyLevelView>;

/** A level scale and its levels, lowest → highest (SET3-CONTRACT §2.2). */
export const SkillLevelScaleView = z.object({
  key: z.enum(SkillLevelScaleValues),
  levels: z.array(SkillLevelView),
  /** B3a, optional: the legacy levels inside `levels`. */
  legacyLevels: z.array(SkillLegacyLevelView).optional(),
});
export type SkillLevelScaleEntry = z.infer<typeof SkillLevelScaleView>;

export const SkillTaxonomyView = z.object({
  /** Bumped by every admin change. 0 = the bundled seed, never served. */
  revision: z.number().int().nonnegative(),
  /** Display order. */
  groups: z.array(SkillGroupView),
  /**
   * Round 4 set 3: level labels as data, all four scales. Optional in the
   * mobile port — a pre-set-3 server does not send it, and the app falls
   * back to the bundled SKILL_LEVELS (src/lib/skill-levels.ts).
   */
  levelScales: z.array(SkillLevelScaleView).optional(),
});
export type SkillTaxonomyView = z.infer<typeof SkillTaxonomyView>;

export function skillTaxonomyEtag(revision: number): string {
  return `"skills-r${revision}"`;
}

// -----------------------------------------------------------------------------
// Admin — /v1/admin/skill-taxonomy/**
// Every mutation responds with the full, fresh SkillTaxonomyView (archived
// nodes included), so the admin client just replaces its copy.
//
//   GET    /v1/admin/skill-taxonomy                                → SkillTaxonomyView
//   GET    /v1/admin/skill-taxonomy/usage                          → SkillUsageResponse
//   POST   /v1/admin/skill-taxonomy/groups                         CreateSkillGroupInput
//   PATCH  /v1/admin/skill-taxonomy/groups/:groupId                UpdateSkillGroupInput
//   DELETE /v1/admin/skill-taxonomy/groups/:groupId                (only when it has no skills)
//   PUT    /v1/admin/skill-taxonomy/groups-order                   ReorderSkillTaxonomyInput
//   POST   /v1/admin/skill-taxonomy/groups/:groupId/sections       CreateSkillSectionInput
//   PATCH  /v1/admin/skill-taxonomy/sections/:sectionId            UpdateSkillSectionInput
//   DELETE /v1/admin/skill-taxonomy/sections/:sectionId            (only when empty)
//   PUT    /v1/admin/skill-taxonomy/groups/:groupId/sections-order ReorderSkillTaxonomyInput
//   POST   /v1/admin/skill-taxonomy/sections/:sectionId/skills     CreateSkillInput
//   PATCH  /v1/admin/skill-taxonomy/skills/:skillId                UpdateSkillInput
//   DELETE /v1/admin/skill-taxonomy/skills/:skillId                (only when unused)
//   PUT    /v1/admin/skill-taxonomy/sections/:sectionId/skills-order ReorderSkillTaxonomyInput
//
// Errors: 404 NOT_FOUND; 409 SKILL_TAXONOMY_DUPLICATE (params.existingSkillId),
// SKILL_IN_USE (params.talents, params.roles), SKILL_TAXONOMY_NOT_EMPTY,
// SKILL_TAXONOMY_STALE_ORDER (reorder ids are not exactly the current
// children); 400 VALIDATION_FAILED.
// -----------------------------------------------------------------------------

/** Trims and collapses inner whitespace; 1..60 chars. */
const LabelText = z
  .string()
  .transform((value) => value.trim().replace(/\s+/g, ' '))
  .pipe(z.string().min(1).max(SKILL_TAXONOMY_LABEL_MAX_LENGTH));

export const LocalizedLabelInput = z.object({ ar: LabelText, en: LabelText });
export type LocalizedLabelInput = z.infer<typeof LocalizedLabelInput>;

const IdParam = z.string().trim().min(1).max(ID_MAX_LENGTH);

function hasAnyField(value: Record<string, unknown>): boolean {
  return Object.values(value).some((field) => field !== undefined);
}
const AT_LEAST_ONE_FIELD = { message: 'provide at least one field to change' };

export const CreateSkillGroupInput = z.object({
  name: LocalizedLabelInput,
  icon: z.enum(SkillGroupIconValues),
  audience: z.enum(SkillGroupAudienceValues).default('ALL'),
});
export type CreateSkillGroupInput = z.infer<typeof CreateSkillGroupInput>;

export const UpdateSkillGroupInput = z
  .object({
    name: LocalizedLabelInput.optional(),
    icon: z.enum(SkillGroupIconValues).optional(),
    audience: z.enum(SkillGroupAudienceValues).optional(),
    archived: z.boolean().optional(),
  })
  .strict()
  .refine(hasAnyField, AT_LEAST_ONE_FIELD);
export type UpdateSkillGroupInput = z.infer<typeof UpdateSkillGroupInput>;

export const CreateSkillSectionInput = z.object({
  title: LocalizedLabelInput.nullable().default(null),
  levels: z.enum(SkillLevelScaleValues).nullable().default(null),
});
export type CreateSkillSectionInput = z.infer<typeof CreateSkillSectionInput>;

/**
 * Changing `levels` clears stored proficiency levels that are not on the new
 * scale (same transaction); the admin UI warns first using usage counts.
 */
export const UpdateSkillSectionInput = z
  .object({
    title: LocalizedLabelInput.nullable().optional(),
    levels: z.enum(SkillLevelScaleValues).nullable().optional(),
  })
  .strict()
  .refine(hasAnyField, AT_LEAST_ONE_FIELD);
export type UpdateSkillSectionInput = z.infer<typeof UpdateSkillSectionInput>;

export const CreateSkillInput = z.object({
  label: LocalizedLabelInput,
  warn: z.boolean().default(false),
  hideForKids: z.boolean().default(false),
});
export type CreateSkillInput = z.infer<typeof CreateSkillInput>;

/**
 * `sectionId` moves the skill (appended last in the target section). A move
 * into a section with a different level scale clears now-invalid stored levels.
 */
export const UpdateSkillInput = z
  .object({
    label: LocalizedLabelInput.optional(),
    warn: z.boolean().optional(),
    hideForKids: z.boolean().optional(),
    archived: z.boolean().optional(),
    sectionId: IdParam.optional(),
  })
  .strict()
  .refine(hasAnyField, AT_LEAST_ONE_FIELD);
export type UpdateSkillInput = z.infer<typeof UpdateSkillInput>;

export const ReorderSkillTaxonomyInput = z.object({
  ids: z
    .array(IdParam)
    .min(1)
    .max(SKILL_TAXONOMY_REORDER_MAX)
    .refine((ids) => new Set(ids).size === ids.length, {
      message: 'ids must be unique',
    }),
});
export type ReorderSkillTaxonomyInput = z.infer<typeof ReorderSkillTaxonomyInput>;

export const SkillUsageCounts = z.object({
  /** Talent profiles whose skills include the value. */
  talents: z.number().int().nonnegative(),
  /** Roles whose required or preferred skills include the value. */
  roles: z.number().int().nonnegative(),
  /** Talent picks of this skill that carry a proficiency level. */
  leveledPicks: z.number().int().nonnegative(),
});
export type SkillUsageCounts = z.infer<typeof SkillUsageCounts>;

export const SkillUsageResponse = z.object({
  /** Keyed by skill id; skills nobody uses are omitted (read as zeros). */
  bySkillId: z.record(z.string(), SkillUsageCounts),
});
export type SkillUsageResponse = z.infer<typeof SkillUsageResponse>;

// -----------------------------------------------------------------------------
// Pure helpers (every client and the backend validators use these).
// -----------------------------------------------------------------------------

export type SkillAudience = 'adult' | 'kid';

export interface SkillIndexEntry {
  value: string;
  label: LocalizedLabelView;
  skillId: string;
  groupId: string;
  groupSlug: string;
  groupName: LocalizedLabelView;
  sectionId: string;
  sectionTitle: LocalizedLabelView | null;
  levels: SkillLevelScale | null;
  warn: boolean;
  /** Item flag OR its group's audience is ADULTS. */
  hiddenForKids: boolean;
  /** Its group's audience is KIDS. */
  kidsOnly: boolean;
  /** Item archived OR its group archived. */
  archived: boolean;
}

/** value → entry, across every node including archived ones. */
export function buildSkillIndex(taxonomy: SkillTaxonomyView): ReadonlyMap<string, SkillIndexEntry> {
  const index = new Map<string, SkillIndexEntry>();
  for (const group of taxonomy.groups) {
    for (const section of group.sections) {
      for (const skill of section.skills) {
        index.set(skill.value, {
          value: skill.value,
          label: skill.label,
          skillId: skill.id,
          groupId: group.id,
          groupSlug: group.slug,
          groupName: group.name,
          sectionId: section.id,
          sectionTitle: section.title,
          levels: section.levels,
          warn: skill.warn,
          hiddenForKids: skill.hideForKids || group.audience === 'ADULTS',
          kidsOnly: group.audience === 'KIDS',
          archived: skill.archived || group.archived,
        });
      }
    }
  }
  return index;
}

/** Display label for a stored value; unknown values render as stored. */
export function skillLabelFromIndex(
  index: ReadonlyMap<string, SkillIndexEntry>,
  value: string,
  lang: 'ar' | 'en',
): string {
  return index.get(value)?.label[lang] ?? value;
}

/**
 * The groups a picker offers, in display order: archived groups and skills
 * dropped, audience rules applied, emptied sections and groups pruned.
 *   adult — KIDS groups drop; hide-for-kids items stay
 *   kid   — ADULTS groups and hide-for-kids items drop; KIDS groups stay
 */
export function pickableGroups(
  taxonomy: SkillTaxonomyView,
  audience: SkillAudience,
): SkillGroupView[] {
  return taxonomy.groups
    .filter((group) => !group.archived)
    .filter((group) =>
      audience === 'adult' ? group.audience !== 'KIDS' : group.audience !== 'ADULTS',
    )
    .map((group) => ({
      ...group,
      sections: group.sections
        .map((section) => ({
          ...section,
          skills: section.skills.filter(
            (skill) => !skill.archived && (audience === 'adult' || !skill.hideForKids),
          ),
        }))
        .filter((section) => section.skills.length > 0),
    }))
    .filter((group) => group.sections.length > 0);
}

/** Folds a label for duplicate checks: trimmed, single-spaced, lower-case. */
export function normalizeSkillLabel(label: string): string {
  return label.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

// -----------------------------------------------------------------------------
// Frozen seed (revision 0) — generated once from the static SKILL_GROUPS.
// -----------------------------------------------------------------------------

/** Static group id → icon, from the app's former SkillGroupIcon map. */
const SEED_GROUP_ICONS: Readonly<Record<string, SkillGroupIcon>> = {
  perform: 'theatermasks',
  talk: 'mic',
  move: 'figure.dance',
  sport: 'soccerball',
  music: 'music.note',
  drive: 'car',
  work: 'wrench.and.screwdriver',
  school: 'backpack',
};

/** Round 3 decision 3: voice-over is retired; these start archived. */
export const SEED_ARCHIVED_SKILL_VALUES: readonly string[] = ['تعليق صوتي', 'دبلجة'];

/**
 * Better Arabic display labels for seed skills (value → label), from the
 * round 3 Egyptian Arabic review (mobile docs/i18n/skill-labels-ar.json,
 * reviewed). Values never change; only labels do.
 */
export const SEED_SKILL_LABEL_AR: Readonly<Record<string, string>> = {
  'قتال مسرحي': 'قتال تمثيلي',
  'موديلنج وعروض أزياء': 'عرض الأزياء',
  جيم: 'تمارين رياضية ولياقة بدنية',
  سلة: 'كرة سلة',
  سيرفينج: 'ركوب الأمواج',
  بوكس: 'ملاكمة',
  Stunts: 'مشاهد حركة خطرة',
  'سيارة أوتوماتيك': 'سيارة بناقل حركة أوتوماتيكي',
  'سيارة مانيوال': 'سيارة بناقل حركة يدوي',
  دراجة: 'دراجة هوائية',
  'تدريب رياضي': 'تدريب شخصي',
  تصوير: 'تصوير فوتوغرافي',
  'لغة إشارة': 'لغة الإشارة',
  'التعامل مع حيوانات': 'التعامل مع الحيوانات',
  'طيران درون': 'قيادة طائرة مسيّرة',
  'تمثيل مسرح مدرسي': 'تمثيل في مسرح المدرسة',
  'لغة أجنبية من المدرسة': 'لغة أجنبية تعلّمتها في المدرسة',
};

/** Arabic group names from the same review, by group slug. */
export const SEED_GROUP_NAME_AR: Readonly<Record<string, string>> = {
  drive: 'القيادة',
  music: 'الموسيقى والعزف',
  school: 'مهارات مدرسية وعمرية',
};

/** Arabic section titles from the same review, by `slug/English title`. */
export const SEED_SECTION_TITLE_AR: Readonly<Record<string, string>> = {
  'sport/General': 'رياضات عامة',
  'sport/Water': 'رياضات مائية',
  'sport/Combat': 'رياضات قتالية',
  'sport/Special': 'رياضات متخصصة',
};

/**
 * The bundled level scales (SKILL_LEVELS) in the `levelScales` shape. The
 * Arabic value doubles as the Arabic label, as it always has for LANG/PRO.
 */
export const BUNDLED_SKILL_LEVEL_SCALES: readonly SkillLevelScaleEntry[] = SkillLevelScaleValues.map(
  (key) => ({
    key,
    levels: SKILL_LEVELS[key].ar.map((value, position) => ({
      value,
      label: { ar: value, en: SKILL_LEVELS[key].en[position] ?? value },
    })),
  }),
);

/**
 * Round 4 set 3: the seed's groups, sections and skills are unchanged — the
 * 12-group list is import data that only the server holds (and is still a
 * placeholder there), so the app learns it on its first refresh. The seed
 * only gains `levelScales` (the bundled ladders) so it has the new shape.
 */
export const SKILL_TAXONOMY_SEED: SkillTaxonomyView = {
  revision: 0,
  levelScales: [...BUNDLED_SKILL_LEVEL_SCALES],
  groups: SKILL_GROUPS.map((group) => ({
    id: `skg_${group.id}`,
    slug: group.id,
    icon: SEED_GROUP_ICONS[group.id] ?? 'star',
    name: {
      ar: SEED_GROUP_NAME_AR[group.id] ?? group.name.ar,
      en: group.name.en,
    },
    audience: group.kidOnly ? 'KIDS' : group.kidHide ? 'ADULTS' : 'ALL',
    archived: false,
    sections: group.subs.map((sub, sectionIndex) => ({
      id: `sks_${group.id}_${sectionIndex}`,
      title: sub.title
        ? {
            ar: SEED_SECTION_TITLE_AR[`${group.id}/${sub.title.en}`] ?? sub.title.ar,
            en: sub.title.en,
          }
        : null,
      levels: sub.levels ?? null,
      skills: sub.items.map((item, itemIndex) => ({
        id: `sk_${group.id}_${sectionIndex}_${itemIndex}`,
        value: item.value,
        label: {
          ar: SEED_SKILL_LABEL_AR[item.value] ?? item.value,
          en: item.en,
        },
        warn: item.warn === true,
        hideForKids: item.kidHide === true,
        archived: SEED_ARCHIVED_SKILL_VALUES.includes(item.value),
      })),
    })),
  })),
};
