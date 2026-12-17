import AsyncStorage from '@react-native-async-storage/async-storage';

import type { TalentCategory } from '../shared/enums';
import type { SkillPick } from '../shared/dto/talent';

// =============================================================================
// Pre-auth funnel state (ON-SET Phase 3).
// -----------------------------------------------------------------------------
// The sign-up draft. Round 4 set 2 (email-first): account type + consent and
// the name are collected BEFORE the account exists (between the two code
// verifies); a talent's categories and skills right after it, before the
// profile wizard. Every selection lives in AsyncStorage: the screens unmount
// as the user moves back and forth, and the app may be closed mid-flow.
// Cleared on successful profile create and on clearSession.
// =============================================================================

const FUNNEL_KEY = 'ecc.funnel.v1';

export type FunnelAccountChoice = 'adult' | 'agent';

/** Consent versions; written by the retired account-type step, kept for old drafts. */
export interface SignupConsentDraft {
  termsVersion: string;
  privacyVersion: string;
}

export interface FunnelState {
  /** The account's role, written when a new account reaches the name step. */
  acct: FunnelAccountChoice;
  /** The address this draft was written for; another address starts clean. */
  email?: string;
  /** Present once the consent box was ticked for `email`. */
  consent?: SignupConsentDraft;
  /** Canonical category enum values picked on the cats screen. */
  categories: TalentCategory[];
  /** Canonical Arabic skill values + optional level (skills accordion). */
  skills: SkillPick[];
  /** Legal name from the name step (or Apple) — saved with PATCH /me; read by the profile wizard. */
  fullName: string;
  /** Optional working name — sent as TalentProfile.stageName at create. */
  stageName?: string;
  /**
   * The talent's Referral code field on the join screen, as typed (referral
   * contract §4). Sent normalised with the sign-up (Sign up with email reads
   * it here).
   */
  referralCode?: string;
}

const EMPTY: FunnelState = {
  acct: 'adult',
  categories: [],
  skills: [],
  fullName: '',
};

export async function getFunnel(): Promise<FunnelState> {
  try {
    const raw = await AsyncStorage.getItem(FUNNEL_KEY);
    if (!raw) return { ...EMPTY };
    const parsed = JSON.parse(raw) as Partial<FunnelState>;
    return { ...EMPTY, ...parsed };
  } catch {
    return { ...EMPTY };
  }
}

export async function patchFunnel(patch: Partial<FunnelState>): Promise<FunnelState> {
  const current = await getFunnel();
  const next = { ...current, ...patch };
  try {
    await AsyncStorage.setItem(FUNNEL_KEY, JSON.stringify(next));
  } catch {
    // Storage failure degrades to in-memory-only for this screen; the
    // funnel still works, it just won't survive a bundle reload.
  }
  return next;
}

export async function clearFunnel(): Promise<void> {
  try {
    await AsyncStorage.removeItem(FUNNEL_KEY);
  } catch {
    // Best-effort — stale funnel state is harmless (overwritten next run).
  }
}
