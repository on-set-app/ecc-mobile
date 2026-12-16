import { SetRoleInput } from './auth';
import {
  DEFAULT_SIGNUP_CONFIG,
  OwnReferrals,
  ReferralCheckResult,
  ReferralInvitee,
  SignupConfig,
  normalizeReferralCode,
} from './referral';
import { TalentPublicView } from './talent';
import { NotificationTypeValues } from '../enums';

// The mobile copy of the referral contract (docs/referral/CONTRACT.md) is a
// hand-port; these pin the parts the server and the app must agree on.

describe('normalizeReferralCode (contract §1)', () => {
  it.each([
    ['onset-7kq4 m2xa', '7KQ4M2XA'],
    ['AUC-THEATRE', 'AUCTHEATRE'],
    ['  ONSET-7KQ4M2XA  ', '7KQ4M2XA'],
    ['7kq4_m2xa', '7KQ4M2XA'],
    ['ONSET7KQ4M2XA', '7KQ4M2XA'],
    ['', ''],
  ])('%j → %j', (raw, normalised) => {
    expect(normalizeReferralCode(raw)).toBe(normalised);
  });

  it('drops only a leading ONSET', () => {
    expect(normalizeReferralCode('AB-ONSET')).toBe('ABONSET');
  });
});

describe('signup config (contract §2)', () => {
  it('defaults to not required and not paused', () => {
    expect(DEFAULT_SIGNUP_CONFIG).toEqual({
      talentReferralRequired: false,
      referralsPaused: false,
      referralsPausedMessage: null,
    });
  });

  it('parses the paused message in both languages', () => {
    const parsed = SignupConfig.parse({
      talentReferralRequired: true,
      referralsPaused: true,
      referralsPausedMessage: { en: 'Back soon', ar: 'راجعين قريب' },
    });
    expect(parsed.referralsPausedMessage?.ar).toBe('راجعين قريب');
  });
});

describe('code check (contract §3)', () => {
  it('reads a valid personal code', () => {
    const parsed = ReferralCheckResult.parse({
      valid: true,
      code: '7KQ4M2XA',
      displayCode: 'ONSET-7KQ4M2XA',
      kind: 'PERSONAL',
      inviterFirstName: 'Mona',
      inviterPhotoUrl: null,
      partnerName: null,
    });
    expect(parsed.valid && parsed.inviterFirstName).toBe('Mona');
  });

  it.each(['NOT_FOUND', 'USED_UP', 'EXPIRED', 'REVOKED', 'PAUSED'])('reads reason %s', (reason) => {
    expect(ReferralCheckResult.safeParse({ valid: false, reason }).success).toBe(true);
  });

  it('refuses an unknown reason', () => {
    expect(ReferralCheckResult.safeParse({ valid: false, reason: 'NOPE' }).success).toBe(false);
  });
});

describe('POST /auth/role (contract §4)', () => {
  it('accepts referralCode and deviceId for a talent', () => {
    const parsed = SetRoleInput.parse({
      role: 'TALENT',
      accountType: 'ADULT_TALENT',
      referralCode: 'ONSET-7KQ4M2XA',
      deviceId: 'device-1',
    });
    expect(parsed.referralCode).toBe('ONSET-7KQ4M2XA');
  });

  it('caps the code at 40 characters and the device id at 128', () => {
    expect(SetRoleInput.safeParse({ role: 'TALENT', referralCode: 'A'.repeat(41) }).success).toBe(false);
    expect(SetRoleInput.safeParse({ role: 'TALENT', deviceId: 'd'.repeat(129) }).success).toBe(false);
  });
});

describe('own referrals and rewards (contract §5, §6)', () => {
  it('reads the example payload', () => {
    const parsed = OwnReferrals.parse({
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
      invitees: [
        { id: 'u1', firstName: 'Omar', photoUrl: null, joinedAt: '2026-12-16T10:00:00.000Z', status: 'JOINED' },
      ],
    });
    expect(parsed.invitees[0]?.status).toBe('JOINED');
  });

  it('reads an invitee with no first name (firstName is nullable)', () => {
    const invitee = {
      id: 'u2',
      firstName: null,
      photoUrl: null,
      joinedAt: '2026-12-16T10:00:00.000Z',
      status: 'JOINED',
    };
    expect(ReferralInvitee.parse(invitee).firstName).toBeNull();
  });

  it('knows the seat-earned notification type', () => {
    expect(NotificationTypeValues).toContain('REFERRAL_SEAT_EARNED');
  });

  it('keeps foundingTalent optional on the talent view (old servers)', () => {
    expect(TalentPublicView.shape.foundingTalent.safeParse(undefined).success).toBe(true);
    expect(TalentPublicView.shape.foundingTalent.safeParse(true).success).toBe(true);
  });
});
