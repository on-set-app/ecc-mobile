import type { TFunction } from 'i18next';

import { CreateProjectInput } from '../shared/dto/project';
import type { ProjectType } from '../shared/enums';

import { issuesToFieldErrors, type FieldErrorMap } from './form-errors';

// =============================================================================
// Project wizard step 1 (title, type, description), checked per field for
// the form-errors model (round 4, F). The schema is the shared DTO, so the
// client says exactly what the server would refuse — under the field.
// =============================================================================

export const PROJECT_IDENTITY_FIELDS = ['title', 'type', 'description'] as const;

export type ProjectIdentityField = (typeof PROJECT_IDENTITY_FIELDS)[number];

export const PROJECT_TYPE_REQUIRED_COPY = 'projects.new.errors.type';

export interface ProjectIdentityValues {
  readonly title: string;
  readonly type: ProjectType | null;
  readonly description: string;
}

/** The body the form sends, trimmed. */
export function projectIdentityInput(values: ProjectIdentityValues) {
  return {
    title: values.title.trim(),
    type: values.type ?? undefined,
    description: values.description.trim(),
  };
}

/** One message per field that would be refused right now. */
export function projectIdentityErrors(
  values: ProjectIdentityValues,
  t: TFunction,
): FieldErrorMap<ProjectIdentityField> {
  const parsed = CreateProjectInput.safeParse(projectIdentityInput(values));
  const fields: FieldErrorMap<ProjectIdentityField> = parsed.success
    ? {}
    : { ...issuesToFieldErrors(parsed.error.issues, t, { fields: PROJECT_IDENTITY_FIELDS }).fields };
  // "Pick a project type." reads better than the enum's generic line.
  if (!values.type) fields.type = t(PROJECT_TYPE_REQUIRED_COPY);
  return fields;
}
