import type { ApplicationView } from '../shared/dto/application';
import type { BookingView } from '../shared/dto/booking';
import type { ProjectStats, RoleStats } from '../shared/dto/project';

import {
  newApplicantsRow,
  pendingOfferCount,
  pickApplicantFaces,
  tapeCandidateProjects,
  tapesToReviewRow,
} from './producer-today';

function roleStats(withTape: number): RoleStats {
  return {
    roleId: 'r',
    title: 'Role',
    submitted: 0,
    shortlisted: 0,
    booked: 0,
    rejected: 0,
    newCount: 0,
    withTape,
  };
}

function stats(projectId: string, newCount: number, tapes: number[]): ProjectStats {
  return {
    projectId,
    submitted: 0,
    shortlisted: 0,
    booked: 0,
    rejected: 0,
    newCount,
    roles: tapes.map(roleStats),
  };
}

const LIVE = new Set(['a', 'b', 'c']);

describe('newApplicantsRow', () => {
  it('opens on the live project with the most new applicants and shows its count', () => {
    expect(
      newApplicantsRow([stats('a', 2, []), stats('b', 6, []), stats('closed', 9, [])], LIVE),
    ).toEqual({ projectId: 'b', count: 6 });
  });
  it('is null when no live project has new applicants', () => {
    expect(newApplicantsRow([stats('a', 0, []), stats('closed', 4, [])], LIVE)).toBeNull();
  });
});

describe('tapeCandidateProjects', () => {
  it('lists live projects with any tape, most first, capped', () => {
    expect(
      tapeCandidateProjects(
        [stats('a', 0, [1]), stats('b', 0, [0]), stats('c', 0, [3, 2]), stats('closed', 0, [9])],
        LIVE,
      ),
    ).toEqual(['c', 'a']);
    expect(tapeCandidateProjects([stats('a', 0, [1]), stats('c', 0, [3])], LIVE, 1)).toEqual(['c']);
  });
});

describe('tapesToReviewRow', () => {
  const app = (hasTape: boolean) => ({ hasTape }) as ApplicationView;
  it('counts To-review applications with a tape and opens the busiest folder', () => {
    expect(
      tapesToReviewRow(
        [
          { projectId: 'a', items: [app(true), app(false)], complete: true },
          { projectId: 'c', items: [app(true), app(true)], complete: true },
        ],
        true,
      ),
    ).toEqual({ count: 3, projectId: 'c', complete: true });
  });
  it('is incomplete when a folder or the project list was cut short', () => {
    expect(tapesToReviewRow([{ projectId: 'a', items: [app(true)], complete: false }], true).complete)
      .toBe(false);
    expect(tapesToReviewRow([{ projectId: 'a', items: [app(true)], complete: true }], false).complete)
      .toBe(false);
  });
  it('is zero with nowhere to open when no tape waits', () => {
    expect(tapesToReviewRow([{ projectId: 'a', items: [app(false)], complete: true }], true)).toEqual({
      count: 0,
      projectId: null,
      complete: true,
    });
  });
});

describe('pendingOfferCount', () => {
  it('counts only offers still waiting on talent', () => {
    const b = (status: BookingView['status']) => ({ status }) as BookingView;
    expect(pendingOfferCount([b('ISSUED'), b('ACCEPTED'), b('ISSUED'), b('DECLINED')])).toBe(2);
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
