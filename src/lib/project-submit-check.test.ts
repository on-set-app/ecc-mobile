import { PROJECT_ERROR_CODES } from './project-error-codes';
import {
  PROJECT_SUBMIT_BLOCKERS,
  SUBMIT_BLOCKER_COPY,
  deleteDraftErrorKey,
  hasProjectLocation,
  projectSubmitBlockers,
  submitRefusalBlocker,
} from './project-submit-check';

const ready = {
  city: 'Maadi',
  governorate: 'Cairo',
  shootStart: '2027-01-10T00:00:00.000Z',
  roles: [{ id: 'r1' }],
};

describe('hasProjectLocation', () => {
  it('needs both halves, blank counting as missing', () => {
    expect(hasProjectLocation(ready)).toBe(true);
    expect(hasProjectLocation({ city: null, governorate: 'Cairo' })).toBe(false);
    expect(hasProjectLocation({ city: 'Maadi', governorate: null })).toBe(false);
    expect(hasProjectLocation({ city: '  ', governorate: 'Cairo' })).toBe(false);
  });
});

describe('projectSubmitBlockers', () => {
  it('is empty for a project the server would accept', () => {
    expect(projectSubmitBlockers(ready)).toEqual([]);
  });

  it('names a missing location first, then dates, then roles', () => {
    expect(
      projectSubmitBlockers({ city: null, governorate: null, shootStart: null, roles: [] }),
    ).toEqual([
      PROJECT_SUBMIT_BLOCKERS.LOCATION,
      PROJECT_SUBMIT_BLOCKERS.DATES,
      PROJECT_SUBMIT_BLOCKERS.ROLES,
    ]);
  });

  it('blocks a draft with dates and roles but no location', () => {
    expect(projectSubmitBlockers({ ...ready, city: null })).toEqual([
      PROJECT_SUBMIT_BLOCKERS.LOCATION,
    ]);
  });
});

describe('submitRefusalBlocker', () => {
  it.each([
    [PROJECT_ERROR_CODES.LocationRequired, PROJECT_SUBMIT_BLOCKERS.LOCATION],
    [PROJECT_ERROR_CODES.ShootDatesRequired, PROJECT_SUBMIT_BLOCKERS.DATES],
    [PROJECT_ERROR_CODES.RequiresRole, PROJECT_SUBMIT_BLOCKERS.ROLES],
  ])('maps %s to the same blocker the client checks', (code, blocker) => {
    expect(submitRefusalBlocker({ code })).toBe(blocker);
  });

  it('is null for anything else', () => {
    expect(submitRefusalBlocker({ code: PROJECT_ERROR_CODES.ProducerNotVerified })).toBeNull();
    expect(submitRefusalBlocker({})).toBeNull();
  });

  it('words a refused location exactly like the client-side block', () => {
    expect(SUBMIT_BLOCKER_COPY[PROJECT_SUBMIT_BLOCKERS.LOCATION]).toBe(
      'projects.review.errors.missingLocation',
    );
  });
});

describe('deleteDraftErrorKey', () => {
  it('tells a live call apart from one that was ever published', () => {
    expect(deleteDraftErrorKey({ code: PROJECT_ERROR_CODES.NotEditable })).toBe(
      'projects.detail.deleteDraft.errors.notDraft',
    );
    expect(deleteDraftErrorKey({ code: PROJECT_ERROR_CODES.NotDeletable })).toBe(
      'projects.detail.deleteDraft.errors.notDeletable',
    );
  });

  it('falls back to the generic copy', () => {
    expect(deleteDraftErrorKey({ code: 'NETWORK' })).toBe(
      'projects.detail.deleteDraft.errors.generic',
    );
    expect(deleteDraftErrorKey(null)).toBe('projects.detail.deleteDraft.errors.generic');
  });
});
