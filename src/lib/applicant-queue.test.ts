import {
  clearApplicantQueue,
  getApplicantQueue,
  leavesFolder,
  positionOf,
  queueMatches,
  removeFromQueue,
  setApplicantQueue,
  type ApplicantQueue,
} from './applicant-queue';
import type { ApplicationFolder } from '../shared/enums';

function makeQueue(overrides: Partial<ApplicantQueue> = {}): ApplicantQueue {
  return {
    projectId: 'pr1',
    roleId: null,
    folder: 'to_review',
    ids: ['a1', 'a2', 'a3'],
    total: 3,
    ...overrides,
  };
}

beforeEach(() => {
  clearApplicantQueue();
});

describe('positionOf', () => {
  it('reports a 1-based position with both neighbours', () => {
    expect(positionOf(makeQueue(), 'a2')).toEqual({
      index: 2,
      total: 3,
      prevId: 'a1',
      nextId: 'a3',
      hasUnloaded: false,
    });
  });

  it('has no prev at the head and no next at the tail', () => {
    expect(positionOf(makeQueue(), 'a1')?.prevId).toBeNull();
    expect(positionOf(makeQueue(), 'a3')?.nextId).toBeNull();
  });

  it('returns null for an applicant who is not in the queue', () => {
    // A producer arriving from a notification is not walking a list.
    // "Applicant 1 of 24" from a queue they never opened is a fiction.
    expect(positionOf(makeQueue(), 'a-from-a-push')).toBeNull();
  });

  it('returns null when there is no queue at all', () => {
    expect(positionOf(null, 'a1')).toBeNull();
  });

  it('reports the folder total, not the loaded count', () => {
    // 20 loaded of 24 in the folder: the pager says "of 24" and stops at 20
    // rather than claiming the producer reached the end.
    const queue = makeQueue({ ids: ['a1', 'a2'], total: 24 });
    const position = positionOf(queue, 'a2');

    expect(position?.total).toBe(24);
    expect(position?.nextId).toBeNull();
    expect(position?.hasUnloaded).toBe(true);
  });

  it('never reports a total smaller than what it holds', () => {
    // If the aggregate and the list raced, "3 of 2" is the one output that
    // is obviously broken to a user.
    const queue = makeQueue({ ids: ['a1', 'a2', 'a3'], total: 2 });

    expect(positionOf(queue, 'a3')?.total).toBe(3);
  });
});

describe('removeFromQueue', () => {
  it('drops the applicant and decrements the total', () => {
    setApplicantQueue(makeQueue({ total: 24 }));
    removeFromQueue('a2');

    expect(getApplicantQueue()?.ids).toEqual(['a1', 'a3']);
    expect(getApplicantQueue()?.total).toBe(23);
  });

  it('keeps the producer walking — Next skips to what was after', () => {
    setApplicantQueue(makeQueue());
    removeFromQueue('a2');

    expect(positionOf(getApplicantQueue(), 'a1')?.nextId).toBe('a3');
  });

  it('ignores an id that is not in the queue', () => {
    setApplicantQueue(makeQueue({ total: 3 }));
    removeFromQueue('nope');

    expect(getApplicantQueue()?.ids).toEqual(['a1', 'a2', 'a3']);
    expect(getApplicantQueue()?.total).toBe(3);
  });

  it('does nothing when there is no queue', () => {
    removeFromQueue('a1');

    expect(getApplicantQueue()).toBeNull();
  });

  it('never drives the total below zero', () => {
    setApplicantQueue(makeQueue({ ids: ['a1'], total: 0 }));
    removeFromQueue('a1');

    expect(getApplicantQueue()?.total).toBe(0);
  });
});

describe('queueMatches', () => {
  it('matches the list it was built from', () => {
    expect(queueMatches(makeQueue(), 'pr1', null, 'to_review')).toBe(true);
  });

  it.each([
    ['another project', 'pr2', null, 'to_review'],
    ['another role', 'pr1', 'r1', 'to_review'],
    ['another folder', 'pr1', null, 'shortlist'],
  ] as [string, string, string | null, ApplicationFolder][])(
    'rejects a queue from %s',
    (_label, projectId, roleId, folder) => {
      expect(queueMatches(makeQueue(), projectId, roleId, folder)).toBe(false);
    },
  );

  it('rejects a missing queue', () => {
    expect(queueMatches(null, 'pr1', null, 'to_review')).toBe(false);
  });
});

describe('leavesFolder', () => {
  it('knows shortlisting moves someone out of To review', () => {
    expect(leavesFolder('to_review', 'SHORTLISTED')).toBe(true);
  });

  it('knows unshortlisting moves someone out of Shortlist', () => {
    expect(leavesFolder('shortlist', 'SUBMITTED')).toBe(true);
  });

  it('keeps someone whose status still belongs to the folder', () => {
    expect(leavesFolder('to_review', 'SUBMITTED')).toBe(false);
    expect(leavesFolder('shortlist', 'SHORTLISTED')).toBe(false);
    expect(leavesFolder('booked', 'BOOKED')).toBe(false);
  });

  it('treats No as one bucket holding rejected AND withdrawn', () => {
    // Rejecting someone already in No must not drop them from the queue the
    // producer is walking — they never left it.
    expect(leavesFolder('no', 'REJECTED')).toBe(false);
    expect(leavesFolder('no', 'WITHDRAWN')).toBe(false);
  });

  it('moves a rejection out of every folder that is not No', () => {
    expect(leavesFolder('to_review', 'REJECTED')).toBe(true);
    expect(leavesFolder('shortlist', 'REJECTED')).toBe(true);
  });
});
