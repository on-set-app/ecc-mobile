// =============================================================================
// The steps of creating a project, as the leave guard tells them apart
// (src/lib/project-wizard-leave.ts): New project (one form for details,
// dates and location), then roles, then Review & submit. LOGISTICS and ROLES
// name the steps the old wizard had as screens of their own.
// =============================================================================

export const PROJECT_WIZARD_STEPS = {
  IDENTITY: 1,
  LOGISTICS: 2,
  ROLES: 3,
  REVIEW: 4,
} as const;

export type ProjectWizardStep =
  (typeof PROJECT_WIZARD_STEPS)[keyof typeof PROJECT_WIZARD_STEPS];
