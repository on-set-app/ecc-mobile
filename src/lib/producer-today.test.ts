import type { ApplicationView } from '../shared/dto/application';
import type { BookingView } from '../shared/dto/booking';
import type { ProjectStats } from '../shared/dto/project';

import {
  newApplicantsRow,
  pendingOfferCount,
  pickApplicantFaces,
} from './producer-today';

function stats(projectId: string, newCount: number): ProjectStats {
  return {
    projectId,
    submitted: 0,
    shortlisted: 0,
    booked: 0,
    rejected: 0,
    newCount,
    roles: [],
  };
}

const LIVE = new Set(['a', 'b', 'c']);

describe('newApplicantsRow', () => {
  it('opens on the live project with the most new applicants and shows its count', () => {
    expect(
      newApplicantsRow([stats('a', 2), stats('b', 6), stats('closed', 9)], LIVE),
    ).toEqual({ projectId: 'b', count: 6 });
  });
  it('is null when no live project has new applicants', () => {
    expect(newApplicantsRow([stats('a', 0), stats('closed', 4)], LIVE)).toBeNull();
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
