import {
  isRoleAgeBelowAdult,
  ROLE_ERROR_CODES,
  roleRangeConflictField,
  roleSaveErrorKind,
} from './role-error-codes';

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

describe('isRoleAgeBelowAdult', () => {
  it('reads the domain error code', () => {
    expect(isRoleAgeBelowAdult({ status: 400, code: ROLE_ERROR_CODES.AgeBelowAdult })).toBe(true);
  });

  it('reads a coded issue inside a validation failure', () => {
    expect(
      isRoleAgeBelowAdult({
        status: 400,
        code: 'VALIDATION_FAILED',
        params: {
          issues: [
            { code: 'custom', path: ['ageMin'], message: 'x', params: { appCode: ROLE_ERROR_CODES.AgeBelowAdult } },
          ],
        },
      }),
    ).toBe(true);
  });

  it('ignores other failures', () => {
    expect(isRoleAgeBelowAdult({ status: 400, code: 'VALIDATION_FAILED', params: { issues: [] } })).toBe(false);
    expect(isRoleAgeBelowAdult({ status: 409, code: ROLE_ERROR_CODES.NotEditable })).toBe(false);
    expect(isRoleAgeBelowAdult({ status: 400 })).toBe(false);
  });
});

describe('roleRangeConflictField', () => {
  it('names the max side of the range a merged-row 409 is about', () => {
    expect(roleRangeConflictField('ageMax must be on or after ageMin')).toBe('ageMax');
    expect(roleRangeConflictField('heightMaxCm must be on or after heightMinCm')).toBe('heightMaxCm');
    expect(roleRangeConflictField('weightMaxKg must be on or after weightMinKg')).toBe('weightMaxKg');
  });

  it('is null for anything else', () => {
    expect(roleRangeConflictField('payAmountEgp must be cleared when payStatus is not PAID')).toBeNull();
    expect(roleRangeConflictField(undefined)).toBeNull();
  });
});
