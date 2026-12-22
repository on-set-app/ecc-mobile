import type { OwnReferrals, ReferralInviteeStatus } from '../shared/dto/referral';

import { INVITE_LINK_LANDING_HREF } from './referral-routes';
import { inviteCodeFromText, isPlausibleReferralCode } from './referral-signup';

// =============================================================================
// Invite links and the Invite friends screen — the pure half
// (docs/referral/CONTRACT.md §1, §5).
// =============================================================================

// --- Invite links -----------------------------------------------------------

export type InviteLinkAction =
  | { kind: 'wait' }
  /** Open the app; `storeCode` is kept to pre-fill the sign-up field. */
  | { kind: 'open'; storeCode: string | null; href: typeof INVITE_LINK_LANDING_HREF };

/**
 * `onset://i/<code>` and `https://on-set.app/i/<code>`: a signed-out visitor's
 * code is kept for the Referral code field; someone already signed in just
 * gets the app. Either way the root gate decides the screen.
 */
export function inviteLinkAction(input: {
  rawCode: unknown;
  sessionStatus: 'loading' | 'signed-out' | 'signed-in';
}): InviteLinkAction {
  if (input.sessionStatus === 'loading') return { kind: 'wait' };
  if (input.sessionStatus === 'signed-in' || typeof input.rawCode !== 'string') {
    return { kind: 'open', storeCode: null, href: INVITE_LINK_LANDING_HREF };
  }
  const code = inviteCodeFromText(input.rawCode);
  return {
    kind: 'open',
    storeCode: isPlausibleReferralCode(code) ? code : null,
    href: INVITE_LINK_LANDING_HREF,
  };
}

// --- Profile row --------------------------------------------------------------

export type Settled<T> = { ok: true; value: T } | { ok: false; error: unknown };

/** The Settings "Invite friends" row. */
export interface InviteFriendsRow {
  visible: boolean;
  seatsLeft: number;
  /** The talent earned the Founding Talent tag (referral contract). */
  founding: boolean;
}

/**
 * The row shows only once GET /me/referrals answered: an old server (404),
 * another role (403) or no connection keeps it hidden.
 */
export function inviteFriendsRowFrom(result: Settled<OwnReferrals>): InviteFriendsRow {
  return result.ok
    ? { visible: true, seatsLeft: result.value.seatsLeft, founding: result.value.foundingTalent }
    : { visible: false, seatsLeft: 0, founding: false };
}

// --- Seat earned --------------------------------------------------------------

/** What the screen last showed this account (stored on the device). */
export interface SeatsSeen {
  userId: string;
  seatsTotal: number;
}

/** A small celebration when seats grew since this account's last visit. */
export function seatCelebration(
  seen: SeatsSeen | null,
  userId: string,
  seatsTotal: number,
): { celebrate: boolean; earned: number } {
  if (!seen || seen.userId !== userId) return { celebrate: false, earned: 0 };
  const earned = seatsTotal - seen.seatsTotal;
  return earned > 0 ? { celebrate: true, earned } : { celebrate: false, earned: 0 };
}

// --- Sharing ----------------------------------------------------------------

/** The `channel` of the `invite_shared` event in the plan. */
export const INVITE_SHARE_CHANNELS = {
  WhatsApp: 'whatsapp',
  System: 'system',
  Copy: 'copy',
} as const;
export type InviteShareChannel = (typeof INVITE_SHARE_CHANNELS)[keyof typeof INVITE_SHARE_CHANNELS];

const WHATSAPP_SEND_URL = 'whatsapp://send?text=';

export function whatsappShareUrl(message: string): string {
  return `${WHATSAPP_SEND_URL}${encodeURIComponent(message)}`;
}

/** The fixed, friendly share text; `{{link}}` is the invite link. */
export function inviteShareMessageKey(): string {
  return 'referral.invite.shareMessage';
}

// --- Invitees -----------------------------------------------------------------

const INVITEE_STATUS_KEYS: Record<ReferralInviteeStatus, string> = {
  JOINED: 'referral.invite.status.joined',
  PROFILE_DONE: 'referral.invite.status.profileDone',
  VERIFIED: 'referral.invite.status.verified',
};

export function inviteeStatusKey(status: ReferralInviteeStatus): string {
  return INVITEE_STATUS_KEYS[status];
}

/** The generic label for an invitee with no first name ("New talent"). */
export const INVITEE_NAME_FALLBACK_KEY = 'referral.invite.inviteeFallbackName';

/**
 * The name a row and its avatar show: the invitee's first name, or the
 * generic label (`firstName` is null until they give one), so the avatar's
 * initials never read a null.
 */
export function inviteeDisplayName(firstName: string | null, fallback: string): string {
  const name = firstName?.trim();
  return name ? name : fallback;
}
