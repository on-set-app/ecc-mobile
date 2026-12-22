import { withScreenConfirmSheet } from '@/src/design/components';
import { withTalentRoute } from '@/src/lib/route-guard';
import { LookDetailsEditor } from '@/src/screens/profile-edit/DesignFieldsEditor';

// =============================================================================
// /profile-look-details — the owner's nationality and facial hair editor (UX phase B9), a modal
// sheet under Settings › Profile / account. Screen in src/screens/profile-edit/.
// Its confirm sheet is hosted inside the modal (withScreenConfirmSheet).
// =============================================================================

export default withTalentRoute(withScreenConfirmSheet(LookDetailsEditor));
