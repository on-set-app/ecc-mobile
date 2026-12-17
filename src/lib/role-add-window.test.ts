import { PROJECT_ERROR_CODES } from './project-error-codes';
import { ROLE_ADD_DEADLINE_PASSED_CODES, roleAddingClosed } from './role-add-window';

// December: Cairo is UTC+2, so Cairo midnight starting 18 Dec is 22:00Z on 17 Dec.
const DEADLINE = '2026-12-17T10:00:00.000Z';

describe('roleAddingClosed', () => {
  it.each([null, undefined, '', 'not a date'])('stays open with no readable deadline (%p)', (deadline) => {
    expect(roleAddingClosed(deadline, new Date('2030-01-01T00:00:00.000Z'))).toBe(false);
  });

  it('stays open before the deadline day', () => {
    expect(roleAddingClosed(DEADLINE, new Date('2026-12-16T12:00:00.000Z'))).toBe(false);
  });

  it('stays open through the whole deadline day in Cairo, after the deadline instant', () => {
    expect(roleAddingClosed(DEADLINE, new Date('2026-12-17T10:00:01.000Z'))).toBe(false);
    // 23:59 in Cairo.
    expect(roleAddingClosed(DEADLINE, new Date('2026-12-17T21:59:59.000Z'))).toBe(false);
  });

  it('closes at Cairo midnight after the deadline day', () => {
    expect(roleAddingClosed(DEADLINE, new Date('2026-12-17T22:00:00.000Z'))).toBe(true);
    expect(roleAddingClosed(DEADLINE, new Date('2027-02-01T09:00:00.000Z'))).toBe(true);
  });

  it('reads a deadline stored as Cairo midnight as that Cairo day', () => {
    const cairoMidnight = '2026-12-16T22:00:00.000Z'; // 17 Dec, 00:00 Cairo
    expect(roleAddingClosed(cairoMidnight, new Date('2026-12-17T21:00:00.000Z'))).toBe(false);
    expect(roleAddingClosed(cairoMidnight, new Date('2026-12-17T22:00:00.000Z'))).toBe(true);
  });

  it('uses Cairo summer time (UTC+3) too', () => {
    const summer = '2026-07-10T09:00:00.000Z';
    expect(roleAddingClosed(summer, new Date('2026-07-10T20:59:59.000Z'))).toBe(false);
    expect(roleAddingClosed(summer, new Date('2026-07-10T21:00:00.000Z'))).toBe(true);
  });

  it('knows the deadline refusal codes', () => {
    expect(ROLE_ADD_DEADLINE_PASSED_CODES).toEqual([
      PROJECT_ERROR_CODES.DeadlinePassed,
      PROJECT_ERROR_CODES.ApplyDeadlinePast,
    ]);
  });
});
