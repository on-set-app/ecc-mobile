// =============================================================================
// Retired project routes — where an old link to a project's edit pages lands.
// -----------------------------------------------------------------------------
// Editing a project was simplified (2026-12-22): its details, dates and
// location are ONE form (Edit project, /projects/:id/edit), its roles are
// managed from the project page's Roles list, and Finish, Archive and Delete
// are in the project page's "…" menu. The pages that did those jobs before
// are retired, but old links still exist (an open stack from an older
// build, a shared URL, a stored notice):
//
//   /projects/:id/settings   Project settings      → the project page
//   /projects/:id/roles      the Roles list        → the project page
//   /projects/:id/logistics  Dates & location      → Edit project
//   /projects/new?id=:id     the details form      → Edit project
//
// The decision is here, pure and tested; the app routes only render it
// (src/screens/retired/RetiredProjectRedirect.tsx), and the notice router
// folds such a route the same way (notice-route.ts).
// =============================================================================

export const RETIRED_PROJECT_PAGES = {
  SETTINGS: 'settings',
  ROLES: 'roles',
  LOGISTICS: 'logistics',
} as const satisfies Record<string, string>;

export type RetiredProjectPage = (typeof RETIRED_PROJECT_PAGES)[keyof typeof RETIRED_PROJECT_PAGES];

/** The project page (details, roles, the "…" menu). */
export function projectPageHref(projectId: string): string {
  return `/projects/${encodeURIComponent(projectId)}`;
}

/** Edit project: the one form for details, dates and location. */
export function projectEditHref(projectId: string): string {
  return `/projects/${encodeURIComponent(projectId)}/edit`;
}

/** Where a retired page of this project now opens. */
export function retiredProjectPageLanding(projectId: string, page: RetiredProjectPage): string {
  return page === RETIRED_PROJECT_PAGES.LOGISTICS ? projectEditHref(projectId) : projectPageHref(projectId);
}

const RETIRED_PAGE_PATTERN = /^\/projects\/([^/?#]+)\/(settings|roles|logistics)(?:[/?#].*)?$/;
const OLD_EDIT_PATTERN = /^\/projects\/new\?(?:.*&)?id=([^&#]+)/;

/**
 * The landing for a route naming a retired project page, or null when the
 * route is not one. The project id is kept as it was written (already
 * encoded in a route).
 */
export function retiredProjectRouteLanding(route: string): string | null {
  const page = RETIRED_PAGE_PATTERN.exec(route);
  if (page) {
    const id = page[1];
    return page[2] === RETIRED_PROJECT_PAGES.LOGISTICS ? `/projects/${id}/edit` : `/projects/${id}`;
  }
  const edit = OLD_EDIT_PATTERN.exec(route);
  return edit && edit[1].length > 0 ? `/projects/${edit[1]}/edit` : null;
}
