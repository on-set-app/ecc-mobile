import type { TFunction } from 'i18next';

import { CreateProjectInput } from '../shared/dto/project';

import { issuesToFieldErrors, type FieldErrorMap } from './form-errors';
import type { ProjectTypeSupport } from './project-type-store';
import { projectTypeFields, type ProjectTypeChoice } from './project-types';

// =============================================================================
// Project wizard step 1 (title, type, description), checked per field for
// the form-errors model (round 4, F). The schema is the shared DTO, so the
// client says exactly what the server would refuse — under the field.
//
// Round 4 set 3 (§3.3): the type is a key from the project-type list. The
// form holds the choice; the body says it the way this server understands
// (projectTypeFields: `typeKey` to a new server, `type` to an old one, and
// on an edit only when it changed).
// =============================================================================

export const PROJECT_IDENTITY_FIELDS = ['title', 'type', 'description'] as const;

export type ProjectIdentityField = (typeof PROJECT_IDENTITY_FIELDS)[number];

export const PROJECT_TYPE_REQUIRED_COPY = 'projects.new.errors.type';

export interface ProjectIdentityValues {
  readonly title: string;
  readonly type: ProjectTypeChoice | null;
  readonly description: string;
}

export interface ProjectIdentityTarget {
  readonly support: ProjectTypeSupport;
  /** The project's type when the form opened; null for a new project. */
  readonly initial?: ProjectTypeChoice | null;
}

/**
 * The body the form sends, trimmed. Null when no type is picked, or the
 * one picked cannot be said to this server (the producer picks again).
 */
export function projectIdentityInput(values: ProjectIdentityValues, target: ProjectIdentityTarget) {
  if (!values.type) return null;
  const typeFields = projectTypeFields(values.type, target.support, target.initial ?? null);
  if (!typeFields) return null;
  return {
    title: values.title.trim(),
    ...typeFields,
    description: values.description.trim(),
  };
}

/** One message per field that would be refused right now. */
export function projectIdentityErrors(
  values: ProjectIdentityValues,
  t: TFunction,
): FieldErrorMap<ProjectIdentityField> {
  // The type is checked below; any key stands in for it so the schema
  // judges only the title and the description.
  const parsed = CreateProjectInput.safeParse({
    title: values.title.trim(),
    typeKey: values.type?.key ?? PROJECT_TYPE_REQUIRED_COPY,
    description: values.description.trim(),
  });
  const fields: FieldErrorMap<ProjectIdentityField> = parsed.success
    ? {}
    : { ...issuesToFieldErrors(parsed.error.issues, t, { fields: PROJECT_IDENTITY_FIELDS }).fields };
  // "Pick a project type." reads better than the schema's generic line.
  if (!values.type) fields.type = t(PROJECT_TYPE_REQUIRED_COPY);
  return fields;
}
