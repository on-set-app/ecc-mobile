import { useEffect, useRef, useState, type RefObject } from 'react';
import type { ScrollViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { chooseAccountType } from '@/src/lib/auth-client';
import { createProfileWithReferral, setupReferralCode } from '@/src/lib/referral-profile-create';
import type { AppLanguage } from '@/src/lib/referral-signup';
import { useReferralField, type ReferralField } from '@/src/screens/auth/useReferralField';

// =============================================================================
// The referral code where the talent's profile is created (the setup's
// categories step; referral contract §4). The decisions are in
// src/lib/referral-profile-create.ts; this wires them to the screen.
//   * The basics step's Referral code (optional) field keeps its code in the
//     sign-up draft. This field starts from it (or from an invite link the
//     basics field was never shown with), and Continue sends that code with
//     POST /auth/account-type before the profile create. A field cleared by
//     hand stays cleared: nothing is sent.
//   * The field here stays hidden until a call refuses the code (or POST
//     /talents/me asks for one), then shows at the end of the form, scrolled
//     into view, with the refusal under it. Continue sends the corrected
//     code (once per code) and creates the profile again.
// =============================================================================

export type ProfileReferralResult<T> =
  | { kind: 'created'; profile: T }
  /** Stopped for the field; `formKey` is a refusal to say above Continue. */
  | { kind: 'stopped'; formKey: string | null };

export interface ProfileReferral {
  field: ReferralField;
  /**
   * Before Continue's calls: false (reason under the field) when it can't go,
   * or while the draft's code is still being read.
   */
  validate: () => boolean;
  create: <T>(createProfile: () => Promise<T>) => Promise<ProfileReferralResult<T>>;
}

export function useProfileReferral(
  lang: AppLanguage,
  scrollRef: RefObject<ScrollViewInstance | null>,
): ProfileReferral {
  const [asked, setAsked] = useState(false);
  const field = useReferralField({ isTalent: asked, lang, persistToDraft: false });
  const reduceMotion = useReducedMotion();
  // Codes the type call already took: never sent twice.
  const sentCodes = useRef(new Set<string>());

  useEffect(() => {
    if (!field.visible) return;
    // After the field has been laid out, so the end includes it.
    const frame = requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: !reduceMotion }));
    return () => cancelAnimationFrame(frame);
  }, [field.visible, reduceMotion, scrollRef]);

  const create = async <T>(createProfile: () => Promise<T>): Promise<ProfileReferralResult<T>> => {
    const outcome = await createProfileWithReferral({
      referralCode: setupReferralCode(field.code),
      sentCodes: sentCodes.current,
      chooseAccountType,
      onCodeSent: (code) => sentCodes.current.add(code),
      createProfile,
    });
    if (outcome.kind === 'created') return outcome;
    setAsked(true);
    const note = field.applyFailure(outcome.failure);
    return { kind: 'stopped', formKey: note.tone === 'form' && 'key' in note ? note.key : null };
  };

  return { field, validate: () => field.ready && field.validateForSubmit(), create };
}
