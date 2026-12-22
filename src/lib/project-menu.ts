import type { ProjectView } from '../shared/dto/project';
import type { ProjectPermission } from '../shared/enums';

import { mayArchive, mayDeleteDraft, mayEditProject, mayFinish } from './project-lifecycle';

// =============================================================================
// The project page's "…" menu: Edit project, Finish project, Archive project
// and Delete project, in that order. It replaces the Project settings screen
// (whose rows were these four, plus the roles, now on the page's own list).
// -----------------------------------------------------------------------------
// Each item is offered only where the server would take it and the caller's
// permission allows it, by the same helpers Project settings used
// (project-lifecycle.ts):
//   Edit     PROJECT_EDIT (owner, editor), on a live, draft or needs-changes
//            project; never in review or finished.
//   Finish   PROJECT_CLOSE (owner), on a live project, or (a server with
//            archive) on a draft or needs-changes project that was ever
//            published.
//   Archive  PROJECT_CLOSE (owner), on a live project, by a server that can
//            archive.
//   Delete   PROJECT_DELETE (owner), on a draft or needs-changes project
//            that was never published and is not archived.
// A project with none of them (in review, finished, or a reviewer's or a
// viewer's) has no "…" at all. The server stays the authority: its refusals
// are said by useProjectActions and the page reads the project again.
// =============================================================================

export const PROJECT_MENU_ITEMS = {
  EDIT: 'edit',
  FINISH: 'finish',
  ARCHIVE: 'archive',
  DELETE: 'delete',
} as const satisfies Record<string, string>;

export type ProjectMenuItem = (typeof PROJECT_MENU_ITEMS)[keyof typeof PROJECT_MENU_ITEMS];

type MenuFields = Pick<ProjectView, 'status'> & {
  readonly archivedAt?: string | null;
  readonly firstPublishedAt?: string | null;
  readonly myPermission?: ProjectPermission;
};

/** The "…" items for this project and caller, in menu order. */
export function projectMenuItems(project: MenuFields): ProjectMenuItem[] {
  const items: ProjectMenuItem[] = [];
  if (mayEditProject(project)) items.push(PROJECT_MENU_ITEMS.EDIT);
  if (mayFinish(project)) items.push(PROJECT_MENU_ITEMS.FINISH);
  if (mayArchive(project)) items.push(PROJECT_MENU_ITEMS.ARCHIVE);
  if (mayDeleteDraft(project)) items.push(PROJECT_MENU_ITEMS.DELETE);
  return items;
}

/** Finish, Archive and Delete ask first and are drawn in the danger tone. */
export function isDestructiveMenuItem(item: ProjectMenuItem): boolean {
  return item !== PROJECT_MENU_ITEMS.EDIT;
}
