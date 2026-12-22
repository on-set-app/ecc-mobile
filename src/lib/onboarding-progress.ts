// =============================================================================
// Talent setup progress (T-05).
// -----------------------------------------------------------------------------
// The setup's step and the Basics form are stored, so a refresh — or, on a
// phone, the OS reclaiming the app — costs the user nothing they had typed,
// and a setup left half-way opens where it was (src/lib/setup-flow.ts).
//
// This module is the pure half: the shape that gets stored, and a parser
// that refuses to trust it. Stored JSON is the one input nobody validates —
// it survives app upgrades, so it can be a shape two versions old.
// =============================================================================

export interface TalentBasicsDraft {
  /** As typed; starts from the sign-up name. */
  displayName: string;
  /** YYYY-MM-DD, or '' when unpicked. */
  dob: string;
  gender: string | null;
  governorate: string | null;
  /** The city picked with the governorate (optional on the server). */
  city: string | null;
  /** As typed; normalised to E.164 only when sent. */
  phone: string;
  heightCm: string;
  /** The playing age range, as typed: both or neither. */
  playingAgeMin: string;
  playingAgeMax: string;
}

export interface TalentOnboardingProgress {
  /** Index into TALENT_SETUP_STEPS (src/lib/setup-flow.ts). */
  step: number;
  basics: TalentBasicsDraft;
}

export const EMPTY_BASICS_DRAFT: TalentBasicsDraft = {
  displayName: '',
  dob: '',
  gender: null,
  governorate: null,
  city: null,
  phone: '',
  heightCm: '',
  playingAgeMin: '',
  playingAgeMax: '',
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
 * `stepCount` clamps the step: a build that drops a step must not strand a
 * returning user on an index that no longer exists. A step past the end
 * becomes the last one — the closest thing to where they were — rather than
 * dropping them back at the beginning of a form they already filled in.
 *
 * A draft from the build before (`typedName`, `weightKg`) is read too: its
 * typed name becomes the display name, and the weight, which sign-up no
 * longer asks, is left for the profile.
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
      displayName: asText(basics.displayName) || asText(basics.typedName),
      dob: asText(basics.dob),
      gender: asTextOrNull(basics.gender),
      governorate: asTextOrNull(basics.governorate),
      city: asTextOrNull(basics.city),
      phone: asText(basics.phone),
      heightCm: asText(basics.heightCm),
      playingAgeMin: asText(basics.playingAgeMin),
      playingAgeMax: asText(basics.playingAgeMax),
    },
  };
}

export function serialiseProgress(progress: TalentOnboardingProgress): string {
  return JSON.stringify(progress);
}
