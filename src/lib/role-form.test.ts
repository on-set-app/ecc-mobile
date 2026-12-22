import { VALIDATION_FAILED_CODE } from './form-errors';
import { PROJECT_ERROR_CODES } from './project-error-codes';
import {
  ROLE_FORM_FIELDS,
  checkRoleForm,
  makeInitialRoleForm,
  roleCreateBody,
  roleSaveFailureToFormErrors,
  roleSaveNeedsVerification,
  roleUpdateBody,
  type RoleFormState,
  type RoleRawPatch,
  type RoleSaveRefusal,
} from './role-form';

// Keys come back as themselves, so a test can say which line was chosen.
const t = ((key: string, options?: { defaultValue?: string }) =>
  key.startsWith('validation.') || key.startsWith('projects.')
    ? key
    : (options?.defaultValue ?? key)) as never;

/** A role with every field filled, as the owner did on device. */
function filledRole(overrides: Partial<RoleFormState> = {}): RoleFormState {
  return {
    ...makeInitialRoleForm(),
    title: 'Second lead',
    headcount: '2',
    gender: 'FEMALE',
    ageMin: '25',
    ageMax: '35',
    heightMin: '160',
    heightMax: '180',
    weightMin: '50',
    weightMax: '70',
    category: 'ACTOR',
    requiredSkills: ['تمثيل'],
    preferredSkills: ['رقص شرقي'],
    dialects: new Set(['EGYPTIAN', 'SAIDI'] as const),
    payStatus: 'PAID',
    payAmountEgp: '3000',
    description: 'The lead’s best friend, on screen in most scenes.',
    ...overrides,
  };
}

function patchOf(form: RoleFormState): RoleRawPatch {
  const check = checkRoleForm(form, t);
  if (!check.ok) throw new Error(`form refused: ${JSON.stringify(check.errors)}`);
  return check.patch;
}

const fieldSet: ReadonlySet<string> = new Set(ROLE_FORM_FIELDS);

describe('checkRoleForm', () => {
  it('passes a fully filled role, and its body passes the schema both ways', () => {
    const patch = patchOf(filledRole());
    expect(roleCreateBody(patch, t).ok).toBe(true);
    expect(roleUpdateBody(patch, t).ok).toBe(true);
  });

  it('catches a skill in both lists on the form, under Preferred skills', () => {
    // Before: the form let it through, AddRoleInput.parse threw in save(),
    // and the error went to a toast drawn under the modal sheet.
    const check = checkRoleForm(filledRole({ preferredSkills: ['تمثيل'] }), t);
    expect(check.ok).toBe(false);
    expect(!check.ok && check.errors.preferredSkills).toBe('projects.role.errors.skillsOverlap');
  });

  it('catches a skill list the schema would refuse', () => {
    const long = 'x'.repeat(61);
    const check = checkRoleForm(filledRole({ requiredSkills: [long] }), t);
    expect(!check.ok && check.errors.requiredSkills).toBe('projects.role.errors.skills');
  });

  it('puts every client error on a field the screen draws', () => {
    const check = checkRoleForm(
      { ...makeInitialRoleForm(), headcount: '', payAmountEgp: '0', ageMin: '9', heightMax: '999' },
      t,
    );
    expect(check.ok).toBe(false);
    for (const field of Object.keys(!check.ok ? check.errors : {})) {
      expect(fieldSet.has(field)).toBe(true);
    }
  });
});

describe('roleCreateBody / roleUpdateBody', () => {
  it('turns a schema refusal into field errors, not an exception', () => {
    const patch = { ...patchOf(filledRole()), preferredSkills: ['تمثيل'] };
    const created = roleCreateBody(patch, t);
    expect(created.ok).toBe(false);
    expect(!created.ok && Object.keys(created.errors.fields)).toEqual(['preferredSkills']);
    expect(!created.ok && created.errors.message).toBeNull();
  });
});

describe('roleSaveFailureToFormErrors', () => {
  const issues = (path: (string | number)[], message = 'Invalid') => ({
    status: 400,
    code: VALIDATION_FAILED_CODE,
    message: 'Validation failed',
    params: { issues: [{ code: 'custom', path, message }] },
  });

  it.each([
    [['requiredSkills', 0], 'requiredSkills'],
    [['preferredSkills'], 'preferredSkills'],
    [['dialects'], 'dialects'],
    [['payStatus'], 'payStatus'],
    [['categories', 0], 'category'],
    [['ageGroup'], 'ageMin'],
    [['heightMaxCm'], 'heightMax'],
  ] as const)('a server issue at %j goes under %s', (path, field) => {
    const placed = roleSaveFailureToFormErrors(issues([...path]), t, false);
    expect(Object.keys(placed.fields)).toEqual([field]);
    expect(placed.message).toBeNull();
  });

  // Each of these used to be a toast, drawn by the app root under the
  // role builder's iOS sheet: the producer saw nothing at all.
  it.each<[string, RoleSaveRefusal | null]>([
    ['no answer (offline)', null],
    ['a 400 with no issues', { status: 400, code: VALIDATION_FAILED_CODE, message: 'Bad' }],
    ['a 400 with an unknown code', { status: 400, code: 'SOMETHING_NEW', message: 'Bad' }],
    ['a 500', { status: 500, message: 'Internal' }],
    ['a 404', { status: 404, message: 'Not found' }],
  ])('%s is the form message, never silent', (_label, refusal) => {
    const placed = roleSaveFailureToFormErrors(refusal, t, false);
    expect(typeof placed.message).toBe('string');
    expect((placed.message ?? '').length).toBeGreaterThan(0);
  });

  it.each([
    [PROJECT_ERROR_CODES.RolesFrozen, 409, 'projects.role.errors.rolesFrozen'],
    [PROJECT_ERROR_CODES.ProducerNotVerified, 403, 'projects.review.errors.notVerified'],
  ])('%s has its own message', (code, status, key) => {
    expect(roleSaveFailureToFormErrors({ status, code, message: 'x' }, t, false)).toEqual({
      fields: {},
      message: key,
    });
  });

  it('says a locked call about the call on Add, about the role on Edit', () => {
    const refusal = { status: 409, code: PROJECT_ERROR_CODES.NotEditable, message: 'x' };
    expect(roleSaveFailureToFormErrors(refusal, t, false).message).toBe('projects.logistics.errors.notEditable');
    expect(roleSaveFailureToFormErrors(refusal, t, true).message).toBe('projects.role.errors.roleNotEditable');
  });

  it('says a role added after the deadline was refused, in our words only', () => {
    const add = (message: string) =>
      roleSaveFailureToFormErrors(
        { status: 409, code: PROJECT_ERROR_CODES.RoleDeadlinePassed, message },
        t,
        false,
      );
    // The server's English never reaches the screen.
    expect(add('The deadline for this project has passed. Move the deadline to add roles.')).toEqual({
      fields: {},
      message: 'projects.role.errors.deadlinePassed',
    });
    expect(add('  ')).toEqual({ fields: {}, message: 'projects.role.errors.deadlinePassed' });
  });

  it('never reads the retired PROJECT_DEADLINE_PASSED as a role deadline', () => {
    for (const isEdit of [false, true]) {
      const placed = roleSaveFailureToFormErrors(
        { status: 409, code: PROJECT_ERROR_CODES.DeadlinePassed, message: 'x' },
        t,
        isEdit,
      );
      expect(placed.message).not.toBe('projects.role.errors.deadlinePassed');
    }
  });

  it('answers the server\'s refusals in its order, each with its own words', () => {
    const add = (status: number, code?: string) =>
      roleSaveFailureToFormErrors({ status, code, message: 'x' }, t, false).message;
    // Ownership first: not found, or not theirs.
    expect(add(404)).toBe('projects.role.errors.notFound');
    expect(add(403)).toBe('projects.role.errors.refused');
    // Then a call that takes no roles (closed, in review, rejected, frozen draft).
    expect(add(409, PROJECT_ERROR_CODES.NotEditable)).toBe('projects.logistics.errors.notEditable');
    // Then the deadline. None of them mentions review.
    expect(add(409, PROJECT_ERROR_CODES.RoleDeadlinePassed)).toBe('projects.role.errors.deadlinePassed');
  });

  it('keeps an edit refused with the role-deadline code on the old path', () => {
    const placed = roleSaveFailureToFormErrors(
      { status: 409, code: PROJECT_ERROR_CODES.RoleDeadlinePassed, message: 'x' },
      t,
      true,
    );
    expect(placed.message).not.toBe('projects.role.errors.deadlinePassed');
  });

  it('says "try again" only where retrying can work', () => {
    const say = (refusal: RoleSaveRefusal | null) => roleSaveFailureToFormErrors(refusal, t, false).message;
    expect(say(null)).toBe('projects.role.errors.saveCreate');
    expect(say({ status: 503, message: 'x' })).toBe('projects.role.errors.saveCreate');
    expect(say({ status: 429, message: 'x' })).toBe('projects.role.errors.saveCreate');
    expect(say({ status: 408, message: 'x' })).toBe('projects.role.errors.saveCreate');
    expect(say({ status: 400, code: 'SOMETHING_NEW', message: 'x' })).toBe('projects.role.errors.refused');
    expect(say({ status: 403, code: 'SOMETHING_NEW', message: 'x' })).toBe('projects.role.errors.refused');
  });

  it('marks the range box a merged-row 409 is about', () => {
    const placed = roleSaveFailureToFormErrors(
      { status: 409, message: 'heightMaxCm must be on or after heightMinCm' },
      t,
      true,
    );
    expect(placed.fields).toEqual({ heightMax: 'validation.heightMaxCm.afterMin' });
  });

  it('says the 18+ floor under the minimum age', () => {
    const placed = roleSaveFailureToFormErrors(
      { status: 400, code: 'ROLE_AGE_BELOW_ADULT', message: 'too young' },
      t,
      false,
    );
    expect(placed.fields).toEqual({ ageMin: 'projects.role.errors.adultAgeFloor' });
  });
});

// B7: the guardian switch on, a role for guardian-managed minors (KID).
describe('roles for guardian-managed minors', () => {
  const kid = (overrides: Partial<RoleFormState> = {}) =>
    filledRole({ ageGroup: 'KID', ageMin: '8', ageMax: '12', ...overrides });

  it('sends KID with the switch on, and its body passes the schema both ways', () => {
    const check = checkRoleForm(kid(), t, true);
    expect(check.ok && check.patch.ageGroup).toBe('KID');
    if (!check.ok) return;
    expect(roleCreateBody(check.patch, t).ok).toBe(true);
    expect(roleUpdateBody(check.patch, t).ok).toBe(true);
  });

  it('needs an upper age, and both ages 17 or under', () => {
    const noMax = checkRoleForm(kid({ ageMax: '' }), t, true);
    expect(!noMax.ok && noMax.errors).toEqual({ ageMax: 'projects.role.errors.kidAgeRange' });
    const tooOld = checkRoleForm(kid({ ageMin: '18', ageMax: '19' }), t, true);
    expect(!tooOld.ok && tooOld.errors).toEqual({
      ageMin: 'projects.role.errors.kidAgeRange',
      ageMax: 'projects.role.errors.kidAgeRange',
    });
    expect(checkRoleForm(kid({ ageMin: '', ageMax: '17' }), t, true).ok).toBe(true);
  });

  it('keeps the adult floor for a role for adults', () => {
    const adult = checkRoleForm(filledRole({ ageGroup: 'ADULT', ageMin: '16' }), t, true);
    expect(!adult.ok && adult.errors.ageMin).toBe('projects.role.errors.adultAgeFloor');
  });

  it('places 400 ROLE_KID_AGE_RANGE under the age the server names', () => {
    const at = (field?: string) =>
      roleSaveFailureToFormErrors(
        { status: 400, code: 'ROLE_KID_AGE_RANGE', message: 'kid range', params: field ? { field } : undefined },
        t,
        false,
      );
    expect(at('ageMin')).toEqual({ fields: { ageMin: 'projects.role.errors.kidAgeRange' }, message: null });
    expect(at('ageMax')).toEqual({ fields: { ageMax: 'projects.role.errors.kidAgeRange' }, message: null });
    expect(at()).toEqual({ fields: { ageMax: 'projects.role.errors.kidAgeRange' }, message: null });
  });

  it('starts a new role for adults', () => {
    expect(makeInitialRoleForm().ageGroup).toBe('ADULT');
  });
});

describe('a role for minors from an unverified producer', () => {
  const refusal = { status: 403, code: 'PRODUCER_NOT_VERIFIED', message: 'not verified' };

  it('says calmly that roles for minors need a verified account', () => {
    expect(roleSaveNeedsVerification(refusal, true)).toBe(true);
    expect(roleSaveFailureToFormErrors(refusal, t, false, true)).toEqual({
      fields: {},
      message: 'projects.role.errors.kidNotVerified',
    });
  });

  it('keeps the line it had before for any other role', () => {
    expect(roleSaveNeedsVerification(refusal, false)).toBe(false);
    expect(roleSaveFailureToFormErrors(refusal, t, false)).toEqual({
      fields: {},
      message: 'projects.review.errors.notVerified',
    });
  });
});
