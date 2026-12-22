import { Redirect, useLocalSearchParams } from 'expo-router';

import { retiredTrustChecksLanding } from '@/src/lib/retired-profile-routes';

// =============================================================================
// RetiredTrustChecksRedirect — what the old trust checks page renders now.
// -----------------------------------------------------------------------------
// The profile's "Reviews & trust" panel replaced the page. app/trust-checks
// stays only so old links (notices, pushes, an open stack from an older
// build) open a profile instead of +not-found: the owner's (no id) My
// profile, a viewer's (`?id=`) that talent's profile. Both routes have their
// own guards for a signed-out session.
// =============================================================================

export function RetiredTrustChecksRedirect() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <Redirect href={retiredTrustChecksLanding(id) as never} />;
}
