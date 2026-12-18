import { Redirect } from 'expo-router';

import { retiredTapeLanding } from '@/src/lib/retired-tape-routes';
import { useRouteGuard } from '@/src/lib/route-guard';
import { useSession } from '@/src/store/session';

// =============================================================================
// RetiredTapeRedirect — what every old self-tape route renders now.
// -----------------------------------------------------------------------------
// Self-tapes were removed. app/tapes/* and app/tape-requests/* stay only so
// old links (notices, pushes, shared URLs) open Applications instead of
// +not-found. The guard handles a signed-out or role-less session first; a
// signed-in one goes where retiredTapeLanding says for its role.
// =============================================================================

export function RetiredTapeRedirect() {
  const access = useRouteGuard();
  const session = useSession();
  if (access.kind !== 'allow' || session.status !== 'signed-in') return null;
  return <Redirect href={retiredTapeLanding(session.pair.user.role) as never} />;
}
