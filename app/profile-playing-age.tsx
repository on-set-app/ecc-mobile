import { withScreenConfirmSheet } from '@/src/design/components';
import { withTalentRoute } from '@/src/lib/route-guard';
import { PlayingAgeEditor } from '@/src/screens/profile-edit/PlayingAgeEditor';

// =============================================================================
// /profile-playing-age — the owner's Playing age editor, a modal sheet over the
// profile (talent profile phase, M3). Screen in src/screens/profile-edit/.
// Its confirm sheet is hosted inside the modal (withScreenConfirmSheet).
// =============================================================================

export default withTalentRoute(withScreenConfirmSheet(PlayingAgeEditor));
