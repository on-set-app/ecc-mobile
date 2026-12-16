import { Redirect } from 'expo-router';

import { ACCOUNT_TAB_HREF } from '@/src/lib/route-access';

// =============================================================================
// `/(tabs)` — kept only as an alias for Me.
// -----------------------------------------------------------------------------
// Me used to live here, which made its URL `/` — the same URL as the root
// `app/index.tsx` gate. A reload (web) or a cold deep link on Me therefore
// re-ran the gate and dropped the talent on Home. Me now lives at `/me`;
// this file stays registered because `/(tabs)` is used as a back fallback
// (by the two profile editors, which are opened from Me) and may be stored
// in notification action routes. It is not a role's home: that is
// `homeHrefForRole` (Today for talent, Projects for producers).
// =============================================================================

export default function TabsIndexAlias() {
  return <Redirect href={ACCOUNT_TAB_HREF as never} />;
}
