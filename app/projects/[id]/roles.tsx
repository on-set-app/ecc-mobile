import { RETIRED_PROJECT_PAGES } from '@/src/lib/retired-project-routes';
import { RetiredProjectRedirect } from '@/src/screens/retired/RetiredProjectRedirect';

// Retired: the Roles list. Roles are added, edited, closed and deleted from
// the project page's Roles list now. Old links open the project
// (src/lib/retired-project-routes.ts).
export default function RetiredProjectRoles() {
  return <RetiredProjectRedirect page={RETIRED_PROJECT_PAGES.ROLES} />;
}
