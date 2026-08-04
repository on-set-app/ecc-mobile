import AsyncStorage from '@react-native-async-storage/async-storage';

import type { TalentCategory } from '../shared/enums';
import type { SkillPick } from '../shared/dto/talent';

// =============================================================================
// Pre-auth funnel state (ON-SET Phase 3).
// -----------------------------------------------------------------------------
// The welcome → cats → skills → signup funnel runs BEFORE an account exists,
// and the in-funnel language toggle reloads the whole JS bundle (RTL flip),
// so every selection lives in AsyncStorage — component state would be wiped
// mid-funnel. Cleared on successful profile create and on clearSession.
// =============================================================================

const FUNNEL_KEY = 'ecc.funnel.v1';

export type FunnelAccountChoice = 'adult' | 'agent';

export interface FunnelState {
  acct: FunnelAccountChoice;
  /** Canonical category enum values picked on the cats screen. */
  categories: TalentCategory[];
  /** Canonical Arabic skill values + optional level (skills accordion). */
  skills: SkillPick[];
  /** Legal name entered on signup — sent as OtpVerifyInput.signup.fullName. */
  fullName: string;
  /** Optional working name — sent as TalentProfile.stageName at create. */
  stageName?: string;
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
