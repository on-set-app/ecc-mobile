import { withScreenConfirmSheet } from '@/src/design/components';
import { withTalentRoute } from '@/src/lib/route-guard';
import { WorkTypesEditor } from '@/src/screens/profile-edit/WorkTypesEditor';

// =============================================================================
// /profile-work-types — the owner's Work types (WorkTypes board) editor, a modal sheet over the
// profile (talent profile phase, M3). Screen in src/screens/profile-edit/.
// Its confirm sheet is hosted inside the modal (withScreenConfirmSheet).
// =============================================================================

export default withTalentRoute(withScreenConfirmSheet(WorkTypesEditor));
