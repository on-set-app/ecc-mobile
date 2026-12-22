import { withScreenConfirmSheet } from '@/src/design/components';
import { withTalentRoute } from '@/src/lib/route-guard';
import { RecentBrandsEditor } from '@/src/screens/profile-edit/RecentBrandsEditor';

// =============================================================================
// /profile-brands — the owner's Brands in the last 12 months editor, a pushed page over the
// profile (talent profile phase, M3). Screen in src/screens/profile-edit/.
// Its confirm sheet is hosted inside the page (withScreenConfirmSheet).
// =============================================================================

export default withTalentRoute(withScreenConfirmSheet(RecentBrandsEditor));
