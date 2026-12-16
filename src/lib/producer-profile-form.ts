import { phoneInputToE164 } from './phone-input';

// =============================================================================
// The producer sign-up profile step, checked field by field (round 4, F).
// Returns copy keys per field — the screen translates them and useFormErrors
// decides when each is shown. Pure.
// =============================================================================

export const PRODUCER_PROFILE_FIELDS = ['companyName', 'location', 'website', 'phone'] as const;

export type ProducerProfileField = (typeof PRODUCER_PROFILE_FIELDS)[number];

export const PRODUCER_PROFILE_ERROR_COPY = {
  companyName: 'producerWizard.errors.companyName',
  location: 'producerWizard.errors.location',
  website: 'producerWizard.errors.website',
  phone: 'validation.phone.invalidFormat',
} as const satisfies Record<ProducerProfileField, string>;

/** The shortest company or trading name the server takes. */
export const COMPANY_NAME_MIN = 2;

interface ProducerProfileInput {
  readonly companyName: string;
  readonly governorate: string | null;
  readonly city: string | null;
  readonly website: string;
  /** Digits after the "+20 " prefix. */
  readonly phone: string;
}

/** An optional link: empty is fine, anything typed has to parse as a URL. */
export function isOptionalUrlValid(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length === 0) return true;
  try {
    new URL(trimmed);
    return true;
  } catch {
    return false;
  }
}

/** Copy keys for every field that is missing or wrong right now. */
export function producerProfileIssues(
  input: ProducerProfileInput,
): Partial<Record<ProducerProfileField, string>> {
  const issues: Partial<Record<ProducerProfileField, string>> = {};
  if (input.companyName.trim().length < COMPANY_NAME_MIN) {
    issues.companyName = PRODUCER_PROFILE_ERROR_COPY.companyName;
  }
  if (!input.governorate || !input.city) issues.location = PRODUCER_PROFILE_ERROR_COPY.location;
  if (!isOptionalUrlValid(input.website)) issues.website = PRODUCER_PROFILE_ERROR_COPY.website;
  if (phoneInputToE164(input.phone) === null) issues.phone = PRODUCER_PROFILE_ERROR_COPY.phone;
  return issues;
}
