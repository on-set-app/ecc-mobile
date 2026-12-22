import { RETIRED_PROJECT_PAGES } from '@/src/lib/retired-project-routes';
import { RetiredProjectRedirect } from '@/src/screens/retired/RetiredProjectRedirect';

// Retired: Project settings. Its rows are the project page's "…" menu (Edit
// project, Finish, Archive, Delete) and its Roles list now. Old links open
// the project (src/lib/retired-project-routes.ts).
export default function RetiredProjectSettings() {
  return <RetiredProjectRedirect page={RETIRED_PROJECT_PAGES.SETTINGS} />;
}
