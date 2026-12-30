import { Redirect } from 'expo-router';

import { ACCOUNT_TAB_HREF } from '@/src/lib/route-access';

// =============================================================================
// `/(tabs)` — kept only as an alias for Me.
// -----------------------------------------------------------------------------
// Me used to live here, which made its URL `/` — the same URL as the root
// `app/index.tsx` gate. A reload (web) or a cold deep link on Me therefore
// re-ran the gate and dropped the talent on Home. Me now lives at `/me`;
// this file stays registered because `/(tabs)` was a back fallback (the
// screens opened from Me now fall back to ACCOUNT_TAB_HREF itself) and may
// be stored in notification action routes. It is not a role's home: that is
// `homeHrefForRole` (Today for talent, Projects for producers).
//
// Under NativeTabs (app/(tabs)/_layout.tsx) a route with no tab is never
// drawn: opening it shows the role's first tab, so this redirect does not
// run on any platform. Old links are rewritten before they are opened
// (src/lib/notice-route.ts, RETIRED_TAB_ROUTES). The file stays so the route
// is still registered.
// =============================================================================

export default function TabsIndexAlias() {
  return <Redirect href={ACCOUNT_TAB_HREF as never} />;
}
