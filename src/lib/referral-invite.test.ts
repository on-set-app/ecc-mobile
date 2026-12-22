import type { OwnReferrals } from '../shared/dto/referral';

import {
  INVITE_SHARE_CHANNELS,
  inviteFriendsRowFrom,
  inviteLinkAction,
  inviteShareMessageKey,
  INVITEE_NAME_FALLBACK_KEY,
  inviteeDisplayName,
  inviteeStatusKey,
  seatCelebration,
  whatsappShareUrl,
} from './referral-invite';
import { INVITE_FRIENDS_ROUTE } from './referral-routes';

// The app's tsconfig has no Node types; Jest runs this under Node, so the two
// modules it reads files with are typed here, narrowly (as in notice-route.test).
interface FsLike {
  existsSync(path: string): boolean;
  readFileSync(path: string, encoding: 'utf8'): string;
}
interface PathLike {
  join(...parts: string[]): string;
}
declare const __dirname: string;
declare function require(id: 'fs'): FsLike;
declare function require(id: 'path'): PathLike;
const { existsSync, readFileSync } = require('fs');
const { join } = require('path');

const OWN: OwnReferrals = {
  code: '7KQ4M2XA',
  displayCode: 'ONSET-7KQ4M2XA',
  link: 'https://on-set.app/i/7KQ4M2XA',
  status: 'ACTIVE',
  seatsTotal: 5,
  seatsUsed: 2,
  seatsLeft: 3,
  seatsCap: 20,
  qualifiedCount: 1,
  foundingTalent: false,
  invitees: [],
};

describe('invite links (onset://i/<code>, https://on-set.app/i/<code>)', () => {
  it('waits for the session', () => {
    expect(inviteLinkAction({ rawCode: '7KQ4M2XA', sessionStatus: 'loading' })).toEqual({ kind: 'wait' });
  });

  it('keeps the normalised code for a signed-out visitor and opens the app', () => {
    expect(inviteLinkAction({ rawCode: 'onset-7kq4m2xa', sessionStatus: 'signed-out' })).toEqual({
      kind: 'open',
      storeCode: '7KQ4M2XA',
      href: '/',
    });
  });

  it('just opens the app for someone already signed in', () => {
    expect(inviteLinkAction({ rawCode: '7KQ4M2XA', sessionStatus: 'signed-in' })).toEqual({
      kind: 'open',
      storeCode: null,
      href: '/',
    });
  });

  it.each([undefined, '', 'x', ['7KQ4M2XA', 'B']])('keeps nothing for %j', (rawCode) => {
    expect(inviteLinkAction({ rawCode, sessionStatus: 'signed-out' })).toEqual({
      kind: 'open',
      storeCode: null,
      href: '/',
    });
  });
});

describe('the Invite friends row on the profile', () => {
  it('shows once GET /me/referrals answered', () => {
    expect(inviteFriendsRowFrom({ ok: true, value: OWN })).toEqual({ visible: true, seatsLeft: 3, founding: OWN.foundingTalent });
  });

  it.each([
    { status: 404, code: 'NOT_FOUND' },
    { status: 403, code: 'FORBIDDEN_ROLE' },
    new Error('offline'),
  ])('stays hidden when the server does not have it (%j)', (error) => {
    expect(inviteFriendsRowFrom({ ok: false, error })).toEqual({ visible: false, seatsLeft: 0, founding: false });
  });
});

describe('seat earned celebration', () => {
  it('celebrates when seatsTotal grew since the last visit', () => {
    expect(seatCelebration({ userId: 'u1', seatsTotal: 5 }, 'u1', 6)).toEqual({ celebrate: true, earned: 1 });
  });

  it('stays quiet on the first visit', () => {
    expect(seatCelebration(null, 'u1', 6)).toEqual({ celebrate: false, earned: 0 });
  });

  it('stays quiet for another account on this device', () => {
    expect(seatCelebration({ userId: 'u0', seatsTotal: 1 }, 'u1', 6)).toEqual({ celebrate: false, earned: 0 });
  });

  it('stays quiet when nothing changed or seats went down', () => {
    expect(seatCelebration({ userId: 'u1', seatsTotal: 6 }, 'u1', 6).celebrate).toBe(false);
    expect(seatCelebration({ userId: 'u1', seatsTotal: 7 }, 'u1', 6).celebrate).toBe(false);
  });
});

describe('sharing', () => {
  it('opens WhatsApp with the message encoded', () => {
    expect(whatsappShareUrl('Join me: https://on-set.app/i/7KQ4M2XA')).toBe(
      'whatsapp://send?text=Join%20me%3A%20https%3A%2F%2Fon-set.app%2Fi%2F7KQ4M2XA',
    );
  });

  it('uses one fixed share text key', () => {
    expect(inviteShareMessageKey()).toBe('referral.invite.shareMessage');
  });

  it('names the channels the plan tracks', () => {
    expect(INVITE_SHARE_CHANNELS).toEqual({ WhatsApp: 'whatsapp', System: 'system', Copy: 'copy' });
  });
});

describe('invitee status words', () => {
  it.each([
    ['JOINED', 'referral.invite.status.joined'],
    ['PROFILE_DONE', 'referral.invite.status.profileDone'],
    ['VERIFIED', 'referral.invite.status.verified'],
  ] as const)('%s → %s', (status, key) => {
    expect(inviteeStatusKey(status)).toBe(key);
  });
});

describe('an invitee\'s name', () => {
  const fallback = 'New talent';

  it('is their first name', () => {
    expect(inviteeDisplayName('Omar', fallback)).toBe('Omar');
  });

  it.each([null, '', '   '])('falls back to the generic label for %p', (firstName) => {
    expect(inviteeDisplayName(firstName, fallback)).toBe(fallback);
  });

  it('reads the fallback from its own copy key', () => {
    expect(INVITEE_NAME_FALLBACK_KEY).toBe('referral.invite.inviteeFallbackName');
  });
});

describe('routes', () => {
  it('keeps the Invite friends route stable (notifications point at it)', () => {
    expect(INVITE_FRIENDS_ROUTE).toBe('/invite-friends');
  });
});

// There are no screen render tests in this app, so the source is the contract
// (as in modal-routes.test): the link route keeps the code, and the field
// reads it back to pre-fill itself.
describe('invite link pre-fill wiring', () => {
  const ROOT = join(__dirname, '..', '..');

  it('answers /i/<code> with a route that keeps the code', () => {
    const route = join(ROOT, 'app', 'i', '[code].tsx');
    expect(existsSync(route)).toBe(true);
    const source = readFileSync(route, 'utf8');
    expect(source).toMatch(/\binviteLinkAction\b/);
    expect(source).toMatch(/\bsetPendingInvite\b/);
  });

  it('pre-fills the Referral code field from the kept code', () => {
    const source = readFileSync(join(ROOT, 'src', 'screens', 'auth', 'useReferralField.ts'), 'utf8');
    expect(source).toMatch(/\bgetPendingInvite\b/);
  });
});
