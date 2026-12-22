import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';

import { checkReferralCode, loadSignupConfig } from '@/src/lib/referral-client';
import {
  REFERRAL_CHECK_DEBOUNCE_MS,
  checkStateFromResult,
  checkStateNote,
  currentCheckState,
  inviteCodeFromText,
  localCheckState,
  pausedConfigNote,
  referralFailureFieldNote,
  referralFailureNote,
  referralFieldRequired,
  referralFieldVisible,
  referralDraftValue,
  referralPrefill,
  referralSubmitIssue,
  type AppLanguage,
  type FieldNote,
  type ReferralCheckState,
  type ReferralFailure,
} from '@/src/lib/referral-signup';
import { useDebouncedValue } from '@/src/lib/use-debounced-value';
import { DEFAULT_SIGNUP_CONFIG, normalizeReferralCode, type SignupConfig } from '@/src/shared/dto/referral';
import { getFunnel, patchFunnel } from '@/src/store/funnel';
import { getPendingInvite } from '@/src/store/referral';

// =============================================================================
// The Referral code field's state (referral contract §2–§4), shared by
// Create account (app/auth/signup.tsx) and Choose your account (app/role.tsx). The decisions are in
// src/lib/referral-signup.ts; this wires them to React, the network and the
// device:
//   * GET /public/signup-config once (failure → not required);
//   * the field pre-filled from the draft, else from an invite link
//     (referralPrefill);
//   * a debounced GET /referrals/:code while it is shown;
//   * the line under it: a refusal from Create account first, then the
//     check, then "sign-ups are paused", else the helper.
// =============================================================================

const PERSIST_DEBOUNCE_MS = 400;

export interface ReferralField {
  visible: boolean;
  /** The server requires a code (or a refusal revealed the field): no "(optional)". */
  required: boolean;
  value: string;
  setValue: (next: string) => void;
  /** The line under the field, or null for the default helper. */
  note: FieldNote | null;
  /** Fill the field from the clipboard (a code or an invite link). */
  paste: () => Promise<void>;
  /** Before Create account: false (and the reason shown) when it can't go. */
  validateForSubmit: () => boolean;
  /** A refusal from POST /auth/account-type; reveals the field. */
  applyFailure: (failure: ReferralFailure) => FieldNote;
  /** The field as POST /auth/account-type will send it (normalised). */
  code: string;
  /** Whether the user has typed in (or pasted into) the field. */
  edited: () => boolean;
  /** The draft and invite link have been read: `code` holds what they pre-fill. */
  ready: boolean;
}

export function useReferralField(options: {
  isTalent: boolean;
  lang: AppLanguage;
  /** Keep the field in the sign-up draft, where Choose your account reads it. */
  persistToDraft: boolean;
  /** Show the field to a talent even when the server does not require a code. */
  alwaysForTalent?: boolean;
}): ReferralField {
  const { isTalent, lang, persistToDraft, alwaysForTalent = false } = options;
  const [config, setConfig] = useState<SignupConfig>(DEFAULT_SIGNUP_CONFIG);
  const [revealed, setRevealed] = useState(false);
  const [value, setRawValue] = useState('');
  const [hydrated, setHydrated] = useState(false);
  // The server's answer for one code; what the field shows is derived below.
  const [answer, setAnswer] = useState<{ code: string; state: ReferralCheckState } | null>(null);
  const [submitNote, setSubmitNote] = useState<FieldNote | null>(null);
  // Set by the first keystroke: a late restore must not undo it.
  const edited = useRef(false);

  const visible = referralFieldVisible({ isTalent, config, revealed, alwaysForTalent });
  const required = referralFieldRequired({ isTalent, config, revealed });
  const code = normalizeReferralCode(value);
  const debouncedCode = useDebouncedValue(code, REFERRAL_CHECK_DEBOUNCE_MS);
  const localState = localCheckState(debouncedCode);
  const check = currentCheckState({ code, debouncedCode, localState, answer });

  useEffect(() => {
    let cancelled = false;
    void loadSignupConfig().then((next) => {
      if (!cancelled) setConfig(next);
    });
    void Promise.all([getFunnel(), getPendingInvite()]).then(([draft, invite]) => {
      if (cancelled) return;
      const prefill = referralPrefill({
        edited: edited.current,
        draftCode: draft.referralCode,
        pendingInvite: invite,
      });
      if (prefill !== null) setRawValue(prefill);
      setHydrated(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!persistToDraft || !hydrated) return;
    const handle = setTimeout(() => {
      void patchFunnel({ referralCode: referralDraftValue(value, edited.current) });
    }, PERSIST_DEBOUNCE_MS);
    return () => clearTimeout(handle);
  }, [persistToDraft, hydrated, value]);

  // The check runs only while the field is shown, for a code that could be
  // one. A newer keystroke drops an older answer.
  const needsCheck = visible && localState === null;
  useEffect(() => {
    if (!needsCheck) return;
    let cancelled = false;
    checkReferralCode(debouncedCode)
      .then((result) => {
        if (!cancelled) setAnswer({ code: debouncedCode, state: checkStateFromResult(debouncedCode, result) });
      })
      .catch(() => {
        if (!cancelled) setAnswer({ code: debouncedCode, state: { kind: 'unknown', code: debouncedCode } });
      });
    return () => {
      cancelled = true;
    };
  }, [needsCheck, debouncedCode]);

  const setValue = (next: string) => {
    edited.current = true;
    setRawValue(next);
    setSubmitNote(null);
  };

  const paste = async () => {
    try {
      const text = await Clipboard.getStringAsync();
      const pasted = inviteCodeFromText(text);
      if (pasted) setValue(pasted);
    } catch {
      /* nothing to paste */
    }
  };

  const validateForSubmit = (): boolean => {
    const issue = referralSubmitIssue({ visible, required, state: check }, lang);
    setSubmitNote(issue);
    return issue === null;
  };

  const applyFailure = (failure: ReferralFailure): FieldNote => {
    setRevealed(true);
    setSubmitNote(referralFailureFieldNote(failure, lang, value));
    return referralFailureNote(failure, lang);
  };

  const note = visible
    ? (submitNote ?? checkStateNote(check, lang) ?? pausedConfigNote(config, lang))
    : null;

  return {
    visible,
    required,
    value,
    setValue,
    note,
    paste,
    validateForSubmit,
    applyFailure,
    code,
    edited: () => edited.current,
    ready: hydrated,
  };
}

