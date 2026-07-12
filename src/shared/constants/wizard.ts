// =============================================================================
// Wizard step constants — single source of truth for the 4-step project
// creation wizard. Promoted from per-file `const STEPS_TOTAL = 3` duplication
// (which broke when Sprint 3 added the review/submit step) to a shared
// constant so the progress bar + step counter stay in lockstep across files.
// =============================================================================

/** Total number of steps in the project-creation wizard. */
export const PROJECT_WIZARD_STEPS_TOTAL = 4;

/** Per-step index. 1-indexed because we display "Step N of 4" to users. */
export const PROJECT_WIZARD_STEPS = {
  IDENTITY: 1,
  LOGISTICS: 2,
  ROLES: 3,
  REVIEW: 4,
} as const;

export type ProjectWizardStep =
  (typeof PROJECT_WIZARD_STEPS)[keyof typeof PROJECT_WIZARD_STEPS];
