import { withTalentRoute } from '@/src/lib/route-guard';
import { SkillsPage } from '@/src/screens/profile-edit/SkillsPage';

// =============================================================================
// /profile-skills — the talent's skills, a page pushed from Edit profile.
// Screen in src/screens/profile-edit/SkillsPage.tsx.
// =============================================================================

export default withTalentRoute(SkillsPage);
