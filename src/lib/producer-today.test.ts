import type { ApplicationView } from '../shared/dto/application';
import type { BookingRolePreview, BookingView } from '../shared/dto/booking';
import type { ProjectStats, ProjectView, RoleStats } from '../shared/dto/project';

import {
  bookingNeed,
  buildNeedsYou,
  facesStack,
  newApplicantsNeed,
  nextShootDay,
  NeedsYouKinds,
  offersNeed,
  pickApplicantFaces,
  sentDayIsThisWeek,
  shootBounds,
  SHOOT_SOON_DAYS,
  type ApplicantFace,
} from './producer-today';

function role(roleId: string, newCount: number, title = `Role ${roleId}`): RoleStats {
  return { roleId, title, submitted: 0, shortlisted: 0, booked: 0, rejected: 0, newCount };
}

function stats(projectId: string, roles: RoleStats[]): ProjectStats {
  return {
    projectId,
    submitted: 0,
    shortlisted: 0,
    booked: 0,
    rejected: 0,
    newCount: roles.reduce((n, r) => n + r.newCount, 0),
    roles,
  };
}

function project(id: string, status: ProjectView['status'] = 'PUBLISHED'): ProjectView {
  return { id, status, title: `Project ${id}` } as ProjectView;
}

const RANGE_ROLE: Omit<BookingRolePreview, 'shootStart' | 'shootEnd'> = {
  id: 'r1',
  title: 'Lead',
  projectId: 'p1',
  projectTitle: 'Summer juice ad',
  category: 'ACTOR',
  city: 'Giza',
  governorate: 'GIZA',
  addressLine: null,
  lat: null,
  lng: null,
  shootMode: 'RANGE',
  shootDays: [],
};

function booking(
  id: string,
  status: BookingView['status'],
  overrides: {
    roleId?: string;
    projectId?: string;
    issuedAt?: string;
    start?: string | null;
    end?: string | null;
    days?: string[];
  } = {},
): BookingView {
  const roleId = overrides.roleId ?? 'r1';
  return {
    id,
    applicationId: `app-${id}`,
    roleId,
    talentId: `t-${id}`,
    producerId: 'me',
    status,
    issuedAt: overrides.issuedAt ?? '2026-12-15T10:00:00.000Z',
    role: {
      ...RANGE_ROLE,
      id: roleId,
      projectId: overrides.projectId ?? 'p1',
      shootMode: overrides.days ? 'DAYS' : 'RANGE',
      shootDays: overrides.days ?? [],
      shootStart: overrides.start === undefined ? '2026-12-20T00:00:00.000Z' : overrides.start,
      shootEnd: overrides.end === undefined ? '2026-12-21T00:00:00.000Z' : overrides.end,
    },
    talent: { id: `t-${id}`, displayName: `Talent ${id}`, primaryPhotoUrl: null, city: 'Cairo', governorate: 'CAIRO' },
  } as BookingView;
}

describe('newApplicantsNeed', () => {
  it('picks the role with the most unseen applicants on a live project', () => {
    const need = newApplicantsNeed(
      [project('a'), project('b'), project('closed', 'CLOSED')],
      [
        stats('a', [role('a1', 2), role('a2', 7, 'Lead')]),
        stats('b', [role('b1', 5)]),
        stats('closed', [role('c1', 40)]),
      ],
    );
    expect(need).toEqual({
      kind: NeedsYouKinds.Applicants,
      projectId: 'a',
      projectTitle: 'Project a',
      roleId: 'a2',
      roleTitle: 'Lead',
      count: 7,
    });
  });

  it('keeps the first role on a tie', () => {
    const need = newApplicantsNeed([project('a')], [stats('a', [role('x', 3), role('y', 3)])]);
    expect(need?.roleId).toBe('x');
  });

  it('is null when no live role has new applicants', () => {
    expect(newApplicantsNeed([project('a')], [stats('a', [role('a1', 0)])])).toBeNull();
    expect(newApplicantsNeed([project('d', 'DRAFT')], [stats('d', [role('d1', 4)])])).toBeNull();
  });
});

describe('offersNeed', () => {
  it('counts the ISSUED offers of the project with the most, with their sent days', () => {
    const need = offersNeed([
      booking('1', 'ISSUED', { issuedAt: '2026-12-16T10:00:00.000Z' }),
      booking('2', 'ISSUED', { issuedAt: '2026-12-15T10:00:00.000Z' }),
      booking('3', 'ISSUED', { issuedAt: '2026-12-15T12:00:00.000Z' }),
      booking('4', 'ACCEPTED'),
      booking('5', 'ISSUED', { projectId: 'p2' }),
    ]);
    expect(need).toEqual({
      kind: NeedsYouKinds.Offers,
      projectId: 'p1',
      projectTitle: 'Summer juice ad',
      roleId: 'r1',
      count: 3,
      sentDays: ['2026-12-15', '2026-12-16'],
    });
  });

  it('opens on all roles when the offers sit on several', () => {
    const need = offersNeed([booking('1', 'ISSUED'), booking('2', 'ISSUED', { roleId: 'r2' })]);
    expect(need?.roleId).toBeNull();
    expect(need?.count).toBe(2);
  });

  it('is null without an offer out', () => {
    expect(offersNeed([booking('1', 'ACCEPTED'), booking('2', 'DECLINED')])).toBeNull();
  });
});

describe('sentDayIsThisWeek', () => {
  it('writes the last six days as weekdays and older ones as dates', () => {
    expect(sentDayIsThisWeek('2026-12-18', '2026-12-18')).toBe(true);
    expect(sentDayIsThisWeek('2026-12-12', '2026-12-18')).toBe(true);
    expect(sentDayIsThisWeek('2026-12-11', '2026-12-18')).toBe(false);
  });
});

describe('shootBounds and nextShootDay', () => {
  const range = { shootMode: 'RANGE' as const, shootDays: [], shootStart: '2026-12-20T00:00:00.000Z', shootEnd: '2026-12-22T00:00:00.000Z' };
  const days = { shootMode: 'DAYS' as const, shootDays: ['2026-12-25', '2026-12-19'], shootStart: null, shootEnd: null };

  it('reads a range and a list of days', () => {
    expect(shootBounds(range)).toEqual({ first: '2026-12-20', last: '2026-12-22' });
    expect(shootBounds(days)).toEqual({ first: '2026-12-19', last: '2026-12-25' });
    expect(shootBounds({ ...range, shootStart: null })).toBeNull();
  });

  it('finds the next shoot day from today', () => {
    expect(nextShootDay(range, '2026-12-18')).toBe('2026-12-20');
    expect(nextShootDay(range, '2026-12-21')).toBe('2026-12-21');
    expect(nextShootDay(range, '2026-12-23')).toBeNull();
    expect(nextShootDay(days, '2026-12-20')).toBe('2026-12-25');
  });
});

describe('bookingNeed', () => {
  const TODAY = '2026-12-18';

  it('names the soonest accepted shoot within a week', () => {
    const need = bookingNeed(
      [
        booking('far', 'ACCEPTED', { start: '2026-12-24T00:00:00.000Z', end: null }),
        booking('soon', 'ACCEPTED', { start: '2026-12-19T00:00:00.000Z', end: '2026-12-20T00:00:00.000Z' }),
        booking('offer', 'ISSUED', { start: '2026-12-18T00:00:00.000Z', end: null }),
      ],
      TODAY,
    );
    expect(need).toMatchObject({
      kind: NeedsYouKinds.Shoot,
      bookingId: 'soon',
      day: '2026-12-19',
      daysAway: 1,
      talentName: 'Talent soon',
      roleTitle: 'Lead',
      city: 'Giza',
    });
  });

  it('leaves out shoots further than a week away', () => {
    const start = `2026-12-${18 + SHOOT_SOON_DAYS + 1}T00:00:00.000Z`;
    expect(bookingNeed([booking('1', 'ACCEPTED', { start, end: null })], TODAY)).toBeNull();
  });

  it('puts bookings to mark complete first, oldest first', () => {
    const need = bookingNeed(
      [
        booking('soon', 'ACCEPTED', { start: '2026-12-19T00:00:00.000Z', end: null }),
        booking('done2', 'ACCEPTED', { start: '2026-12-10T00:00:00.000Z', end: '2026-12-16T00:00:00.000Z' }),
        booking('done1', 'ACCEPTED', { days: ['2026-12-12'] }),
      ],
      TODAY,
    );
    expect(need).toMatchObject({
      kind: NeedsYouKinds.Complete,
      count: 2,
      first: { bookingId: 'done1' },
      projectId: 'p1',
      roleId: 'r1',
    });
  });

  it('opens no single project when the bookings to complete spread', () => {
    const need = bookingNeed(
      [
        booking('a', 'ACCEPTED', { start: '2026-12-10T00:00:00.000Z', end: null }),
        booking('b', 'ACCEPTED', { projectId: 'p2', start: '2026-12-11T00:00:00.000Z', end: null }),
      ],
      TODAY,
    );
    expect(need).toMatchObject({ kind: NeedsYouKinds.Complete, projectId: null, roleId: null });
  });

  it('ignores bookings without shoot dates', () => {
    expect(bookingNeed([booking('1', 'ACCEPTED', { start: null, end: null })], TODAY)).toBeNull();
  });
});

describe('buildNeedsYou', () => {
  it('keeps the fixed order and drops rows that are null', () => {
    const offers = offersNeed([booking('1', 'ISSUED')]);
    const applicants = newApplicantsNeed([project('a')], [stats('a', [role('a1', 2)])]);
    const rows = buildNeedsYou({ applicants, offers, booking: null });
    expect(rows.map((r) => r.kind)).toEqual([NeedsYouKinds.Applicants, NeedsYouKinds.Offers]);
  });

  it('is empty when nothing waits, so the group is not drawn', () => {
    expect(buildNeedsYou({ applicants: null, offers: null, booking: null })).toEqual([]);
  });
});

describe('pickApplicantFaces', () => {
  const app = (talentId: string | null, producerSeenAt?: string | null) =>
    ({
      talent: talentId
        ? { id: talentId, displayName: `T ${talentId}`, primaryPhotoUrl: null }
        : null,
      producerSeenAt,
    }) as unknown as ApplicationView;

  it('uses unseen applicants when the server says which are unseen', () => {
    const pick = pickApplicantFaces([
      app('x', '2026-12-01T00:00:00.000Z'),
      app('y', null),
      app('y', null),
      app('z', null),
    ]);
    expect(pick.unseen).toBe(true);
    expect(pick.faces.map((f) => f.id)).toEqual(['y', 'z']);
  });

  it('falls back to the latest applicants without a seen signal, capped', () => {
    const pick = pickApplicantFaces([app('x'), app(null), app('y'), app('z'), app('w')]);
    expect(pick.unseen).toBe(false);
    expect(pick.faces.map((f) => f.id)).toEqual(['x', 'y', 'z']);
    expect(pick.faces[0]).toEqual({ id: 'x', name: 'T x', photoUrl: null });
  });
});

describe('facesStack', () => {
  const face = (id: string): ApplicantFace => ({ id, name: id, photoUrl: null });
  const three = [face('a'), face('b'), face('c')];

  it('shows two faces and "+N" when more wait than fit (SA, MK, +10)', () => {
    expect(facesStack(three, 12)).toEqual({ faces: [face('a'), face('b')], more: 10 });
  });

  it('shows every face when they are all the applicants', () => {
    expect(facesStack(three, 3)).toEqual({ faces: three, more: 0 });
    expect(facesStack([face('a')], 1)).toEqual({ faces: [face('a')], more: 0 });
  });

  it('counts the applicants without a face in "+N"', () => {
    expect(facesStack([face('a')], 2)).toEqual({ faces: [face('a')], more: 1 });
  });

  it('draws nothing without faces', () => {
    expect(facesStack([], 5)).toEqual({ faces: [], more: 0 });
  });
});
