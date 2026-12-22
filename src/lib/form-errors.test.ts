import {
  FIELDS_NEED_ATTENTION_KEY,
  VALIDATION_FAILED_CODE,
  applyServerErrors,
  changedFields,
  clearServerFields,
  emptyFormErrors,
  errorCount,
  firstErrorField,
  issuesToFieldErrors,
  orphanMessage,
  placeFieldErrors,
  planReveal,
  revealAll,
  revealField,
  sectionOpensOnReveal,
  serverErrorToFormErrors,
  settleResolved,
  submitBlockers,
  visibleFieldErrors,
  withMessageLines,
  withoutListRow,
  zodIssuesOf,
  type FieldErrorMap,
} from './form-errors';

type F = 'name' | 'city' | 'height';
const ORDER: readonly F[] = ['name', 'city', 'height'];

const t = ((key: string, options?: { defaultValue?: string; count?: number }) =>
  key.startsWith('validation.generic.') || key.startsWith('copy.')
    ? key
    : (options?.defaultValue ?? key)) as never;

describe('field error timing', () => {
  const errors: FieldErrorMap<F> = { name: 'Too short', height: 'Out of range' };

  it('shows nothing before a field is left or Submit is pressed', () => {
    expect(visibleFieldErrors(emptyFormErrors<F>(), errors, ORDER)).toEqual({});
  });

  it('shows a field error once the field is left', () => {
    const state = revealField(emptyFormErrors<F>(), 'name', errors);
    expect(visibleFieldErrors(state, errors, ORDER)).toEqual({ name: 'Too short' });
  });

  it('does not reveal a valid field on blur, so a later mistake waits for the next blur', () => {
    const state = revealField(emptyFormErrors<F>(), 'city', errors);
    expect(state.revealed).toEqual([]);
    expect(visibleFieldErrors(state, { city: 'Pick a city' }, ORDER)).toEqual({});
  });

  it('clears the error as soon as the input is valid, and it stays cleared mid-typing', () => {
    let state = revealField(emptyFormErrors<F>(), 'name', errors);
    state = settleResolved(state, { height: 'Out of range' });
    expect(state.revealed).toEqual([]);
    // Typing a new mistake does not bring it back until the next blur.
    expect(visibleFieldErrors(state, errors, ORDER)).toEqual({});
  });

  it('updates the message of a revealed field that is still wrong', () => {
    const state = revealField(emptyFormErrors<F>(), 'name', errors);
    expect(visibleFieldErrors(state, { name: 'Required' }, ORDER)).toEqual({ name: 'Required' });
  });

  it('settleResolved returns the same object when nothing changed', () => {
    const state = revealField(emptyFormErrors<F>(), 'name', errors);
    expect(settleResolved(state, errors)).toBe(state);
  });

  it('Submit reveals every error in screen order and drops the old form message', () => {
    const state = revealAll({ ...emptyFormErrors<F>(), message: 'old' }, errors, ORDER);
    expect(state.revealed).toEqual(['name', 'height']);
    expect(state.message).toBeNull();
    const visible = visibleFieldErrors(state, errors, ORDER);
    expect(firstErrorField(visible, ORDER)).toBe('name');
    expect(errorCount(visible)).toBe(2);
  });

  it('a check of some fields reveals only theirs and keeps what the others show', () => {
    let state = revealField(emptyFormErrors<F>(), 'height', errors);
    state = revealAll(state, errors, ['name']);
    expect(visibleFieldErrors(state, errors, ORDER)).toEqual({ name: 'Too short', height: 'Out of range' });
    const fresh = revealAll(emptyFormErrors<F>(), errors, ['name']);
    expect(visibleFieldErrors(fresh, errors, ORDER)).toEqual({ name: 'Too short' });
  });
});

describe('reopening a section on each reveal', () => {
  it('counts every Submit and every server refusal as a fresh reveal', () => {
    let state = emptyFormErrors<F>();
    expect(state.reveals).toBe(0);
    state = revealAll(state, {}, ORDER);
    expect(state.reveals).toBe(1);
    state = applyServerErrors(state, { fields: {}, message: 'No' });
    expect(state.reveals).toBe(2);
    state = revealField(state, 'name', { name: 'Required' });
    expect(state.reveals).toBe(2);
  });

  it('opens on a new reveal with an error inside, even if it was opened before', () => {
    // Submit #1 opened it; the user closed it; Submit #2 must open it again.
    expect(sectionOpensOnReveal(0, 1, true)).toBe(true);
    expect(sectionOpensOnReveal(1, 2, true)).toBe(true);
  });

  it('stays as the user left it with no new reveal or no error inside', () => {
    expect(sectionOpensOnReveal(2, 2, true)).toBe(false);
    expect(sectionOpensOnReveal(1, 2, false)).toBe(false);
  });
});

describe('server errors on a form', () => {
  it('shows server field errors over client ones and holds them until the field changes', () => {
    let state = applyServerErrors(emptyFormErrors<F>(), {
      fields: { city: 'Unknown city' },
      message: 'Something else',
    });
    expect(visibleFieldErrors(state, {}, ORDER)).toEqual({ city: 'Unknown city' });
    expect(state.message).toBe('Something else');
    state = clearServerFields(state, ['name']);
    expect(state.server).toEqual({ city: 'Unknown city' });
    state = clearServerFields(state, ['city']);
    expect(state.server).toEqual({});
  });

  it('stops showing a server error once its field no longer holds the refused value', () => {
    const state = applyServerErrors(
      emptyFormErrors<F>(),
      { fields: { city: 'Unknown city' }, message: null },
      { city: 'Atlantis', name: 'Sara' },
    );
    expect(visibleFieldErrors(state, {}, ORDER, { city: 'Atlantis', name: 'Sara' })).toEqual({
      city: 'Unknown city',
    });
    expect(visibleFieldErrors(state, {}, ORDER, { city: 'Cairo', name: 'Sara' })).toEqual({});
  });

  it('clearServerFields returns the same object when nothing applies', () => {
    const state = emptyFormErrors<F>();
    expect(clearServerFields(state, ['city'])).toBe(state);
  });

  it('a standing server error is shown but does not block a resend', () => {
    // A one-off failure the user cannot fix by editing (or a rule that has
    // since changed): Submit must still reach the server.
    const values = { city: 'Atlantis' };
    let state = applyServerErrors(
      emptyFormErrors<F>(),
      { fields: { city: 'Unknown city' }, message: null },
      values,
    );
    state = revealAll(state, {}, ORDER);
    expect(visibleFieldErrors(state, {}, ORDER, values)).toEqual({ city: 'Unknown city' });
    expect(errorCount(submitBlockers({}, ORDER))).toBe(0);
  });

  it('submitBlockers keeps the client errors, in screen order', () => {
    expect(submitBlockers({ height: 'Out of range', name: 'Required', city: '' }, ORDER)).toEqual({
      name: 'Required',
      height: 'Out of range',
    });
  });

  it('changedFields compares per key by identity', () => {
    const arr = [1];
    expect(changedFields({ name: 'a', city: arr }, { name: 'b', city: arr }, ORDER)).toEqual(['name']);
  });
});

describe('issuesToFieldErrors', () => {
  const issues = [
    { code: 'too_small', origin: 'string', minimum: 2, path: ['name'], message: 'x' },
    { code: 'too_small', origin: 'string', minimum: 5, path: ['name'], message: 'y' },
    { code: 'too_big', origin: 'number', maximum: 250, path: ['heightCm'], message: 'z' },
    { code: 'custom', path: ['socialLinks', 0, 'url'], message: 'Bad link' },
    { code: 'custom', path: ['other'], message: 'Bad link' },
  ] as never;

  it('places each issue under its field, first message wins, aliases and orphans', () => {
    const result = issuesToFieldErrors(issues, t, {
      fields: ORDER,
      aliases: { heightCm: 'height' },
    });
    expect(result.fields).toEqual({
      name: 'validation.generic.tooShort',
      height: 'validation.generic.tooHigh',
    });
    // De-duplicated: the same line from two paths is said once.
    expect(result.orphans).toEqual(['Bad link']);
  });

  it('tries the full dotted path before the first segment', () => {
    const result = issuesToFieldErrors(issues, t, {
      fields: ORDER,
      aliases: { 'socialLinks.0.url': 'city' },
    });
    expect(result.fields.city).toBe('Bad link');
  });

  it('orphanMessage joins what has no field into one message', () => {
    expect(orphanMessage([])).toBeNull();
    expect(orphanMessage(['a', 'b'])).toBe('a\nb');
  });
});

describe('serverErrorToFormErrors', () => {
  it('maps a VALIDATION_FAILED refusal back to the fields', () => {
    const result = serverErrorToFormErrors(
      {
        code: VALIDATION_FAILED_CODE,
        params: { issues: [{ code: 'custom', path: ['website'], message: 'Bad' }] },
      },
      t,
      { fields: ORDER, aliases: { website: 'name' } },
    );
    expect(result).toEqual({ fields: { name: 'Bad' }, message: null });
  });

  it('puts a known code under its field, or as the form message', () => {
    const codes = {
      CITY_BAD: { field: 'city' as const, copyKey: 'copy.city' },
      FROZEN: { copyKey: 'copy.frozen' },
    };
    expect(serverErrorToFormErrors({ code: 'CITY_BAD' }, t, { fields: ORDER, codes })).toEqual({
      fields: { city: 'copy.city' },
      message: null,
    });
    expect(serverErrorToFormErrors({ code: 'FROZEN' }, t, { fields: ORDER, codes })).toEqual({
      fields: {},
      message: 'copy.frozen',
    });
  });

  it('returns null for what is not about the form (stays a toast)', () => {
    expect(serverErrorToFormErrors({ code: 'OTHER' }, t, { fields: ORDER })).toBeNull();
    expect(
      serverErrorToFormErrors({ code: VALIDATION_FAILED_CODE, params: {} }, t, { fields: ORDER }),
    ).toBeNull();
  });

  it('zodIssuesOf ignores entries without a path', () => {
    expect(zodIssuesOf({ issues: [{ message: 'x' }] })).toBeNull();
    expect(zodIssuesOf(undefined)).toBeNull();
  });

  it('names the plural key for the screen-reader count', () => {
    expect(FIELDS_NEED_ATTENTION_KEY).toBe('forms.fieldsNeedAttention');
  });
});

describe('placeFieldErrors', () => {
  it('keeps errors on fields that are on screen, in screen order', () => {
    const { placed, unplaced } = placeFieldErrors<F>(
      { height: 'Too tall', name: 'Too short' },
      ORDER,
      () => true,
    );
    expect(placed).toEqual({ name: 'Too short', height: 'Too tall' });
    expect(unplaced).toEqual([]);
  });

  it('moves an error on an unmounted field into the form message', () => {
    // A field that is not rendered (a conditional box, a closed section)
    // cannot show its error: Submit used to scroll to nothing and stop.
    const { placed, unplaced } = placeFieldErrors<F>(
      { name: 'Too short', city: 'Pick a city' },
      ORDER,
      (field) => field !== 'city',
    );
    expect(placed).toEqual({ name: 'Too short' });
    expect(unplaced).toEqual(['Pick a city']);
  });
});

describe('withMessageLines', () => {
  it('adds lines after the message, once each', () => {
    expect(withMessageLines('Save failed', ['Pick a city'])).toBe('Save failed\nPick a city');
    expect(withMessageLines(null, ['Pick a city'])).toBe('Pick a city');
    expect(withMessageLines('Same', ['Same'])).toBe('Same');
    expect(withMessageLines(null, [])).toBeNull();
  });
});

describe('planReveal', () => {
  const base = {
    order: ORDER,
    message: null,
    isTextBox: (field: F) => field !== 'city',
    countLine: '2 fields need attention',
    sayMessage: true,
  };

  it('a field in a section that opens on the reveal is the target, not the message', () => {
    // profile-edit with Identity collapsed and the name cleared: at Submit
    // the name box is not mounted; the reveal render opens the section and
    // mounts it. Placement is asked after that render.
    const mountedAtSubmit = new Set<F>(['height']);
    const mountedAfterReveal = new Set<F>(['name', 'height']);
    const shown: FieldErrorMap<F> = { name: 'Too short', height: 'Too tall' };

    const plan = planReveal({ ...base, shown, isOnScreen: (f) => mountedAfterReveal.has(f) });
    expect(plan).toEqual({ target: 'name', message: null, announcement: '2 fields need attention' });

    // What deciding at Submit did (the regression): message, no focus, duplicate text.
    const early = planReveal({ ...base, shown, isOnScreen: (f) => mountedAtSubmit.has(f) });
    expect(early.target).toBe('height');
    expect(early.message).toBe('Too short');
  });

  it('says the first error when focus will not read it', () => {
    const plan = planReveal({ ...base, shown: { city: 'Pick a city' }, isOnScreen: () => true });
    expect(plan.announcement).toBe('2 fields need attention\nPick a city');
  });

  it('a field never on screen joins the message, and both are said', () => {
    const plan = planReveal({
      ...base,
      shown: { name: 'Too short', city: 'Pick a city' },
      message: 'Refused',
      isOnScreen: (f) => f === 'name',
    });
    expect(plan.target).toBe('name');
    expect(plan.message).toBe('Refused\nPick a city');
    expect(plan.announcement).toBe('2 fields need attention\nRefused\nPick a city');
  });

  it('leaves the message unsaid where the live region reads it (Android)', () => {
    const plan = planReveal({
      ...base,
      sayMessage: false,
      shown: { city: 'Pick a city' },
      isOnScreen: () => false,
    });
    expect(plan).toEqual({ target: null, message: 'Pick a city', announcement: '2 fields need attention' });
  });
});

describe('withoutListRow', () => {
  type L = 'l0' | 'l1' | 'l2';
  const ROWS: readonly L[] = ['l0', 'l1', 'l2'];

  it("drops the removed row's errors and moves the later rows' up", () => {
    let state = applyServerErrors(
      emptyFormErrors<L>(),
      { fields: { l0: 'Bad zero', l2: 'Bad two' }, message: null },
      { l0: 'a', l1: 'b', l2: 'c' },
    );
    state = revealField(state, 'l2', { l2: 'Client two' });
    const next = withoutListRow(state, ROWS, 0);
    expect(next.server).toEqual({ l1: 'Bad two' });
    expect(next.serverValues).toEqual({ l0: 'b', l1: 'c' });
    expect(next.revealed).toEqual(['l1']);
    // The moved error still stands on its link, now in row 1.
    expect(visibleFieldErrors(next, {}, ROWS, { l0: 'b', l1: 'c', l2: '' })).toEqual({ l1: 'Bad two' });
  });

  it('rows before the removed one keep theirs; out of range changes nothing', () => {
    const state = applyServerErrors(emptyFormErrors<L>(), { fields: { l0: 'Bad zero', l1: 'Bad one' }, message: null });
    expect(withoutListRow(state, ROWS, 1).server).toEqual({ l0: 'Bad zero' });
    expect(withoutListRow(state, ROWS, 5)).toBe(state);
  });
});
