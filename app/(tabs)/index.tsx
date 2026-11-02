import { Redirect } from 'expo-router';

// =============================================================================
// `/(tabs)` — kept only as an alias for Me.
// -----------------------------------------------------------------------------
// Me used to live here, which made its URL `/` — the same URL as the root
// `app/index.tsx` gate. A reload (web) or a cold deep link on Me therefore
// re-ran the gate and dropped the talent on Home. Me now lives at `/me`;
// this file stays registered because `/(tabs)` is used as a back fallback
// and may be stored in notification action routes.
// =============================================================================

export default function TabsIndexAlias() {
  return <Redirect href={'/(tabs)/me' as never} />;
}
