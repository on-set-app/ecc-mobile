import { Redirect, useLocalSearchParams } from 'expo-router';

import { TALENT_APPLICATIONS_ROUTE } from '@/src/lib/retired-tape-routes';

// =============================================================================
// /(tabs)/applications — the retired Applications tab.
// -----------------------------------------------------------------------------
// The talent bar is Today · Roles · Messages · Profile; the applications list
// is now My applications (app/my-applications/index.tsx), reached from Roles.
// The route stays registered because stored notification routes and old
// links name it. It forwards ?segment=invitations so an old invitations link
// still opens on that segment.
// =============================================================================

export default function RetiredApplicationsTab() {
  const { segment } = useLocalSearchParams<{ segment?: string }>();
  return (
    <Redirect
      href={{ pathname: TALENT_APPLICATIONS_ROUTE, params: segment ? { segment } : {} } as never}
    />
  );
}
