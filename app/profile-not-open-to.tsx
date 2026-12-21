import { withScreenConfirmSheet } from '@/src/design/components';
import { withTalentRoute } from '@/src/lib/route-guard';
import { NotOpenToEditor } from '@/src/screens/profile-edit/NotOpenToEditor';

// =============================================================================
// /profile-not-open-to — the owner's Not open to editor, a modal sheet over the
// profile (talent profile phase, M3). Screen in src/screens/profile-edit/.
// Its confirm sheet is hosted inside the modal (withScreenConfirmSheet).
// =============================================================================

export default withTalentRoute(withScreenConfirmSheet(NotOpenToEditor));
