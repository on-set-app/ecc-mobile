import {
  canArchive,
  canFinish,
  isArchivedDraft,
  lifecycleRefusal,
  projectStatusKey,
} from './project-lifecycle';
import { ProjectStatusValues, type ProjectStatus } from '../shared/enums';

const ARCHIVED_AT = '2026-12-20T10:00:00.000Z';
const PUBLISHED_AT = '2026-11-01T10:00:00.000Z';

function project(
  status: ProjectStatus,
  extra: { archivedAt?: string | null; firstPublishedAt?: string | null } = {},
) {
  return { status, ...extra };
}

describe('isArchivedDraft', () => {
  it('is a draft with archivedAt set', () => {
    expect(isArchivedDraft(project('DRAFT', { archivedAt: ARCHIVED_AT }))).toBe(true);
  });

  it('is not a plain draft, nor one from an older server without the key', () => {
    expect(isArchivedDraft(project('DRAFT', { archivedAt: null }))).toBe(false);
    expect(isArchivedDraft(project('DRAFT'))).toBe(false);
  });

  it('reads archivedAt only on DRAFT', () => {
    for (const status of ProjectStatusValues.filter((s) => s !== 'DRAFT')) {
      expect(isArchivedDraft(project(status, { archivedAt: ARCHIVED_AT }))).toBe(false);
    }
  });
});

describe('canArchive', () => {
  it('offers Archive on a live project only', () => {
    for (const status of ProjectStatusValues) {
      expect(canArchive(project(status))).toBe(status === 'PUBLISHED');
    }
  });
});

describe('canFinish', () => {
  it('offers Finish on a live project', () => {
    expect(canFinish(project('PUBLISHED'))).toBe(true);
  });

  it('offers Finish on an archived or ever-published draft, and a refused live edit', () => {
    expect(
      canFinish(project('DRAFT', { archivedAt: ARCHIVED_AT, firstPublishedAt: PUBLISHED_AT })),
    ).toBe(true);
    expect(canFinish(project('DRAFT', { firstPublishedAt: PUBLISHED_AT }))).toBe(true);
    expect(canFinish(project('REJECTED', { firstPublishedAt: PUBLISHED_AT }))).toBe(true);
  });

  it('offers it on an archived draft even without firstPublishedAt', () => {
    expect(canFinish(project('DRAFT', { archivedAt: ARCHIVED_AT }))).toBe(true);
  });

  it('never offers it on a draft that was never published', () => {
    expect(canFinish(project('DRAFT', { firstPublishedAt: null }))).toBe(false);
    expect(canFinish(project('DRAFT'))).toBe(false);
    expect(canFinish(project('REJECTED'))).toBe(false);
  });

  it('never offers it in review or once finished', () => {
    expect(canFinish(project('PENDING_REVIEW', { firstPublishedAt: PUBLISHED_AT }))).toBe(false);
    expect(canFinish(project('CLOSED', { firstPublishedAt: PUBLISHED_AT }))).toBe(false);
  });
});

describe('projectStatusKey', () => {
  it('says ARCHIVED for an archived draft and the status otherwise', () => {
    expect(projectStatusKey(project('DRAFT', { archivedAt: ARCHIVED_AT }))).toBe('ARCHIVED');
    expect(projectStatusKey(project('DRAFT'))).toBe('DRAFT');
    expect(projectStatusKey(project('PUBLISHED'))).toBe('PUBLISHED');
  });
});

describe('lifecycleRefusal', () => {
  const blocker = {
    bookingId: 'b1',
    status: 'ACCEPTED',
    roleTitle: 'Lead',
    talentDisplayName: 'Mona Adel',
  };

  it('names the live bookings in the way', () => {
    const refusal = lifecycleRefusal({
      code: 'PROJECT_HAS_LIVE_BOOKINGS',
      params: { liveBookingCount: 3, blockers: [blocker] },
    });
    expect(refusal).toEqual({ kind: 'live-bookings', blockers: { total: 3, named: [blocker] } });
  });

  it('still says live bookings when the payload cannot be read', () => {
    expect(lifecycleRefusal({ code: 'PROJECT_HAS_LIVE_BOOKINGS' })).toEqual({
      kind: 'live-bookings-unnamed',
    });
    expect(
      lifecycleRefusal({
        code: 'PROJECT_HAS_LIVE_BOOKINGS',
        params: { liveBookingCount: 1, blockers: [{ bookingId: 'b1' }] },
      }),
    ).toEqual({ kind: 'live-bookings-unnamed' });
  });

  it('reads a state the server will not move from', () => {
    expect(lifecycleRefusal({ code: 'PROJECT_INVALID_TRANSITION' })).toEqual({
      kind: 'invalid-transition',
    });
  });

  it('leaves anything else to the generic copy', () => {
    expect(lifecycleRefusal({ code: 'NOT_FOUND' })).toEqual({ kind: 'other' });
    expect(lifecycleRefusal(new Error('offline'))).toEqual({ kind: 'other' });
    expect(lifecycleRefusal(null)).toEqual({ kind: 'other' });
  });
});
