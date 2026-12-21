import { z } from 'zod';

import { BodyBuildValues, ClothingSizeValues, EyeColorValues, HairColorValues } from '../enums';
import type { SkillLevelScale } from '../taxonomy/skills';

// =============================================================================
// UX phase B3a (ecc-backend PR #58): the ten criteria a role may ask for and
// a producer may search talent by — four look criteria and six levels. Null
// on a role means "any".
//
// A level field holds a CURRENT rung of its scale (the level's stored value
// from GET /v1/taxonomy/skills; a legacy level is 400 on a role and on a
// search). It matches a talent with a pick on that scale ranked the rung or
// higher. The server checks the rung against the live taxonomy, so these
// schemas check the shape only.
// =============================================================================

/** Each level field and the skill level scale its rungs come from. */
export const LEVEL_CRITERIA_SCALES = {
  languageLevel: 'LANG',
  experienceLevel: 'PRO',
  professionalLevel: 'BACKGROUND',
  licenceLevel: 'LICENCE',
  stuntLevel: 'STUNT',
  accentLevel: 'ACCENT',
} as const satisfies Record<string, SkillLevelScale>;

export type LevelCriterion = keyof typeof LEVEL_CRITERIA_SCALES;

/** The level fields, in the order the role filters list them. */
export const LEVEL_CRITERIA = [
  'experienceLevel',
  'licenceLevel',
  'stuntLevel',
  'professionalLevel',
  'languageLevel',
  'accentLevel',
] as const satisfies readonly LevelCriterion[];

/** The look fields, in the order the role filters list them. */
export const LOOK_CRITERIA = ['eyeColor', 'hairColor', 'build', 'clothingSize'] as const;
export type LookCriterion = (typeof LOOK_CRITERIA)[number];

/** All ten, look first. */
export const ROLE_CRITERIA = [...LOOK_CRITERIA, ...LEVEL_CRITERIA] as const;
export type RoleCriterion = (typeof ROLE_CRITERIA)[number];

const LevelRung = z.string().trim().min(1).max(60);

const LookCriteria = {
  eyeColor: z.enum(EyeColorValues),
  hairColor: z.enum(HairColorValues),
  build: z.enum(BodyBuildValues),
  clothingSize: z.enum(ClothingSizeValues),
} as const;

const LevelCriteria = {
  languageLevel: LevelRung,
  experienceLevel: LevelRung,
  professionalLevel: LevelRung,
  licenceLevel: LevelRung,
  stuntLevel: LevelRung,
  accentLevel: LevelRung,
} as const;

/** POST /v1/projects/:id/roles — absent means any. */
export const AddRoleCriteriaFields = {
  eyeColor: LookCriteria.eyeColor.optional(),
  hairColor: LookCriteria.hairColor.optional(),
  build: LookCriteria.build.optional(),
  clothingSize: LookCriteria.clothingSize.optional(),
  languageLevel: LevelCriteria.languageLevel.optional(),
  experienceLevel: LevelCriteria.experienceLevel.optional(),
  professionalLevel: LevelCriteria.professionalLevel.optional(),
  licenceLevel: LevelCriteria.licenceLevel.optional(),
  stuntLevel: LevelCriteria.stuntLevel.optional(),
  accentLevel: LevelCriteria.accentLevel.optional(),
} as const;

/** PATCH /v1/roles/:id — absent leaves the value, null means any. */
export const UpdateRoleCriteriaFields = {
  eyeColor: LookCriteria.eyeColor.nullish(),
  hairColor: LookCriteria.hairColor.nullish(),
  build: LookCriteria.build.nullish(),
  clothingSize: LookCriteria.clothingSize.nullish(),
  languageLevel: LevelCriteria.languageLevel.nullish(),
  experienceLevel: LevelCriteria.experienceLevel.nullish(),
  professionalLevel: LevelCriteria.professionalLevel.nullish(),
  licenceLevel: LevelCriteria.licenceLevel.nullish(),
  stuntLevel: LevelCriteria.stuntLevel.nullish(),
  accentLevel: LevelCriteria.accentLevel.nullish(),
} as const;

/**
 * RoleView and DiscoverRoleView: optional keys (a server before B3a sends
 * none), null = any. Read as strings: a value this build does not know shows
 * as unknown rather than failing the role.
 */
export const RoleCriteriaViewFields = {
  eyeColor: z.string().nullable().optional(),
  hairColor: z.string().nullable().optional(),
  build: z.string().nullable().optional(),
  clothingSize: z.string().nullable().optional(),
  languageLevel: z.string().nullable().optional(),
  experienceLevel: z.string().nullable().optional(),
  professionalLevel: z.string().nullable().optional(),
  licenceLevel: z.string().nullable().optional(),
  stuntLevel: z.string().nullable().optional(),
  accentLevel: z.string().nullable().optional(),
} as const;

/** GET /v1/talents query (producer search): every filter optional. */
export const TalentSearchCriteriaFields = AddRoleCriteriaFields;
