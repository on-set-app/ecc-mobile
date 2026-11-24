import { projectSaveErrorMessages, VALIDATION_FAILED_CODE } from './project-save-error';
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
