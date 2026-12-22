import { RETIRED_PROJECT_PAGES } from '@/src/lib/retired-project-routes';
import { RetiredProjectRedirect } from '@/src/screens/retired/RetiredProjectRedirect';

// Retired: Dates & location (a wizard step, and a live call's schedule
// editor with ?mode=edit). The dates, deadline and location are part of the
// one Edit project form now. Old links open it
// (src/lib/retired-project-routes.ts).
export default function RetiredProjectLogistics() {
  return <RetiredProjectRedirect page={RETIRED_PROJECT_PAGES.LOGISTICS} />;
}
