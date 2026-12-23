// Relative imports: jest's logic project resolves no path aliases.
import { rangeFit } from './role-look';

// =============================================================================
// Applicant fit — the one line on the applicant page that says how a person
// sits against the role ("Age and height fit the role").
// -----------------------------------------------------------------------------
// Only from data the page already shows, and only what is known:
//   - a measure the role gives no range for is not mentioned;
//   - a measure the talent has not given (or does not show) is not
//     mentioned either: a gap is not a fit and not a miss;
//   - the age is used only when the producer is shown it: the application's
//     `ageYears` (the server leaves it out for a hidden or minor's age) AND
//     the profile's shown age. If either is missing, the age is unknown, so
//     the line can never hint at an age the talent hides.
// With nothing known the page says nothing.
// =============================================================================

export const FitMeasures = {
  Age: 'age',
  Height: 'height',
  Weight: 'weight',
} as const;

export type FitMeasure = (typeof FitMeasures)[keyof typeof FitMeasures];

const ORDER: readonly FitMeasure[] = [FitMeasures.Age, FitMeasures.Height, FitMeasures.Weight];

export interface ApplicantFitInput {
  /** The application's age, null when the server hides it. */
  readonly ageYears: number | null;
  /** False when the profile hides the age (or it is not loaded): age is unknown. */
  readonly ageShown: boolean;
  readonly heightCm: number | null;
  readonly weightKg: number | null;
}

export interface FitRole {
  readonly ageMin: number | null;
  readonly ageMax: number | null;
  readonly heightMinCm?: number | null;
  readonly heightMaxCm?: number | null;
  readonly weightMinKg?: number | null;
  readonly weightMaxKg?: number | null;
}

export interface ApplicantFit {
  /** Known and inside the role's range, in age, height, weight order. */
  readonly fits: readonly FitMeasure[];
  /** Known and outside it. */
  readonly outside: readonly FitMeasure[];
}

/** How the applicant sits against the role, or null when nothing is known. */
export function applicantFit(talent: ApplicantFitInput, role: FitRole): ApplicantFit | null {
  const age = talent.ageShown ? talent.ageYears : null;
  const marks: Record<FitMeasure, ReturnType<typeof rangeFit>> = {
    age: rangeFit(age, role.ageMin, role.ageMax),
    height: rangeFit(talent.heightCm, role.heightMinCm ?? null, role.heightMaxCm ?? null),
    weight: rangeFit(talent.weightKg, role.weightMinKg ?? null, role.weightMaxKg ?? null),
  };
  const fits = ORDER.filter((m) => marks[m] === 'in');
  const outside = ORDER.filter((m) => marks[m] === 'below' || marks[m] === 'above');
  if (fits.length === 0 && outside.length === 0) return null;
  return { fits, outside };
}

/** The i18n key of "<measures> fit the role", one per combination. */
export function fitsKey(fits: readonly FitMeasure[]): string | null {
  if (fits.length === 0) return null;
  const has = (m: FitMeasure) => fits.includes(m);
  if (fits.length === 3) return 'applications.fit.fitsAll';
  if (fits.length === 1) return `applications.fit.fits_${fits[0]}`;
  if (has(FitMeasures.Age) && has(FitMeasures.Height)) return 'applications.fit.fits_ageHeight';
  if (has(FitMeasures.Age) && has(FitMeasures.Weight)) return 'applications.fit.fits_ageWeight';
  return 'applications.fit.fits_heightWeight';
}

/** The line's keys: what fits first, then each measure outside the range. */
export function fitLineKeys(fit: ApplicantFit | null): string[] {
  if (!fit) return [];
  const fits = fitsKey(fit.fits);
  return [...(fits ? [fits] : []), ...fit.outside.map((m) => `applications.fit.outside_${m}`)];
}
