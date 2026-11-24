import { PROJECT_WIZARD_STEPS, type ProjectWizardStep } from '../shared/constants/wizard';

// =============================================================================
// Leaving the project wizard (production round 2, decision 9).
// -----------------------------------------------------------------------------
// Creation wizard only — never the edit modes (`/projects/new?id=`,
// `logistics?mode=edit`):
//
//   Step 1, anything typed, nothing saved yet → "Discard this project?"
//     Nothing exists on the server until Save, so leaving loses the input.
//   Step 2 onward, leaving the wizard → "Leave project setup?"
//     Step 1 saved a DRAFT and `replace`d itself with step 2, so Back from
//     step 2 exits the wizard; the producer is told the draft is waiting in
//     Projects (and may delete it there and then).
//
// Moving inside the wizard stays silent: review → roles, roles → logistics,
// and back to the draft's own page, which is where the hub's "Continue"
// opened the step from — the producer is already looking at the draft.
// What Back lands on is the route below the step in the stack.
//
// A successful save or submit navigates away on purpose; the screen lifts
// the guard before that navigation (see useWizardLeaveGuard).
// =============================================================================

export const WIZARD_LEAVE_PROMPTS = {
  NONE: 'none',
  DISCARD: 'discard',
  LEAVE: 'leave',
} as const satisfies Record<string, string>;

export type WizardLeavePrompt = (typeof WIZARD_LEAVE_PROMPTS)[keyof typeof WIZARD_LEAVE_PROMPTS];

/** Root-stack route names of the wizard's screens (app/_layout.tsx). */
export const PROJECT_WIZARD_ROUTES = [
  'projects/new',
  'projects/[id]/logistics',
  'projects/[id]/roles',
  'projects/[id]/role-builder',
  'projects/[id]/review',
] as const;

/** The project's own page — the draft hub the wizard can be resumed from. */
export const PROJECT_PAGE_ROUTE = 'projects/[id]/index';

const STAYS_WITH_THE_DRAFT: ReadonlySet<string> = new Set<string>([
  ...PROJECT_WIZARD_ROUTES,
  PROJECT_PAGE_ROUTE,
]);

export interface WizardLeaveInput {
  readonly step: ProjectWizardStep;
  /** `?id=` on step 1, `?mode=edit` on step 2 — never guarded. */
  readonly isEditing: boolean;
  /** Step 1 only: something typed that has not been saved. */
  readonly hasUnsavedInput: boolean;
  /** The route Back would land on; null when nothing is below this one. */
  readonly previousRoute: string | null;
}

export function wizardLeavePrompt(input: WizardLeaveInput): WizardLeavePrompt {
  if (input.isEditing) return WIZARD_LEAVE_PROMPTS.NONE;
  if (input.step === PROJECT_WIZARD_STEPS.IDENTITY) {
    return input.hasUnsavedInput ? WIZARD_LEAVE_PROMPTS.DISCARD : WIZARD_LEAVE_PROMPTS.NONE;
  }
  if (input.previousRoute !== null && STAYS_WITH_THE_DRAFT.has(input.previousRoute)) {
    return WIZARD_LEAVE_PROMPTS.NONE;
  }
  return WIZARD_LEAVE_PROMPTS.LEAVE;
}

interface StackStateLike {
  readonly routes: readonly { readonly key: string; readonly name: string }[];
}

/** The name of the route below `routeKey` in its stack — where Back lands. */
export function previousRouteName(
  state: StackStateLike | undefined,
  routeKey: string,
): string | null {
  const index = state?.routes.findIndex((r) => r.key === routeKey) ?? -1;
  return index > 0 && state ? state.routes[index - 1].name : null;
}

export interface IdentityInput {
  readonly title: string;
  readonly description: string;
  readonly type: string | null;
}

/** Step 1 has something worth asking about: a title, a description or a type. */
export function hasUnsavedIdentityInput(form: IdentityInput): boolean {
  return form.title.trim() !== '' || form.description.trim() !== '' || form.type !== null;
}
