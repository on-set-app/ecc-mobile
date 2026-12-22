import { PROJECT_MENU_ITEMS, isDestructiveMenuItem, projectMenuItems } from './project-menu';
import { ProjectPermissionValues, type ProjectPermission, type ProjectStatus } from '../shared/enums';

// The permission helpers come from ./project-team, whose error copy imports
// ./api, which reaches for expo-constants at import time. Nothing here needs it.
jest.mock('./api', () => ({ ApiError: class ApiError extends Error {} }));

const { EDIT, FINISH, ARCHIVE, DELETE } = PROJECT_MENU_ITEMS;
const PUBLISHED_AT = '2026-11-01T10:00:00.000Z';
const ARCHIVED_AT = '2026-12-20T10:00:00.000Z';

/** A project as a server with archive (B3b) and teams (B6) sends it. */
function project(
  status: ProjectStatus,
  extra: { archivedAt?: string | null; firstPublishedAt?: string | null; myPermission?: ProjectPermission } = {},
) {
  return { status, archivedAt: null, firstPublishedAt: null, myPermission: 'OWNER' as ProjectPermission, ...extra };
}

describe('projectMenuItems — the owner, by state', () => {
  it('a live project: Edit, Finish, Archive (never Delete: it was published)', () => {
    expect(projectMenuItems(project('PUBLISHED', { firstPublishedAt: PUBLISHED_AT }))).toEqual([EDIT, FINISH, ARCHIVE]);
  });

  it('a draft never published: Edit and Delete', () => {
    expect(projectMenuItems(project('DRAFT'))).toEqual([EDIT, DELETE]);
  });

  it('an archived draft: Edit and Finish (it was published, so no Delete)', () => {
    expect(projectMenuItems(project('DRAFT', { archivedAt: ARCHIVED_AT, firstPublishedAt: PUBLISHED_AT }))).toEqual([
      EDIT,
      FINISH,
    ]);
  });

  it('a draft that was published once (a refused live edit): Edit and Finish', () => {
    expect(projectMenuItems(project('DRAFT', { firstPublishedAt: PUBLISHED_AT }))).toEqual([EDIT, FINISH]);
  });

  it('needs changes, never published: Edit and Delete; published once: Edit and Finish', () => {
    expect(projectMenuItems(project('REJECTED'))).toEqual([EDIT, DELETE]);
    expect(projectMenuItems(project('REJECTED', { firstPublishedAt: PUBLISHED_AT }))).toEqual([EDIT, FINISH]);
  });

  it('in review or finished: nothing, so the page has no "…"', () => {
    expect(projectMenuItems(project('PENDING_REVIEW'))).toEqual([]);
    expect(projectMenuItems(project('CLOSED', { firstPublishedAt: PUBLISHED_AT }))).toEqual([]);
  });
});

describe('projectMenuItems — a server before archive (no archivedAt key)', () => {
  const old = (status: ProjectStatus, extra: { firstPublishedAt?: string | null } = {}) => ({
    status,
    myPermission: 'OWNER' as ProjectPermission,
    ...extra,
  });

  it('a live project: Edit and Finish only (no archive route there)', () => {
    expect(projectMenuItems(old('PUBLISHED'))).toEqual([EDIT, FINISH]);
  });

  it('a draft: Edit and Delete, never Finish (that server closes only live projects)', () => {
    expect(projectMenuItems(old('DRAFT'))).toEqual([EDIT, DELETE]);
    expect(projectMenuItems(old('DRAFT', { firstPublishedAt: PUBLISHED_AT }))).toEqual([EDIT]);
  });
});

describe('projectMenuItems — team roles (UX phase B6)', () => {
  const live = (myPermission: ProjectPermission) =>
    project('PUBLISHED', { firstPublishedAt: PUBLISHED_AT, myPermission });
  const draft = (myPermission: ProjectPermission) => project('DRAFT', { myPermission });

  it('an editor may edit, but not finish, archive or delete', () => {
    expect(projectMenuItems(live('EDITOR'))).toEqual([EDIT]);
    expect(projectMenuItems(draft('EDITOR'))).toEqual([EDIT]);
  });

  it.each(['REVIEWER', 'VIEWER'] as const)('a %s gets nothing', (permission) => {
    expect(projectMenuItems(live(permission))).toEqual([]);
    expect(projectMenuItems(draft(permission))).toEqual([]);
  });

  it('a project without myPermission (a server without teams) is the caller’s own', () => {
    const { myPermission: _omit, ...own } = live('OWNER');
    expect(projectMenuItems(own)).toEqual([EDIT, FINISH, ARCHIVE]);
  });

  it('never offers an item the caller’s permission forbids, in any state', () => {
    const statuses: ProjectStatus[] = ['DRAFT', 'PENDING_REVIEW', 'PUBLISHED', 'CLOSED', 'REJECTED'];
    for (const permission of ProjectPermissionValues) {
      for (const status of statuses) {
        const items = projectMenuItems(project(status, { myPermission: permission }));
        if (permission !== 'OWNER') {
          expect(items).not.toContain(FINISH);
          expect(items).not.toContain(ARCHIVE);
          expect(items).not.toContain(DELETE);
        }
        if (permission === 'REVIEWER' || permission === 'VIEWER') expect(items).not.toContain(EDIT);
      }
    }
  });
});

describe('isDestructiveMenuItem', () => {
  it('Finish, Archive and Delete ask first; Edit does not', () => {
    expect(isDestructiveMenuItem(EDIT)).toBe(false);
    expect(isDestructiveMenuItem(FINISH)).toBe(true);
    expect(isDestructiveMenuItem(ARCHIVE)).toBe(true);
    expect(isDestructiveMenuItem(DELETE)).toBe(true);
  });
});
