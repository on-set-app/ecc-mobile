import { PROJECT_ERROR_CODES } from './project-error-codes';
import {
  PROJECT_SUBMIT_BLOCKERS,
  REVIEW_SECTIONS,
  SUBMIT_BLOCKER_COPY,
  deadlineBlockerOf,
  firstBlockerSection,
  deleteDraftErrorKey,
  hasProjectLocation,
  projectSubmitBlockers,
  scheduleBlockerOf,
  submitRefusalBlocker,
} from './project-submit-check';

const ready = {
  city: 'Maadi',
  governorate: 'Cairo',
  shootStart: '2027-01-10T00:00:00.000Z',
  applyDeadline: '2027-01-05T00:00:00.000Z',
  roles: [{ id: 'r1' }],
};
// Cairo 2027-01-02 12:00 — before the deadline and the shoot.
const NOW = new Date('2027-01-02T10:00:00.000Z');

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
    expect(projectSubmitBlockers(ready, NOW)).toEqual([]);
  });

  it('names a missing location first, then dates, then the deadline, then roles', () => {
    expect(
      projectSubmitBlockers(
        { city: null, governorate: null, shootStart: null, applyDeadline: null, roles: [] },
        NOW,
      ),
    ).toEqual([
      PROJECT_SUBMIT_BLOCKERS.LOCATION,
      PROJECT_SUBMIT_BLOCKERS.DATES,
      PROJECT_SUBMIT_BLOCKERS.DEADLINE,
      PROJECT_SUBMIT_BLOCKERS.ROLES,
    ]);
  });

  it('blocks a draft with everything but a deadline', () => {
    expect(projectSubmitBlockers({ ...ready, applyDeadline: null }, NOW)).toEqual([
      PROJECT_SUBMIT_BLOCKERS.DEADLINE,
    ]);
  });

  it('blocks a deadline whose Cairo day has passed, but not one that is today', () => {
    // Cairo 2027-01-05 23:59 — still the deadline day.
    expect(projectSubmitBlockers(ready, new Date('2027-01-05T21:59:00.000Z'))).toEqual([]);
    // Cairo 2027-01-06 00:00.
    expect(projectSubmitBlockers(ready, new Date('2027-01-05T22:00:00.000Z'))).toEqual([
      PROJECT_SUBMIT_BLOCKERS.DEADLINE_PAST,
    ]);
  });

  it('blocks a deadline after the shoot-start day, but not one on it', () => {
    expect(projectSubmitBlockers({ ...ready, applyDeadline: ready.shootStart }, NOW)).toEqual([]);
    expect(
      projectSubmitBlockers({ ...ready, applyDeadline: '2027-01-11T00:00:00.000Z' }, NOW),
    ).toEqual([PROJECT_SUBMIT_BLOCKERS.DEADLINE_AFTER_SHOOT]);
  });

  it('names one deadline blocker at most, and still checks it without shoot dates', () => {
    expect(
      projectSubmitBlockers(
        { ...ready, shootStart: null, applyDeadline: '2027-01-01T00:00:00.000Z' },
        NOW,
      ),
    ).toEqual([PROJECT_SUBMIT_BLOCKERS.DATES, PROJECT_SUBMIT_BLOCKERS.DEADLINE_PAST]);
  });

  it('names the shoot dates, not the deadline, when the first shoot day has passed', () => {
    // Cairo 2027-01-12: the draft sat past its first shoot day (the 10th).
    const later = new Date('2027-01-12T10:00:00.000Z');
    // A deadline of today would otherwise read "after the first shoot day",
    // and an old one "has passed" — neither can be fixed without new dates.
    expect(projectSubmitBlockers({ ...ready, applyDeadline: '2027-01-12T00:00:00.000Z' }, later)).toEqual([
      PROJECT_SUBMIT_BLOCKERS.DATES_PASSED,
    ]);
    expect(projectSubmitBlockers(ready, later)).toEqual([PROJECT_SUBMIT_BLOCKERS.DATES_PASSED]);
    expect(projectSubmitBlockers({ ...ready, applyDeadline: null }, later)).toEqual([
      PROJECT_SUBMIT_BLOCKERS.DATES_PASSED,
    ]);
    // A shoot that starts today is fine.
    expect(projectSubmitBlockers(ready, new Date('2027-01-10T10:00:00.000Z'))).toEqual([
      PROJECT_SUBMIT_BLOCKERS.DEADLINE_PAST,
    ]);
  });

  it('shows the passed shoot day on the Dates & location row, like a deadline blocker', () => {
    expect(scheduleBlockerOf([PROJECT_SUBMIT_BLOCKERS.ROLES, PROJECT_SUBMIT_BLOCKERS.DATES_PASSED])).toBe(
      PROJECT_SUBMIT_BLOCKERS.DATES_PASSED,
    );
    expect(deadlineBlockerOf([PROJECT_SUBMIT_BLOCKERS.DATES_PASSED])).toBeNull();
    expect(SUBMIT_BLOCKER_COPY[PROJECT_SUBMIT_BLOCKERS.DATES_PASSED]).toBe(
      'projects.review.errors.datesPassed',
    );
  });

  it('blocks a draft with dates and roles but no location', () => {
    expect(projectSubmitBlockers({ ...ready, city: null }, NOW)).toEqual([
      PROJECT_SUBMIT_BLOCKERS.LOCATION,
    ]);
  });
});

describe('submitRefusalBlocker', () => {
  it.each([
    [PROJECT_ERROR_CODES.LocationRequired, PROJECT_SUBMIT_BLOCKERS.LOCATION],
    [PROJECT_ERROR_CODES.ShootDatesRequired, PROJECT_SUBMIT_BLOCKERS.DATES],
    [PROJECT_ERROR_CODES.ApplyDeadlineRequired, PROJECT_SUBMIT_BLOCKERS.DEADLINE],
    [PROJECT_ERROR_CODES.ApplyDeadlinePast, PROJECT_SUBMIT_BLOCKERS.DEADLINE_PAST],
    [PROJECT_ERROR_CODES.ApplyDeadlineAfterShoot, PROJECT_SUBMIT_BLOCKERS.DEADLINE_AFTER_SHOOT],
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

describe('deadlineBlockerOf', () => {
  it('picks the deadline blocker out of a list, whichever rule it is', () => {
    expect(
      deadlineBlockerOf([PROJECT_SUBMIT_BLOCKERS.LOCATION, PROJECT_SUBMIT_BLOCKERS.DEADLINE]),
    ).toBe(PROJECT_SUBMIT_BLOCKERS.DEADLINE);
    expect(deadlineBlockerOf([PROJECT_SUBMIT_BLOCKERS.DEADLINE_PAST])).toBe(
      PROJECT_SUBMIT_BLOCKERS.DEADLINE_PAST,
    );
    expect(deadlineBlockerOf([PROJECT_SUBMIT_BLOCKERS.DEADLINE_AFTER_SHOOT])).toBe(
      PROJECT_SUBMIT_BLOCKERS.DEADLINE_AFTER_SHOOT,
    );
  });

  it('is null when nothing is wrong with the deadline', () => {
    expect(deadlineBlockerOf([PROJECT_SUBMIT_BLOCKERS.LOCATION, PROJECT_SUBMIT_BLOCKERS.ROLES])).toBeNull();
    expect(deadlineBlockerOf([])).toBeNull();
  });
});

describe('firstBlockerSection', () => {
  it('brings Dates & location into view first, then Roles', () => {
    expect(firstBlockerSection([])).toBeNull();
    expect(firstBlockerSection([PROJECT_SUBMIT_BLOCKERS.ROLES])).toBe(REVIEW_SECTIONS.ROLES);
    expect(
      firstBlockerSection([PROJECT_SUBMIT_BLOCKERS.DATES, PROJECT_SUBMIT_BLOCKERS.ROLES]),
    ).toBe(REVIEW_SECTIONS.LOGISTICS);
  });
});
