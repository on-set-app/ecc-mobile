import { withScreenConfirmSheet } from '@/src/design/components';
import { withTalentRoute } from '@/src/lib/route-guard';
import { IntroVideoEditor } from '@/src/screens/profile-edit/IntroVideoEditor';

// =============================================================================
// /profile-intro-video — the owner's Introduction video editor, a modal sheet over the
// profile (talent profile phase, M3). Screen in src/screens/profile-edit/.
// Its confirm sheet is hosted inside the modal (withScreenConfirmSheet).
// =============================================================================

export default withTalentRoute(withScreenConfirmSheet(IntroVideoEditor));
