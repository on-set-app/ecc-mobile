import { withScreenConfirmSheet } from '@/src/design/components';
import { withTalentRoute } from '@/src/lib/route-guard';
import { SkillsLanguagesPage } from '@/src/screens/profile-edit/pages/SkillsLanguagesPage';

// An Edit profile page (src/lib/profile-edit-pages.ts). It hosts its own
// confirm sheet ("Discard your changes?") with withScreenConfirmSheet.
export default withTalentRoute(withScreenConfirmSheet(SkillsLanguagesPage));
