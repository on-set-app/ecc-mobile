import { withScreenConfirmSheet } from '@/src/design/components';
import { withTalentRoute } from '@/src/lib/route-guard';
import { AvailabilityEditor } from '@/src/screens/profile-edit/AvailabilityEditor';

// =============================================================================
// /profile-availability — the owner's work status, available-from day and
// travel editor, a modal sheet over the profile (UX phase B3a). Screen in
// src/screens/profile-edit/. Its confirm sheet is hosted inside the modal
// (withScreenConfirmSheet).
// =============================================================================

export default withTalentRoute(withScreenConfirmSheet(AvailabilityEditor));
