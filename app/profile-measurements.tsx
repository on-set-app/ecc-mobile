import { withScreenConfirmSheet } from '@/src/design/components';
import { withTalentRoute } from '@/src/lib/route-guard';
import { MeasurementsEditor } from '@/src/screens/profile-edit/MeasurementsEditor';

// =============================================================================
// /profile-measurements — the owner's Chest, waist and hips editor, a modal sheet over the
// profile (talent profile phase, M3). Screen in src/screens/profile-edit/.
// Its confirm sheet is hosted inside the modal (withScreenConfirmSheet).
// =============================================================================

export default withTalentRoute(withScreenConfirmSheet(MeasurementsEditor));
