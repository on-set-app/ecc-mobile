import type { Href, useRouter } from 'expo-router';

type Router = ReturnType<typeof useRouter>;

// =============================================================================
// safeBack — back navigation that survives cold-start deep links.
// -----------------------------------------------------------------------------
// When the app cold-starts directly onto a nested screen (push-notification
// tap, shared link, post-sign-out stack reset) there is no history to pop and
// router.back() throws "GO_BACK was not handled". Fall back to replacing with
// a sensible parent route so the back affordance always lands somewhere.
// =============================================================================

export function safeBack(router: Router, fallbackHref: Href): void {
  if (router.canGoBack()) router.back();
  else router.replace(fallbackHref);
}
