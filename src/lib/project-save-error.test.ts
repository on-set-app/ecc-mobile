import {
  projectSaveErrorMessages,
  projectSaveFormErrors,
  VALIDATION_FAILED_CODE,
} from './project-save-error';
import { PROJECT_ERROR_CODES } from './project-error-codes';

const t = ((key: string, options?: { defaultValue?: string }) =>
  key.startsWith('validation.') || key.startsWith('projects.')
    ? key
    : (options?.defaultValue ?? key)) as never;

describe('projectSaveErrorMessages', () => {
  it('translates server validation issues instead of echoing them', () => {
    const lines = projectSaveErrorMessages(
      {
        code: VALIDATION_FAILED_CODE,
        params: {
          issues: [
            { code: 'custom', path: ['shootStart'], message: 'shootStart cannot be in the past' },
          ],
        },
      },
      t,
    );
    expect(lines).toEqual(['validation.shootStart.notPast']);
  });

  it('maps the known project codes', () => {
    expect(projectSaveErrorMessages({ code: PROJECT_ERROR_CODES.NotEditable }, t)).toEqual([
      'projects.logistics.errors.notEditable',
    ]);
    expect(
      projectSaveErrorMessages({ code: PROJECT_ERROR_CODES.ShootDatesRequired }, t),
    ).toEqual(['projects.review.errors.missingDates']);
    expect(
      projectSaveErrorMessages({ code: PROJECT_ERROR_CODES.LocationRequired }, t),
    ).toEqual(['projects.review.errors.missingLocation']);
  });

  it('returns null for an unknown code or a validation error without issues', () => {
    expect(projectSaveErrorMessages({ code: 'SOMETHING_ELSE' }, t)).toBeNull();
    expect(projectSaveErrorMessages({ code: VALIDATION_FAILED_CODE, params: {} }, t)).toBeNull();
  });
});

describe('projectSaveErrorMessages — projects slice codes', () => {
  it('names the past field from params', () => {
    expect(
      projectSaveErrorMessages(
        { code: PROJECT_ERROR_CODES.DateInPast, params: { field: 'applyDeadline' } },
        t,
      ),
    ).toEqual(['validation.applyDeadline.notPast']);
    expect(projectSaveErrorMessages({ code: PROJECT_ERROR_CODES.DateInPast }, t)).toEqual([
      'validation.generic.notPast',
    ]);
  });

  it('maps an invalid city and a missing cover upload', () => {
    expect(projectSaveErrorMessages({ code: PROJECT_ERROR_CODES.CityInvalid }, t)).toEqual([
      'projects.logistics.errors.location',
    ]);
    expect(
      projectSaveErrorMessages({ code: PROJECT_ERROR_CODES.MediaUploadMissing }, t),
    ).toEqual(['projects.cover.uploadFailed']);
  });
});

describe('projectSaveFormErrors', () => {
  const options = {
    fields: ['shootDates', 'applyDeadline', 'location'] as const,
    aliases: { shootStart: 'shootDates' as const },
  };

  it('puts validation issues under their fields, through aliases', () => {
    expect(
      projectSaveFormErrors(
        {
          code: VALIDATION_FAILED_CODE,
          params: {
            issues: [
              { code: 'custom', path: ['shootStart'], message: 'shootStart cannot be in the past' },
              { code: 'custom', path: ['title'], message: 'Odd' },
            ],
          },
        },
        t,
        options,
      ),
    ).toEqual({ fields: { shootDates: 'validation.shootStart.notPast' }, message: 'Odd' });
  });

  it('puts a known code under the field the form has, else as the form message', () => {
    expect(projectSaveFormErrors({ code: PROJECT_ERROR_CODES.CityInvalid }, t, options)).toEqual({
      fields: { location: 'projects.logistics.errors.location' },
      message: null,
    });
    expect(
      projectSaveFormErrors({ code: PROJECT_ERROR_CODES.CityInvalid }, t, { fields: ['title'] }),
    ).toEqual({ fields: {}, message: 'projects.logistics.errors.location' });
    expect(projectSaveFormErrors({ code: PROJECT_ERROR_CODES.NotEditable }, t, options)).toEqual({
      fields: {},
      message: 'projects.logistics.errors.notEditable',
    });
  });

  it('returns null for an unknown refusal (the caller toasts a failure)', () => {
    expect(projectSaveFormErrors({ code: 'SOMETHING_ELSE' }, t, options)).toBeNull();
  });
});
