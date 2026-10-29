import { ROLE_ERROR_CODES, roleSaveErrorKind } from './role-error-codes';

describe('roleSaveErrorKind', () => {
  it('names a state refusal as notEditable', () => {
    expect(
      roleSaveErrorKind({
        status: 409,
        code: ROLE_ERROR_CODES.NotEditable,
        message: 'Role not editable while project is pending_review',
      }),
    ).toBe('notEditable');
    expect(
      roleSaveErrorKind({
        status: 409,
        code: ROLE_ERROR_CODES.NotEditable,
        message: 'Role not editable — the project changed state while saving',
      }),
    ).toBe('notEditable');
  });

  it('keeps merged-invariant failures as crossState', () => {
    expect(
      roleSaveErrorKind({
        status: 409,
        code: ROLE_ERROR_CODES.NotEditable,
        message: 'ageMax must be on or after ageMin',
      }),
    ).toBe('crossState');
  });

  it('treats any other 409 as crossState', () => {
    expect(roleSaveErrorKind({ status: 409, code: 'OTHER', message: 'x' })).toBe('crossState');
  });

  it('returns null for everything else', () => {
    expect(roleSaveErrorKind({ status: 400, code: 'VALIDATION', message: 'x' })).toBeNull();
  });
});
