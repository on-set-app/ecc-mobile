// =============================================================================
// The routes that show the native navigation bar (DESIGN.md, Navigation
// rules). The root stack reads this before a screen opens, so the bar is
// there from the first frame and the page never moves under it; the screen
// itself sets the bar's title and items with NativeHeader.
//
// A pushed screen that draws a NativeHeader (directly, or through
// SettingsPage, ProjectPage or TalentProfileView) belongs here.
// native-header-routes.test.ts checks both ways, and that no modal route is
// listed: those keep SheetHeader.
//
// Not listed, on purpose: the signed-out and setup flows (their own back row
// on the photo or the form), the success screens, redirects, and modal
// sheets. The chat thread is listed: its bar's title is the other person's
// photo and name (NativeHeader `titleView`).
// =============================================================================

export const NATIVE_HEADER_ROUTES: ReadonlySet<string> = new Set([
  '+not-found',
  'agreements',
  'applications/[id]',
  'blocked-accounts',
  'bookings/[id]',
  'bookings/[id]/review',
  'client-links/[id]',
  'delete-account',
  'invitations',
  'invite-friends',
  'legal',
  'my-applications/[id]',
  'my-applications/index',
  'notification-tiers',
  'notifications/index',
  'privacy',
  'producer-profile-edit',
  'profile-about',
  'profile-availability',
  'profile-basics',
  'profile-brands',
  'profile-edit',
  'profile-intro-video',
  'profile-look',
  'profile-look-details',
  'profile-measurements',
  'profile-media',
  'profile-not-open-to',
  'profile-playing-age',
  'profile-skills',
  'profile-skills-languages',
  'profile-specialties',
  'profile-training',
  'profile-work',
  'profile-work-preferences',
  'profile-work-types',
  'profiles/producer/[id]/index',
  'profiles/talent/[id]/credits',
  'profiles/talent/[id]/index',
  'project-invites',
  'projects/[id]/client-links',
  'projects/[id]/client-links/new',
  'projects/[id]/compare',
  'projects/[id]/details',
  'projects/[id]/edit',
  'projects/[id]/index',
  'projects/[id]/review',
  'projects/[id]/role-builder',
  'projects/[id]/team',
  'projects/new',
  'reminders',
  'report',
  'roles/[id]',
  'roles/[id]/apply',
  'roles/project/[id]',
  'saved',
  'saved-talent',
  'settings',
  'sign-out',
  'support',
  'threads/[id]',
  'verify-identity/index',
  'verify-identity/start',
  'verify-producer/identity',
  'verify-producer/index',
  'verify-producer/submit',
]);

/** Whether the root stack shows its native bar on `routeName`. */
export function showsNativeHeader(routeName: string): boolean {
  return NATIVE_HEADER_ROUTES.has(routeName);
}
