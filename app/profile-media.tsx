import { withScreenConfirmSheet } from '@/src/design/components';
import { withTalentRoute } from '@/src/lib/route-guard';
import { ManageMedia } from '@/src/screens/profile-edit/ManageMedia';

// =============================================================================
// /profile-media — Manage media: the talent's photos and videos, a page
// pushed from Edit profile (and from Settings, the profile hub, reminders).
// Screen in src/screens/profile-edit/ManageMedia.tsx. Its confirm sheet is
// hosted inside the page (withScreenConfirmSheet).
// =============================================================================

export default withTalentRoute(withScreenConfirmSheet(ManageMedia));
