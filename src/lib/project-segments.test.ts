import {
  DEFAULT_PROJECT_SEGMENT,
  parseProjectSegment,
  partitionProjects,
  segmentOf,
  requestProjectShelf,
  SHELF_AFTER,
  takeProjectShelf,
} from './project-segments';
import type { ProjectView } from '../shared/dto/project';
import { ProjectStatusValues, type ProjectStatus } from '../shared/enums';

function makeProject(overrides: Partial<ProjectView> = {}): ProjectView {
  return {
    id: 'pr1',
    producerId: 'p1',
    title: 'تجربة أداء',
    type: 'FILM',
    description: 'وصف',
    city: 'Cairo',
    governorate: 'Cairo',
    addressLine: null,
    shootStart: null,
    shootEnd: null,
    applyDeadline: null,
    status: 'PUBLISHED',
    rolesFrozen: false,
    moderatedAt: null,
    moderatedBy: null,
    closedAt: null,
    rejectionReason: null,
    roles: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  } as ProjectView;
}

describe('segmentOf', () => {
  it('puts PUBLISHED on Live and CLOSED on Finished', () => {
    expect(segmentOf('PUBLISHED')).toBe('live');
    expect(segmentOf('CLOSED')).toBe('finished');
  });

  it('puts everything the producer still has to act on under Drafts', () => {
    expect(segmentOf('DRAFT')).toBe('drafts');
    expect(segmentOf('PENDING_REVIEW')).toBe('drafts');
    expect(segmentOf('REJECTED')).toBe('drafts');
  });

  it('assigns every known status to some segment', () => {
    // A status with no shelf is a project that vanishes from the producer's
    // dashboard — the failure mode this test exists to prevent.
    for (const status of ProjectStatusValues) {
      expect(['live', 'drafts', 'finished']).toContain(segmentOf(status));
    }
  });

  it('shelves an unknown status under Drafts rather than dropping it', () => {
    expect(segmentOf('ARCHIVED' as ProjectStatus)).toBe('drafts');
  });
});

describe('partitionProjects', () => {
  it('splits into the three shelves', () => {
    const result = partitionProjects([
      makeProject({ id: 'a', status: 'PUBLISHED' }),
      makeProject({ id: 'b', status: 'DRAFT' }),
      makeProject({ id: 'c', status: 'CLOSED' }),
      makeProject({ id: 'd', status: 'REJECTED' }),
    ]);

    expect(result.live.map((p) => p.id)).toEqual(['a']);
    expect(result.drafts.map((p) => p.id)).toEqual(['b', 'd']);
    expect(result.finished.map((p) => p.id)).toEqual(['c']);
  });

  it('preserves the server order within Live and Drafts', () => {
    const result = partitionProjects([
      makeProject({ id: 'newest', status: 'PUBLISHED', createdAt: '2026-06-01T00:00:00.000Z' }),
      makeProject({ id: 'oldest', status: 'PUBLISHED', createdAt: '2026-01-01T00:00:00.000Z' }),
    ]);

    expect(result.live.map((p) => p.id)).toEqual(['newest', 'oldest']);
  });

  it('sorts Finished by when work ended, not when the project was drafted', () => {
    const result = partitionProjects([
      makeProject({
        id: 'drafted-first-wrapped-last',
        status: 'CLOSED',
        createdAt: '2026-01-01T00:00:00.000Z',
        closedAt: '2026-06-01T00:00:00.000Z',
      }),
      makeProject({
        id: 'drafted-last-wrapped-first',
        status: 'CLOSED',
        createdAt: '2026-05-01T00:00:00.000Z',
        closedAt: '2026-05-15T00:00:00.000Z',
      }),
    ]);

    expect(result.finished.map((p) => p.id)).toEqual([
      'drafted-first-wrapped-last',
      'drafted-last-wrapped-first',
    ]);
  });

  it('falls back to createdAt for CLOSED rows that predate closedAt', () => {
    const result = partitionProjects([
      makeProject({ id: 'legacy', status: 'CLOSED', createdAt: '2026-07-01T00:00:00.000Z' }),
      makeProject({
        id: 'recent',
        status: 'CLOSED',
        createdAt: '2026-02-01T00:00:00.000Z',
        closedAt: '2026-03-01T00:00:00.000Z',
      }),
    ]);

    // The legacy row is not exiled to the bottom — it sorts on its own date.
    expect(result.finished.map((p) => p.id)).toEqual(['legacy', 'recent']);
  });

  it('returns three empty shelves for an empty list', () => {
    expect(partitionProjects([])).toEqual({ live: [], drafts: [], finished: [] });
  });
});

describe('parseProjectSegment', () => {
  it('reads a shelf name from a route param', () => {
    expect(parseProjectSegment('drafts')).toBe('drafts');
    expect(parseProjectSegment('finished')).toBe('finished');
    expect(parseProjectSegment('live')).toBe('live');
  });

  it('ignores anything else', () => {
    expect(parseProjectSegment(undefined)).toBeNull();
    expect(parseProjectSegment('archived')).toBeNull();
    expect(parseProjectSegment(['drafts'])).toBeNull();
  });
});

describe('DEFAULT_PROJECT_SEGMENT', () => {
  it('opens on Live — the shelf a producer checks between shoots', () => {
    expect(DEFAULT_PROJECT_SEGMENT).toBe('live');
  });
});

describe('the shelf a project page action lands on', () => {
  afterEach(() => {
    takeProjectShelf();
  });

  it.each([
    ['finish', 'finished'],
    ['archive', 'drafts'],
    ['deleteDraft', 'drafts'],
  ] as const)('%s opens %s', (action, shelf) => {
    expect(SHELF_AFTER[action]).toBe(shelf);
    requestProjectShelf(SHELF_AFTER[action]);
    expect(takeProjectShelf()).toBe(shelf);
  });

  it('is taken once, so the next visit keeps the producer\u2019s pick', () => {
    requestProjectShelf('finished');
    expect(takeProjectShelf()).toBe('finished');
    expect(takeProjectShelf()).toBeNull();
  });

  it('is nothing when Projects is opened any other way', () => {
    expect(takeProjectShelf()).toBeNull();
  });

  it('keeps the latest request', () => {
    requestProjectShelf('drafts');
    requestProjectShelf('finished');
    expect(takeProjectShelf()).toBe('finished');
  });
});
