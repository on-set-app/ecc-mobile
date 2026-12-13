import type { ProducerCompanyType } from '@/src/shared/enums';
import type { EgyptGovernorate } from '@/src/shared/taxonomy/egypt';

// The producer sign-up wizard's form, shared by its screen and its steps.

export interface ProducerOnboardingForm {
  /** The group picked on step 1. */
  companyType: ProducerCompanyType | null;
  companyName: string;
  governorate: EgyptGovernorate | null;
  city: string | null;
  website: string;
  /** Digits typed after the "+20 " prefix. */
  phone: string;
}

/** Profile-step problems, each shown under its own field. */
export interface ProducerProfileErrors {
  companyName?: string;
  location?: string;
  website?: string;
  phone?: string;
}

/** Which error a form edit clears. */
export const PROFILE_ERROR_FOR_KEY: Partial<
  Record<keyof ProducerOnboardingForm, keyof ProducerProfileErrors>
> = {
  companyName: 'companyName',
  governorate: 'location',
  city: 'location',
  website: 'website',
  phone: 'phone',
};

export const INITIAL_PRODUCER_FORM: ProducerOnboardingForm = {
  companyType: null,
  companyName: '',
  governorate: null,
  city: null,
  website: '',
  phone: '',
};

export type PatchProducerForm = <K extends keyof ProducerOnboardingForm>(
  key: K,
  value: ProducerOnboardingForm[K],
) => void;
