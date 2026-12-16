import type { ApplicationView } from '../shared/dto/application';
import type { BookingView } from '../shared/dto/booking';
import type { ProjectStats, RoleStats } from '../shared/dto/project';

import {
  applicantFaces,
  isProducerTodayEmpty,
  pendingOfferCount,
  producerTodayCounts,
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

describe('producerTodayCounts', () => {
  it('sums new applicants and tapes and finds the busiest project for each', () => {
    const counts = producerTodayCounts([
      stats('a', 2, [1, 0]),
      stats('b', 6, [0]),
      stats('c', 0, [4, 3]),
    ]);
    expect(counts).toEqual({
      newApplicants: 8,
      newApplicantsProjectId: 'b',
      tapesToReview: 8,
      tapesProjectId: 'c',
    });
  });

  it('is all zero with no project to open when nothing is waiting', () => {
    expect(producerTodayCounts([stats('a', 0, [0])])).toEqual({
      newApplicants: 0,
      newApplicantsProjectId: null,
      tapesToReview: 0,
      tapesProjectId: null,
    });
    expect(producerTodayCounts([]).newApplicants).toBe(0);
  });
});

describe('pendingOfferCount', () => {
  it('counts only offers still waiting on talent', () => {
    const b = (status: BookingView['status']) => ({ status }) as BookingView;
    expect(pendingOfferCount([b('ISSUED'), b('ACCEPTED'), b('ISSUED'), b('DECLINED')])).toBe(2);
  });
});

describe('applicantFaces', () => {
  const app = (id: string, talentId: string | null) =>
    ({
      id,
      talent: talentId
        ? { id: talentId, displayName: `T ${talentId}`, primaryPhotoUrl: null }
        : null,
    }) as unknown as ApplicationView;

  it('keeps distinct talents in order, up to the cap', () => {
    const faces = applicantFaces([
      app('1', 'x'),
      app('2', null),
      app('3', 'x'),
      app('4', 'y'),
      app('5', 'z'),
      app('6', 'w'),
    ]);
    expect(faces.map((f) => f.id)).toEqual(['x', 'y', 'z']);
    expect(faces[0]).toEqual({ id: 'x', name: 'T x', photoUrl: null });
  });
});

describe('isProducerTodayEmpty', () => {
  const zero = {
    newApplicants: 0,
    newApplicantsProjectId: null,
    tapesToReview: 0,
    tapesProjectId: null,
  };
  it('is true only when every row is zero', () => {
    expect(isProducerTodayEmpty(zero, 0)).toBe(true);
    expect(isProducerTodayEmpty(zero, 1)).toBe(false);
    expect(isProducerTodayEmpty({ ...zero, tapesToReview: 1 }, 0)).toBe(false);
  });
});
