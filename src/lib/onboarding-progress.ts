// =============================================================================
// Talent onboarding progress (T-05).
// -----------------------------------------------------------------------------
// The wizard kept its step and the Basics form in component state, so a
// refresh — or, on a phone, the OS reclaiming the app — cost the user
// everything they had typed:
//
//   (a) refreshing on Basics wiped date of birth, height and weight;
//   (b) refreshing on Photos or Verify landed on Home, silently skipping the
//       rest of onboarding with nothing offering to resume;
//   (c) opening the wizard again asked for Basics a second time and then
//       threw them away, because the profile already existed (409).
//
// This module is the pure half: the shape that gets stored, and a parser
// that refuses to trust it. Stored JSON is the one input nobody validates —
// it survives app upgrades, so it can be a shape two versions old.
// =============================================================================

export interface TalentBasicsDraft {
  /** YYYY-MM-DD, or '' when unpicked. */
  dob: string;
  gender: string | null;
  governorate: string | null;
  /** Only used when neither funnel name is available. */
  typedName: string;
  heightCm: string;
  weightKg: string;
  /** As typed; normalised to E.164 only when sent. */
  phone: string;
}

export interface TalentOnboardingProgress {
  /** Index into the wizard's step list. */
  step: number;
  basics: TalentBasicsDraft;
}

export const EMPTY_BASICS_DRAFT: TalentBasicsDraft = {
  dob: '',
  gender: null,
  governorate: null,
  typedName: '',
  heightCm: '',
  weightKg: '',
  phone: '',
};

function asText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asTextOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

/**
 * Read stored progress, or null when there is nothing usable.
 *
 * `stepCount` clamps the step: a build that drops a wizard step must not
 * strand a returning user on an index that no longer exists. A step past the
 * end becomes the last one — the closest thing to where they were — rather
 * than dropping them back at the beginning of a form they already filled in.
 */
export function parseProgress(
  raw: string | null | undefined,
  stepCount: number,
): TalentOnboardingProgress | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const row = value as Record<string, unknown>;

  const rawStep = row.step;
  if (typeof rawStep !== 'number' || !Number.isFinite(rawStep)) return null;
  const step = Math.min(Math.max(Math.trunc(rawStep), 0), Math.max(stepCount - 1, 0));

  const basics = (
    typeof row.basics === 'object' && row.basics !== null ? row.basics : {}
  ) as Record<string, unknown>;

  return {
    step,
    basics: {
      dob: asText(basics.dob),
      gender: asTextOrNull(basics.gender),
      governorate: asTextOrNull(basics.governorate),
      typedName: asText(basics.typedName),
      heightCm: asText(basics.heightCm),
      weightKg: asText(basics.weightKg),
      phone: asText(basics.phone),
    },
  };
}

export function serialiseProgress(progress: TalentOnboardingProgress): string {
  return JSON.stringify(progress);
}

/** Saved UI progress can never stand in for a server-confirmed profile. */
export function initialTalentOnboardingStep(
  profileExists: boolean,
  progress: TalentOnboardingProgress | null,
): number {
  return profileExists ? Math.max(progress?.step ?? 0, 1) : 0;
}
