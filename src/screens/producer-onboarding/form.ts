import type { ProducerProfileDraft } from '@/src/lib/producer-profile-form';
import type { ProducerAccountGroup, SocialPlatform } from '@/src/shared/enums';
import type { EgyptGovernorate } from '@/src/shared/taxonomy/egypt';

// The producer sign-up wizard's form, shared by its screen and its steps.

export interface ProducerOnboardingForm extends ProducerProfileDraft {
  /** The group picked on the first step. */
  group: ProducerAccountGroup | null;
  /** The type picked on the type step (set 3); null when it was skipped. */
  accountTypeKey: string | null;
  companyName: string;
  contactName: string;
  jobTitle: string;
  governorate: EgyptGovernorate | null;
  city: string | null;
  website: string;
  /** Digits typed after the "+20 " prefix. */
  phone: string;
  about: string;
  socialRaw: Partial<Record<SocialPlatform, string>>;
  /**
   * A logo picked on the profile step, still on the device: it is uploaded
   * once the profile exists (the presign needs one).
   */
  logoUri: string | null;
}

export const INITIAL_PRODUCER_FORM: ProducerOnboardingForm = {
  group: null,
  accountTypeKey: null,
  companyName: '',
  contactName: '',
  jobTitle: '',
  governorate: null,
  city: null,
  website: '',
  phone: '',
  about: '',
  socialRaw: {},
  logoUri: null,
};

export type PatchProducerForm = <K extends keyof ProducerOnboardingForm>(
  key: K,
  value: ProducerOnboardingForm[K],
) => void;
