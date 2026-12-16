// =============================================================================
// Talent referral program routes (docs/referral/CONTRACT.md §1, §5, §6).
// Kept free of React/expo modules so notice-route.ts and tests can read them.
// =============================================================================

/**
 * The talent's Invite friends screen. The REFERRAL_SEAT_EARNED notification
 * opens it; the backend sends this as its `actionRoute` (contract §6).
 */
export const INVITE_FRIENDS_ROUTE = '/invite-friends';

/** Where an invite link lands once its code is kept: the root gate. */
export const INVITE_LINK_LANDING_HREF = '/';
