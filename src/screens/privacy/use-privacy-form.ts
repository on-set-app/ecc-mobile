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
  type PrivacyForm,
  type PrivacyPrefs,
} from '@/src/lib/profile-visibility';
import { getOwnTalentProfile, updateTalentPrivacy } from '@/src/lib/talent-client';
import { knowsValueLists } from '@/src/lib/value-lists';
import type { TalentPublicView } from '@/src/shared/dto/talent';
import type { ProfileVisibility } from '@/src/shared/enums';
import { coerceProfileVisibility } from '@/src/shared/enums/value-mapping';

// =============================================================================
// The talent's Privacy & security form (P-10, UX phase B3a): who can see the
// profile, and the two "What producers see" switches, all saved by one
// "Save preferences" (PATCH /v1/talents/me/privacy, only what changed).
// Read on every focus, unless the form holds unsaved changes or a save is
// under way. A refused save keeps the choices on screen and says why in a
// toast (an admin-hidden profile: only support can change it).
// =============================================================================

export type PrivacyFormLoad =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; profile: TalentPublicView };

function formOf(profile: TalentPublicView): PrivacyForm {
  return { visibility: coerceProfileVisibility(profile.visibility), prefs: privacyPrefsOf(profile) };
}

export function usePrivacyForm(enabled: boolean) {
  const { t } = useTranslation();
  const toast = useToast();
  const [load, setLoad] = useState<PrivacyFormLoad>({ status: 'loading' });
  const [saved, setSaved] = useState<PrivacyForm>({ visibility: null, prefs: null });
  const [draft, setDraft] = useState<PrivacyForm>({ visibility: null, prefs: null });
  const [saving, setSaving] = useState(false);
  const busyRef = useRef(false);
  const dirtyRef = useRef(false);
  const hasLoadedRef = useRef(false);

  const fetchProfile = useCallback(async () => {
    try {
      const profile = await getOwnTalentProfile();
      if (!busyRef.current && !dirtyRef.current) {
        setSaved(formOf(profile));
        setDraft(formOf(profile));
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

  const update = (next: PrivacyForm) => {
    setDraft(next);
    dirtyRef.current = privacyFormPatch(saved, next, { knowsNewLists, legacyHidden }) !== null;
  };

  const setVisibility = (visibility: ProfileVisibility) => update({ ...draft, visibility });
  const setPref = (change: Partial<PrivacyPrefs>) =>
    update({ ...draft, prefs: draft.prefs ? { ...draft.prefs, ...change } : draft.prefs });

  const save = async () => {
    if (busyRef.current || !patch) return;
    busyRef.current = true;
    setSaving(true);
    try {
      const updated = await updateTalentPrivacy(patch);
      dirtyRef.current = false;
      setSaved(formOf(updated));
      setDraft(formOf(updated));
      setLoad({ status: 'ready', profile: updated });
      toast.showSuccess(t('privacyPage.saved'));
    } catch (err) {
      toast.showError(
        err instanceof ApiError && err.code === CONTENT_HIDDEN_BY_MODERATION_CODE
          ? t('visibility.errors.moderation')
          : apiErrorCopy(err, t, { fallbackKey: 'visibility.errors.savePrivacy' }),
      );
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
    canSave: patch !== null,
    saving,
    setVisibility,
    setPref,
    save,
    retry,
  };
}
