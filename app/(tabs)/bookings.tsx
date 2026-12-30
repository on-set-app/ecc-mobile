import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { ScreenShell } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';

// =============================================================================
// /(tabs)/bookings — the retired producer Bookings tab (simplification step 4).
// -----------------------------------------------------------------------------
// A project's bookings live on its board's Booked segment (app/projects/[id]),
// one project at a time, so a booking appears in exactly one place. The route
// stays registered because stored notification routes and old links name it:
// a producer lands on Projects, a talent on My applications (their BOOKED
// rows).
// A single booking is still /bookings/[id].
//
// Under NativeTabs (app/(tabs)/_layout.tsx) a route with no tab is never
// drawn: opening it shows the role's first tab, so this redirect does not
// run on any platform. Old links are rewritten before they are opened
// (src/lib/notice-route.ts, RETIRED_TAB_ROUTES). The file stays so the route
// is still registered.
// =============================================================================

export default function RetiredBookingsTab() {
  const theme = useTheme();
  const session = useSession();

  // Hold still while the session resolves, so a deep link landing during
  // app start is not sent to the wrong role's tab.
  if (session.status === 'loading') {
    return (
      <ScreenShell>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      </ScreenShell>
    );
  }

  const isProducer = session.status === 'signed-in' && session.pair.user.role === Roles.PRODUCER;
  return <Redirect href={(isProducer ? '/(tabs)/projects' : '/my-applications') as never} />;
}
