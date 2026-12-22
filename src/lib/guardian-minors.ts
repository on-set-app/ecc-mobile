// Relative imports: jest's logic project resolves no path aliases.
import type { GuardianConsentStatus } from '../shared/dto/guardian';
import { RoleAgeGroups, Roles, type RoleAgeGroup } from '../shared/enums';

import { GUARDIAN_SETUP_ROUTE, TALENT_ONBOARDING_ROUTE } from './auth-routes';
import { isMinorApplicant } from './role-fit';

// =============================================================================
// Guardian-managed minors (contract B7): what each screen shows, decided in
// one place. Every decision takes the server's switch (`guardianMinors`,
// src/store/public-features.ts). With it off — production until a safety and
// legal check — each one answers exactly as the app did before B7: no
// Parent / guardian choice, no guardian setup, no KID role, no new marks.
// guardian-minors.test.ts holds that.
//
// A guardian account is the adult's own (role TALENT, `user.guardian`). It
// holds one profile, the child's, and everything about that child goes
// through it: applications, offers and messages. Nobody contacts the child.
// =============================================================================

export const GUARDIAN_ERROR_CODES = {
  /** 409 from POST /talents/me: a guardian account makes its profile by guardian setup. */
  SetupRequired: 'GUARDIAN_SETUP_REQUIRED',
  /** 403 from guardian setup: this is not a guardian account. */
  AccountRequired: 'GUARDIAN_ACCOUNT_REQUIRED',
  /** 400 from guardian setup, `params.field "dob"`: not under 18, or in the future. */
  ChildAgeInvalid: 'GUARDIAN_CHILD_AGE_INVALID',
  /** 403 from either guardian route while the switch is off. */
  Unavailable: 'ACCOUNT_TYPE_UNAVAILABLE',
} as const satisfies Record<string, string>;

interface CodedError {
  readonly status?: number;
  readonly code?: string;
}

function codeOf(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const code = (error as CodedError).code;
  return typeof code === 'string' ? code : undefined;
}

/** POST /talents/me answered 409 GUARDIAN_SETUP_REQUIRED. */
export function isGuardianSetupRequired(error: unknown): boolean {
  return codeOf(error) === GUARDIAN_ERROR_CODES.SetupRequired;
}

/** A guardian route answered 403 ACCOUNT_TYPE_UNAVAILABLE: the switch is off. */
export function isGuardianUnavailable(error: unknown): boolean {
  return codeOf(error) === GUARDIAN_ERROR_CODES.Unavailable;
}

/** The session is a guardian account, and the switch is on. */
export function isGuardianAccount(user: { readonly guardian?: boolean }, guardianMinors: boolean): boolean {
  return guardianMinors && user.guardian === true;
}

/**
 * Where a talent account without a profile makes one: a guardian account
 * sets up its child's profile, everyone else runs the talent wizard.
 */
export function talentProfileSetupRoute(
  user: { readonly role: string; readonly guardian?: boolean },
  guardianMinors: boolean,
): string {
  return user.role === Roles.TALENT && isGuardianAccount(user, guardianMinors)
    ? GUARDIAN_SETUP_ROUTE
    : TALENT_ONBOARDING_ROUTE;
}

/** The "Guardian-managed" mark on a profile, a search row or an applicant row. */
export function showsGuardianMark(
  view: { readonly guardianManaged?: boolean } | null | undefined,
  guardianMinors: boolean,
): boolean {
  return guardianMinors && view?.guardianManaged === true;
}

/**
 * The guardian named on a thread with a guardian-managed child ("via
 * Mona"): the producer's side only, where the contract sends the name.
 * Null when there is nothing to say.
 */
export function counterpartyGuardianName(
  counterparty: { readonly guardianManaged?: boolean; readonly guardianName?: string | null },
  guardianMinors: boolean,
): string | null {
  if (!showsGuardianMark(counterparty, guardianMinors)) return null;
  const name = counterparty.guardianName?.trim();
  return name ? name : null;
}

/**
 * An applicant row's marks. A guardian-managed child carries the calm
 * "Guardian-managed" mark. It stands in for the "Minor" warning only on a
 * role for minors (`ageGroup` KID); on an adult role, or a role not known
 * yet, the warning stays beside it. Any other minor keeps the warning.
 */
export function applicantMarks(
  talent: { readonly isMinor?: boolean; readonly ageYears?: number | null; readonly guardianManaged?: boolean },
  roleAgeGroup: RoleAgeGroup | null | undefined,
  guardianMinors: boolean,
): { readonly minorWarning: boolean; readonly guardianMark: boolean } {
  const guardianMark = showsGuardianMark(talent, guardianMinors);
  const calmOnly = guardianMark && roleAgeGroup === RoleAgeGroups.KID;
  return { minorWarning: !calmOnly && isMinorApplicant(talent), guardianMark };
}

/**
 * The age groups the role editor offers. Off: none (no picker; every save
 * says ADULT, as before). On: Adults 18+ and Guardian-managed minors only.
 */
export function roleAgeGroupOptions(guardianMinors: boolean): readonly RoleAgeGroup[] {
  return guardianMinors ? [RoleAgeGroups.ADULT, RoleAgeGroups.KID] : [];
}

// -----------------------------------------------------------------------------
// The guardian's own view of the child's profile: the consent status, said
// calmly. Consent follows the guardian's own ID verification, so every
// status but APPROVED points to it.
// -----------------------------------------------------------------------------

export interface GuardianConsentView {
  readonly titleKey: string;
  readonly bodyKey: string;
  /** Offer the ID verification flow. */
  readonly verify: boolean;
}

export function guardianConsentView(status: GuardianConsentStatus | undefined): GuardianConsentView | null {
  if (!status) return null;
  return {
    titleKey: `guardian.consent.${status}.title`,
    bodyKey: `guardian.consent.${status}.body`,
    verify: status !== 'APPROVED',
  };
}
