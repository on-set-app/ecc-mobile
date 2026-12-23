import { Redirect } from 'expo-router';

import { PROFILE_COMPLETE_LANDING } from '@/src/lib/retired-profile-routes';

// =============================================================================
// RetiredProfileCompleteRedirect — what the old Complete your profile page
// renders now. Its fields moved to Edit profile's pages and its progress to
// the card at the top of Edit profile; app/profile-complete stays only so old
// links (reminders, notices, an open stack from an older build) open Edit
// profile instead of +not-found. Edit profile has its own talent guard.
// =============================================================================

export function RetiredProfileCompleteRedirect() {
  return <Redirect href={PROFILE_COMPLETE_LANDING as never} />;
}
