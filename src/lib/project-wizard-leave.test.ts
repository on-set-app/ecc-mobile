import { PROJECT_WIZARD_STEPS } from '../shared/constants/wizard';

import {
  PROJECT_PAGE_ROUTE,
  PROJECT_WIZARD_ROUTES,
  WIZARD_LEAVE_PROMPTS,
  hasUnsavedIdentityInput,
  previousRouteName,
  wizardLeavePrompt,
  type WizardLeaveInput,
} from './project-wizard-leave';

const TABS_ROUTE = '(tabs)';

const base: WizardLeaveInput = {
  step: PROJECT_WIZARD_STEPS.LOGISTICS,
  isEditing: false,
  hasUnsavedInput: false,
  previousRoute: TABS_ROUTE,
};

describe('wizardLeavePrompt — step 1', () => {
  const step1 = { ...base, step: PROJECT_WIZARD_STEPS.IDENTITY };

  it('asks to discard a new project once anything is typed', () => {
    expect(wizardLeavePrompt({ ...step1, hasUnsavedInput: true })).toBe(
      WIZARD_LEAVE_PROMPTS.DISCARD,
    );
  });

  it('lets an untouched composer close silently', () => {
    expect(wizardLeavePrompt(step1)).toBe(WIZARD_LEAVE_PROMPTS.NONE);
  });

  it('never asks while editing a saved project’s details', () => {
    expect(wizardLeavePrompt({ ...step1, isEditing: true, hasUnsavedInput: true })).toBe(
      WIZARD_LEAVE_PROMPTS.NONE,
    );
  });
});

describe('wizardLeavePrompt — step 2 onward', () => {
  it.each([
    PROJECT_WIZARD_STEPS.LOGISTICS,
    PROJECT_WIZARD_STEPS.ROLES,
    PROJECT_WIZARD_STEPS.REVIEW,
  ])('asks before step %s leaves the wizard', (step) => {
    expect(wizardLeavePrompt({ ...base, step })).toBe(WIZARD_LEAVE_PROMPTS.LEAVE);
  });

  it('asks when there is nothing behind the step (a cold start)', () => {
    expect(wizardLeavePrompt({ ...base, previousRoute: null })).toBe(WIZARD_LEAVE_PROMPTS.LEAVE);
  });

  it.each(PROJECT_WIZARD_ROUTES)('stays silent going back to %s inside the wizard', (route) => {
    expect(
      wizardLeavePrompt({ ...base, step: PROJECT_WIZARD_STEPS.REVIEW, previousRoute: route }),
    ).toBe(WIZARD_LEAVE_PROMPTS.NONE);
  });

  it('stays silent going back to the draft’s own page', () => {
    expect(wizardLeavePrompt({ ...base, previousRoute: PROJECT_PAGE_ROUTE })).toBe(
      WIZARD_LEAVE_PROMPTS.NONE,
    );
  });

  it('never asks in the live call’s edit mode', () => {
    expect(wizardLeavePrompt({ ...base, isEditing: true })).toBe(WIZARD_LEAVE_PROMPTS.NONE);
  });

  it('ignores typed input — the step saved before it was reached', () => {
    expect(wizardLeavePrompt({ ...base, hasUnsavedInput: true })).toBe(
      WIZARD_LEAVE_PROMPTS.LEAVE,
    );
  });
});

describe('hasUnsavedIdentityInput', () => {
  const empty = { title: '', description: '', type: null };

  it('is false for an untouched form, whitespace included', () => {
    expect(hasUnsavedIdentityInput(empty)).toBe(false);
    expect(hasUnsavedIdentityInput({ ...empty, title: '   ', description: '\n' })).toBe(false);
  });

  it.each([
    ['a title', { title: 'Ramadan series' }],
    ['a description', { description: 'Night shoot' }],
    ['a type', { type: 'FILM' }],
  ])('is true once %s is entered', (_label, patch) => {
    expect(hasUnsavedIdentityInput({ ...empty, ...patch })).toBe(true);
  });
});

describe('previousRouteName', () => {
  const state = {
    routes: [
      { key: 'tabs-1', name: TABS_ROUTE },
      { key: 'logistics-1', name: 'projects/[id]/logistics' },
      { key: 'roles-1', name: 'projects/[id]/roles' },
    ],
  };

  it('names the route below this one', () => {
    expect(previousRouteName(state, 'roles-1')).toBe('projects/[id]/logistics');
    expect(previousRouteName(state, 'logistics-1')).toBe(TABS_ROUTE);
  });

  it('is null at the bottom of the stack, for an unknown key, or without state', () => {
    expect(previousRouteName(state, 'tabs-1')).toBeNull();
    expect(previousRouteName(state, 'gone')).toBeNull();
    expect(previousRouteName(undefined, 'roles-1')).toBeNull();
  });
});
