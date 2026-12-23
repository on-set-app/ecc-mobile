import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useToast } from '@/src/design/components';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import {
  CONTENT_HIDDEN_BY_MODERATION_CODE,
  isAgeLocked,
  isLegacyHidden,
  privacyFormPatch,
  privacyPrefsOf,
  tapPrivacyPref,
  type PrivacyForm,
  type PrivacyForms,
  type PrivacyPrefs,
} from '@/src/lib/profile-visibility';
import { getOwnTalentProfile, updateTalentPrivacy } from '@/src/lib/talent-client';
import { knowsValueLists } from '@/src/lib/value-lists';
import type { TalentPublicView } from '@/src/shared/dto/talent';
import type { ProfileVisibility } from '@/src/shared/enums';
import { coerceProfileVisibility } from '@/src/shared/enums/value-mapping';

// =============================================================================
// The talent's Privacy & security form (P-10, UX phase B3a): who can see the
// profile, saved by "Save preferences", and the two "What producers see"
// switches, each saved on its tap like the other switches in Settings
// (PATCH /v1/talents/me/privacy, only what changed; tapPrivacyPref). Read on
// every focus, unless the visibility holds an unsaved pick or a save is
// under way. A refused visibility save keeps the pick on screen; a refused
// switch goes back. Either says why in a toast (an admin-hidden profile:
// only support can change it).
// =============================================================================

export type PrivacyFormLoad =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; profile: TalentPublicView };

const EMPTY_FORM: PrivacyForm = { visibility: null, prefs: null };

function formOf(profile: TalentPublicView): PrivacyForm {
  return { visibility: coerceProfileVisibility(profile.visibility), prefs: privacyPrefsOf(profile) };
}

export function usePrivacyForm(enabled: boolean) {
  const { t } = useTranslation();
  const toast = useToast();
  const [load, setLoad] = useState<PrivacyFormLoad>({ status: 'loading' });
  const [forms, setForms] = useState<PrivacyForms>({ saved: EMPTY_FORM, draft: EMPTY_FORM });
  const { saved, draft } = forms;
  // The visibility's Save, and a switch's own save: one at a time.
  const [saving, setSaving] = useState(false);
  const [prefSaving, setPrefSaving] = useState(false);
  const busyRef = useRef(false);
  const dirtyRef = useRef(false);
  const hasLoadedRef = useRef(false);

  const fetchProfile = useCallback(async () => {
    try {
      const profile = await getOwnTalentProfile();
      if (!busyRef.current && !dirtyRef.current) {
        setForms({ saved: formOf(profile), draft: formOf(profile) });
        setLoad({ status: 'ready', profile });
      }
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        setLoad({ status: 'error', message: apiErrorCopy(err, t, { fallbackKey: 'profile.errors.load' }) });
      }
    }
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      if (enabled) void fetchProfile();
    }, [enabled, fetchProfile]),
  );

  const profile = load.status === 'ready' ? load.profile : null;
  const knowsNewLists = profile ? knowsValueLists(profile) : true;
  const legacyHidden = profile ? isLegacyHidden(profile, knowsNewLists) : false;
  const patch = privacyFormPatch(saved, draft, { knowsNewLists, legacyHidden });

  const setVisibility = (visibility: ProfileVisibility) => {
    const next = { ...draft, visibility };
    setForms((prev) => ({ ...prev, draft: { ...prev.draft, visibility } }));
    dirtyRef.current = privacyFormPatch(saved, next, { knowsNewLists, legacyHidden }) !== null;
  };

  function showSaveError(err: unknown) {
    toast.showError(
      err instanceof ApiError && err.code === CONTENT_HIDDEN_BY_MODERATION_CODE
        ? t('visibility.errors.moderation')
        : apiErrorCopy(err, t, { fallbackKey: 'visibility.errors.savePrivacy' }),
    );
  }

  /** A switch tap: saved at once; a refusal puts the switch back and says why. */
  const setPref = async (change: Partial<PrivacyPrefs>) => {
    if (busyRef.current || !draft.prefs) return;
    busyRef.current = true;
    setPrefSaving(true);
    const result = await tapPrivacyPref(change, { update: setForms, write: updateTalentPrivacy });
    busyRef.current = false;
    setPrefSaving(false);
    if (result.ok) {
      setLoad({ status: 'ready', profile: result.profile });
    } else {
      showSaveError(result.error);
    }
  };

  const save = async () => {
    if (busyRef.current || !patch) return;
    busyRef.current = true;
    setSaving(true);
    try {
      const updated = await updateTalentPrivacy(patch);
      dirtyRef.current = false;
      setForms({ saved: formOf(updated), draft: formOf(updated) });
      setLoad({ status: 'ready', profile: updated });
      toast.showSuccess(t('privacyPage.saved'));
    } catch (err) {
      showSaveError(err);
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  };

  const retry = () => {
    setLoad({ status: 'loading' });
    void fetchProfile();
  };

  return {
    load,
    draft,
    knowsNewLists,
    legacyHidden,
    ageLocked: profile ? isAgeLocked(profile) : false,
    canSave: patch !== null && !prefSaving,
    saving,
    /** A switch's change is on its way: both switches wait for it. */
    prefSaving,
    setVisibility,
    setPref,
    save,
    retry,
  };
}
