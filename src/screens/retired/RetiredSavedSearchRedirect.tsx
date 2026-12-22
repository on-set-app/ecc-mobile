import { Redirect } from 'expo-router';

import { SAVED_ROLES_ROUTE } from '@/src/lib/notice-route';

// =============================================================================
// RetiredSavedSearchRedirect — what every old saved-search route renders now.
// -----------------------------------------------------------------------------
// Saved searches were removed; talents keep Saved roles. app/saved-searches/*
// stays only so old links (pushes, shared URLs, older builds) open Saved roles
// instead of +not-found. Saved roles has its own talent guard, which handles
// a signed-out session or another role.
// =============================================================================

export function RetiredSavedSearchRedirect() {
  return <Redirect href={SAVED_ROLES_ROUTE as never} />;
}
