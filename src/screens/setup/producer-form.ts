import type { ProducerProfileDraft } from '@/src/lib/producer-profile-form';
import type { ProducerAccountGroup, SocialPlatform } from '@/src/shared/enums';
import type { EgyptGovernorate } from '@/src/shared/taxonomy/egypt';

// The producer setup form (app/producer-onboarding.tsx), shared by its
// screen and its parts.

export interface ProducerSetupForm extends ProducerProfileDraft {
  /** The group picked in the account type field. */
  group: ProducerAccountGroup | null;
  /** The type picked with it (set 3); null when the group has one. */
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
  portfolioLink: string;
  /**
   * A logo picked on the form, still on the device: it is uploaded once the
   * profile exists (the presign needs one).
   */
  logoUri: string | null;
}

export const INITIAL_PRODUCER_FORM: ProducerSetupForm = {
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
  portfolioLink: '',
  logoUri: null,
};

export type PatchProducerForm = <K extends keyof ProducerSetupForm>(
  key: K,
  value: ProducerSetupForm[K],
) => void;
