import { z } from 'zod';

import {
  DialectValues,
  GenderValues,
  PayStatusValues,
  ProjectStatusValues,
  ProjectTypeValues,
  TalentCategoryValues,
} from '../enums';

// Mirrors ecc-backend/src/shared/dto/project.ts. Manual sync; only the
// surfaces the mobile actually consumes (CreateProjectInput on the wizard,
// UpdateProjectInput on edit, ListMyProjectsQuery on the dashboard,
// ProjectView / RoleView for reads). Admin-side schemas are intentionally
// omitted — admin moderation lives off the mobile client.

const TitleAr = z.string().trim().min(2).max(120);
const TitleEn = z.string().trim().min(2).max(120).nullable().optional();
const DescriptionAr = z.string().trim().min(10).max(5000);
const DescriptionEn = z.string().trim().min(10).max(5000).nullable().optional();
const City = z.string().trim().min(1).max(80);
const Governorate = z.string().trim().min(1).max(80);

export const CreateProjectInput = z
  .object({
    titleAr: TitleAr,
    titleEn: TitleEn,
    type: z.enum(ProjectTypeValues),
    descriptionAr: DescriptionAr,
    descriptionEn: DescriptionEn,
    city: City,
    governorate: Governorate,
    shootStart: z.string().datetime().optional(),
    shootEnd: z.string().datetime().optional(),
  })
  .refine(
    (d) =>
      d.shootStart === undefined ||
      d.shootEnd === undefined ||
      new Date(d.shootEnd).getTime() >= new Date(d.shootStart).getTime(),
    { path: ['shootEnd'], message: 'shootEnd must be on or after shootStart' },
  );
export type CreateProjectInput = z.infer<typeof CreateProjectInput>;

export const UpdateProjectInput = z
  .object({
    titleAr: TitleAr.optional(),
    titleEn: TitleEn,
    type: z.enum(ProjectTypeValues).optional(),
    descriptionAr: DescriptionAr.optional(),
    descriptionEn: DescriptionEn,
    city: City.optional(),
    governorate: Governorate.optional(),
    shootStart: z.string().datetime().nullable().optional(),
    shootEnd: z.string().datetime().nullable().optional(),
  })
  .refine(
    (d) => {
      const hasStart = d.shootStart !== undefined && d.shootStart !== null;
      const hasEnd = d.shootEnd !== undefined && d.shootEnd !== null;
      if (!hasStart || !hasEnd) return true;
      return new Date(d.shootEnd as string).getTime() >= new Date(d.shootStart as string).getTime();
    },
    { path: ['shootEnd'], message: 'shootEnd must be on or after shootStart' },
  );
export type UpdateProjectInput = z.infer<typeof UpdateProjectInput>;

export const ListMyProjectsQuery = z.object({
  status: z.enum(ProjectStatusValues).optional(),
});
export type ListMyProjectsQuery = z.infer<typeof ListMyProjectsQuery>;

export const RoleView = z.object({
  id: z.string(),
  projectId: z.string(),
  titleAr: z.string(),
  titleEn: z.string().nullable(),
  headcount: z.number().int(),
  gender: z.enum(GenderValues).nullable(),
  ageMin: z.number().int().nullable(),
  ageMax: z.number().int().nullable(),
  category: z.enum(TalentCategoryValues),
  requiredSkills: z.array(z.string()),
  dialects: z.array(z.enum(DialectValues)),
  payStatus: z.enum(PayStatusValues),
  payAmountEgp: z.number().int().nullable(),
  descriptionAr: z.string(),
  descriptionEn: z.string().nullable(),
  closedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});
export type RoleView = z.infer<typeof RoleView>;

export const ProjectView = z.object({
  id: z.string(),
  producerId: z.string(),
  titleAr: z.string(),
  titleEn: z.string().nullable(),
  type: z.enum(ProjectTypeValues),
  descriptionAr: z.string(),
  descriptionEn: z.string().nullable(),
  city: z.string(),
  governorate: z.string(),
  shootStart: z.string().datetime().nullable(),
  shootEnd: z.string().datetime().nullable(),
  status: z.enum(ProjectStatusValues),
  rolesFrozen: z.boolean(),
  moderatedAt: z.string().datetime().nullable(),
  moderatedBy: z.string().nullable(),
  rejectionReason: z.string().nullable(),
  roles: z.array(RoleView),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type ProjectView = z.infer<typeof ProjectView>;
