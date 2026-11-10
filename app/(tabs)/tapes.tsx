import { Redirect } from 'expo-router';

import { TAPES_HOME_HREF } from '@/src/screens/tape/applications-segments';

// =============================================================================
// /(tabs)/tapes — alias route (ON-SET 2).
// -----------------------------------------------------------------------------
// Tapes is no longer a tab: it is the Tapes segment of Applications (pilot
// T-10/T-13). The route stays registered (hidden in the bar, see
// app/(tabs)/_layout.tsx) because stored Notification.actionRoute values and
// older links point here. It redirects rather than rendering the list itself
// so the talent lands on a real tab — Applications highlighted in the bar,
// the segment control above the list — instead of an orphan screen with no
// selected tab.
// =============================================================================

export default function TapesAliasRoute() {
  return <Redirect href={TAPES_HOME_HREF} />;
}
