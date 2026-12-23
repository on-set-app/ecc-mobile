import { withScreenConfirmSheet } from '@/src/design/components';
import { withTalentRoute } from '@/src/lib/route-guard';
import { WorkPreferencesEditor } from '@/src/screens/profile-edit/DesignFieldsEditor';

// =============================================================================
// /profile-work-preferences — the owner's remote work and schedule editor (UX phase B9), a pushed
// page under Settings › Profile / account. Screen in src/screens/profile-edit/.
// Its confirm sheet is hosted inside the page (withScreenConfirmSheet).
// =============================================================================

export default withTalentRoute(withScreenConfirmSheet(WorkPreferencesEditor));
