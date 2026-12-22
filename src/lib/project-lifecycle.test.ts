import {
  archivedDraftAwaitsOwner,
  canArchive,
  canFinish,
  hasProjectSettings,
  invalidTransitionMoved,
  isDeletableDraft,
  isArchivedDraft,
  lifecycleRefusal,
  mayArchive,
  mayDeleteDraft,
  mayEditProject,
  mayFinish,
  maySubmitProject,
  projectStatusKey,
  serverHasArchive,
  submitInvalidTransitionKey,
  SUBMIT_ALREADY_SENT_KEY,
  SUBMIT_CHANGED_KEY,
} from './project-lifecycle';
import {
  ProjectPermissionValues,
  ProjectStatusValues,
  type ProjectPermission,
  type ProjectStatus,
} from '../shared/enums';

// The permission helpers come from ./project-team, whose error copy imports
// ./api, which reaches for expo-constants at import time. Nothing here needs it.
jest.mock('./api', () => ({ ApiError: class ApiError extends Error {} }));

const ARCHIVED_AT = '2026-12-20T10:00:00.000Z';
const PUBLISHED_AT = '2026-11-01T10:00:00.000Z';

/** A project as a B3b server sends it: the archivedAt key is always there. */
function project(
  status: ProjectStatus,
  extra: { archivedAt?: string | null; firstPublishedAt?: string | null; myPermission?: ProjectPermission } = {},
) {
  return { status, archivedAt: null, ...extra };
}

/** A project from a server before B3b: no archivedAt key at all. */
function oldProject(status: ProjectStatus, extra: { firstPublishedAt?: string | null } = {}) {
  return { status, ...extra };
}

describe('serverHasArchive', () => {
  it('reads the archivedAt key, even when null', () => {
    expect(serverHasArchive(project('DRAFT'))).toBe(true);
    expect(serverHasArchive(oldProject('DRAFT'))).toBe(false);
  });
});

describe('isArchivedDraft', () => {
  it('is a draft with archivedAt set', () => {
    expect(isArchivedDraft(project('DRAFT', { archivedAt: ARCHIVED_AT }))).toBe(true);
  });

  it('is not a plain draft, nor one from an older server without the key', () => {
    expect(isArchivedDraft(project('DRAFT'))).toBe(false);
    expect(isArchivedDraft(oldProject('DRAFT'))).toBe(false);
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

  it('never offers it on a server without archive', () => {
    expect(canArchive(oldProject('PUBLISHED'))).toBe(false);
  });
});

describe('canFinish', () => {
  it('offers Finish on a live project, on any server', () => {
    expect(canFinish(project('PUBLISHED'))).toBe(true);
    expect(canFinish(oldProject('PUBLISHED'))).toBe(true);
  });

  it('offers it on a draft only on a server that can finish one', () => {
    expect(canFinish(oldProject('DRAFT', { firstPublishedAt: PUBLISHED_AT }))).toBe(false);
    expect(canFinish(oldProject('REJECTED', { firstPublishedAt: PUBLISHED_AT }))).toBe(false);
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

  it('reads a 404 (gone, or no such route on an older server)', () => {
    expect(lifecycleRefusal({ status: 404, code: 'NOT_FOUND' })).toEqual({ kind: 'not-found' });
    expect(lifecycleRefusal({ status: 404 })).toEqual({ kind: 'not-found' });
  });

  it('reads a team refusal (B6: the owner archives and finishes)', () => {
    expect(
      lifecycleRefusal({
        status: 403,
        code: 'PROJECT_PERMISSION_DENIED',
        params: { permission: 'EDITOR', action: 'PROJECT_CLOSE' },
      }),
    ).toEqual({ kind: 'team' });
    expect(lifecycleRefusal({ status: 403, code: 'PROJECT_OWNER_UNAVAILABLE' })).toEqual({ kind: 'team' });
  });

  it('leaves anything else to the generic copy', () => {
    expect(lifecycleRefusal({ status: 403, code: 'FORBIDDEN' })).toEqual({ kind: 'other' });
    expect(lifecycleRefusal({ status: 500, code: 'INTERNAL' })).toEqual({ kind: 'other' });
    expect(lifecycleRefusal(new Error('offline'))).toEqual({ kind: 'other' });
    expect(lifecycleRefusal(null)).toEqual({ kind: 'other' });
  });
});

describe('invalidTransitionMoved', () => {
  it('says moved when the re-read status differs', () => {
    expect(invalidTransitionMoved('DRAFT', 'PENDING_REVIEW')).toBe(true);
  });

  it('says not yet when the project is where it was', () => {
    expect(invalidTransitionMoved('DRAFT', 'DRAFT')).toBe(false);
  });

  it('falls back to moved when the re-read failed', () => {
    expect(invalidTransitionMoved('DRAFT', null)).toBe(true);
  });
});

describe('isDeletableDraft', () => {
  it('is a draft or needs-changes project that never went out', () => {
    expect(isDeletableDraft(project('DRAFT'))).toBe(true);
    expect(isDeletableDraft(project('REJECTED'))).toBe(true);
    expect(isDeletableDraft(oldProject('DRAFT'))).toBe(true);
  });

  it('is never an archived or ever-published draft', () => {
    expect(isDeletableDraft(project('DRAFT', { archivedAt: ARCHIVED_AT }))).toBe(false);
    expect(isDeletableDraft(project('DRAFT', { firstPublishedAt: PUBLISHED_AT }))).toBe(false);
  });

  it('is never past draft', () => {
    for (const status of ['PENDING_REVIEW', 'PUBLISHED', 'CLOSED'] as const) {
      expect(isDeletableDraft(project(status))).toBe(false);
    }
  });
});

describe('hasProjectSettings', () => {
  it('has actions for live, draft and needs-changes projects', () => {
    for (const status of ['PUBLISHED', 'DRAFT', 'REJECTED'] as const) {
      expect(hasProjectSettings(project(status))).toBe(true);
    }
  });

  it('has none in review or once finished', () => {
    expect(hasProjectSettings(project('PENDING_REVIEW', { firstPublishedAt: PUBLISHED_AT }))).toBe(false);
    expect(hasProjectSettings(project('CLOSED', { firstPublishedAt: PUBLISHED_AT }))).toBe(false);
  });
});

// -----------------------------------------------------------------------------
// Project team (UX phase B6, contract B6 and its addendum)
// -----------------------------------------------------------------------------

const MEMBERS = ['EDITOR', 'REVIEWER', 'VIEWER'] as const satisfies readonly ProjectPermission[];
const archivedDraft = (myPermission?: ProjectPermission) =>
  project('DRAFT', { archivedAt: ARCHIVED_AT, firstPublishedAt: PUBLISHED_AT, myPermission });

describe('maySubmitProject', () => {
  it('lets the owner and editors submit a draft', () => {
    expect(maySubmitProject(project('DRAFT', { myPermission: 'OWNER' }))).toBe(true);
    expect(maySubmitProject(project('DRAFT', { myPermission: 'EDITOR' }))).toBe(true);
  });

  it('never lets a reviewer or a viewer submit', () => {
    expect(maySubmitProject(project('DRAFT', { myPermission: 'REVIEWER' }))).toBe(false);
    expect(maySubmitProject(project('DRAFT', { myPermission: 'VIEWER' }))).toBe(false);
  });

  it('lets only the owner publish an archived draft again', () => {
    expect(maySubmitProject(archivedDraft('OWNER'))).toBe(true);
    for (const permission of MEMBERS) expect(maySubmitProject(archivedDraft(permission))).toBe(false);
  });

  it('lets an editor submit a draft that went out before but was never archived', () => {
    expect(maySubmitProject(project('DRAFT', { firstPublishedAt: PUBLISHED_AT, myPermission: 'EDITOR' }))).toBe(true);
  });

  it('treats a missing myPermission (an older server) as the owner', () => {
    expect(maySubmitProject(project('DRAFT'))).toBe(true);
    expect(maySubmitProject(archivedDraft())).toBe(true);
    expect(maySubmitProject(oldProject('DRAFT'))).toBe(true);
  });

  it('offers no Submit past draft, whoever asks', () => {
    for (const status of ProjectStatusValues.filter((s) => s !== 'DRAFT')) {
      for (const permission of ProjectPermissionValues) {
        expect(maySubmitProject(project(status, { myPermission: permission }))).toBe(false);
      }
    }
  });
});

describe('archivedDraftAwaitsOwner', () => {
  it('is an editor on an archived draft: they may edit it, the owner publishes it', () => {
    expect(archivedDraftAwaitsOwner(archivedDraft('EDITOR'))).toBe(true);
  });

  it('is not the owner, a plain draft, or a teammate who may not edit', () => {
    expect(archivedDraftAwaitsOwner(archivedDraft('OWNER'))).toBe(false);
    expect(archivedDraftAwaitsOwner(archivedDraft())).toBe(false);
    expect(archivedDraftAwaitsOwner(project('DRAFT', { myPermission: 'EDITOR' }))).toBe(false);
    expect(archivedDraftAwaitsOwner(archivedDraft('REVIEWER'))).toBe(false);
    expect(archivedDraftAwaitsOwner(archivedDraft('VIEWER'))).toBe(false);
  });
});

describe('mayEditProject', () => {
  it('lets the owner and editors edit a live, draft or needs-changes project', () => {
    for (const status of ['PUBLISHED', 'DRAFT', 'REJECTED'] as const) {
      expect(mayEditProject(project(status, { myPermission: 'OWNER' }))).toBe(true);
      expect(mayEditProject(project(status, { myPermission: 'EDITOR' }))).toBe(true);
      expect(mayEditProject(project(status))).toBe(true);
    }
    // An editor may still edit an archived draft.
    expect(mayEditProject(archivedDraft('EDITOR'))).toBe(true);
  });

  it('never lets a reviewer or a viewer edit, nor anyone in review or once finished', () => {
    expect(mayEditProject(project('DRAFT', { myPermission: 'REVIEWER' }))).toBe(false);
    expect(mayEditProject(project('PUBLISHED', { myPermission: 'VIEWER' }))).toBe(false);
    expect(mayEditProject(project('PENDING_REVIEW', { myPermission: 'OWNER' }))).toBe(false);
    expect(mayEditProject(project('CLOSED', { myPermission: 'OWNER' }))).toBe(false);
  });
});

describe('mayFinish and mayArchive', () => {
  it('are the owner\'s alone (PROJECT_CLOSE)', () => {
    expect(mayFinish(project('PUBLISHED', { myPermission: 'OWNER' }))).toBe(true);
    expect(mayArchive(project('PUBLISHED', { myPermission: 'OWNER' }))).toBe(true);
    expect(mayFinish(archivedDraft('OWNER'))).toBe(true);
    for (const permission of MEMBERS) {
      expect(mayFinish(project('PUBLISHED', { myPermission: permission }))).toBe(false);
      expect(mayArchive(project('PUBLISHED', { myPermission: permission }))).toBe(false);
      expect(mayFinish(archivedDraft(permission))).toBe(false);
    }
  });

  it('treat a missing myPermission as the owner', () => {
    expect(mayFinish(project('PUBLISHED'))).toBe(true);
    expect(mayArchive(project('PUBLISHED'))).toBe(true);
    expect(mayFinish(oldProject('PUBLISHED'))).toBe(true);
  });

  it('still follow where Finish and Archive are offered at all', () => {
    expect(mayArchive(project('DRAFT', { myPermission: 'OWNER' }))).toBe(false);
    expect(mayArchive(oldProject('PUBLISHED'))).toBe(false);
    expect(mayFinish(project('CLOSED', { myPermission: 'OWNER' }))).toBe(false);
  });
});

describe('mayDeleteDraft', () => {
  it('is the owner\'s alone, on a draft that never went out', () => {
    expect(mayDeleteDraft(project('DRAFT', { myPermission: 'OWNER' }))).toBe(true);
    expect(mayDeleteDraft(project('DRAFT'))).toBe(true);
    for (const permission of MEMBERS) {
      expect(mayDeleteDraft(project('DRAFT', { myPermission: permission }))).toBe(false);
    }
    expect(mayDeleteDraft(archivedDraft('OWNER'))).toBe(false);
  });
});

describe('hasProjectSettings with a team', () => {
  it('has something for an editor (the edit rows), on live and draft projects', () => {
    expect(hasProjectSettings(project('PUBLISHED', { myPermission: 'EDITOR' }))).toBe(true);
    expect(hasProjectSettings(project('DRAFT', { myPermission: 'EDITOR' }))).toBe(true);
    expect(hasProjectSettings(archivedDraft('EDITOR'))).toBe(true);
  });

  it('has nothing for a reviewer or a viewer', () => {
    for (const permission of ['REVIEWER', 'VIEWER'] as const) {
      for (const status of ProjectStatusValues) {
        expect(hasProjectSettings(project(status, { myPermission: permission }))).toBe(false);
      }
      expect(hasProjectSettings(archivedDraft(permission))).toBe(false);
    }
  });

  it('keeps Finish on an ever-published needs-changes project for the owner only', () => {
    expect(hasProjectSettings(project('REJECTED', { firstPublishedAt: PUBLISHED_AT, myPermission: 'OWNER' }))).toBe(
      true,
    );
    expect(mayFinish(project('REJECTED', { firstPublishedAt: PUBLISHED_AT, myPermission: 'EDITOR' }))).toBe(false);
  });
});

describe('submitInvalidTransitionKey', () => {
  it('says already submitted once the project left Drafts', () => {
    expect(submitInvalidTransitionKey(project('PENDING_REVIEW'))).toBe(SUBMIT_ALREADY_SENT_KEY);
    expect(submitInvalidTransitionKey(project('PUBLISHED'))).toBe(SUBMIT_ALREADY_SENT_KEY);
  });

  it('says it changed meanwhile when it is still a draft (archived while a submit was in flight)', () => {
    expect(submitInvalidTransitionKey(archivedDraft('EDITOR'))).toBe(SUBMIT_CHANGED_KEY);
    expect(submitInvalidTransitionKey(project('DRAFT'))).toBe(SUBMIT_CHANGED_KEY);
  });

  it('keeps the already-submitted line when the re-read failed', () => {
    expect(submitInvalidTransitionKey(null)).toBe(SUBMIT_ALREADY_SENT_KEY);
  });
});
