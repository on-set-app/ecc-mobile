import { Redirect } from 'expo-router';

import { RETIRED_PLAN_LANDING } from '@/src/lib/notice-route';

// =============================================================================
// RetiredPlanRedirect — what every old plan route renders now.
// -----------------------------------------------------------------------------
// Plans are hidden: Pro will be sold through the app stores later, and the
// app no longer switches plans itself. app/plan/* stays only so old links
// (stored notices, pushes, shared URLs, an open stack from an older build)
// open Settings instead of +not-found. Settings handles a signed-out session.
// =============================================================================

export function RetiredPlanRedirect() {
  return <Redirect href={RETIRED_PLAN_LANDING as never} />;
}
