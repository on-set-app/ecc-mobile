import type { useRouter } from 'expo-router';

import { clearSession } from '../store/session';
import { SIGNED_OUT_HREF } from './route-access';

type AppRouter = ReturnType<typeof useRouter>;

/**
 * End the session and land on Welcome with nothing signed-in left behind.
 *
 * `router.replace` alone swaps only the top screen: the tabs (and any pushed
 * screen) stayed mounted under Welcome, still holding the old account's
 * state. Dismissing the stack first unmounts them.
 */
export async function signOutToWelcome(router: AppRouter): Promise<void> {
  await clearSession();
  if (router.canDismiss()) router.dismissAll();
  router.replace(SIGNED_OUT_HREF as never);
}
