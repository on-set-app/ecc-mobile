import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type { ScrollViewInstance } from 'react-native';

import { Button, FormMessage, Stack, Text, useToast } from '@/src/design/components';
import { useDiscardGuard } from '@/src/design/use-discard-guard';
import { useFormErrors } from '@/src/design/use-form-errors';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { knowsDesignFields } from '@/src/lib/design-fields';
import {
  issuesToFieldErrors,
  orphanMessage,
  serverErrorToFormErrors,
  type FieldErrorMap,
} from '@/src/lib/form-errors';
import {
  changedFields,
  profileEditFormOf,
  profileEditPatch,
  refreshUntouched,
  sameField,
  type ProfileEditForm,
} from '@/src/lib/profile-edit-form';
import { profileEditPage, type ProfileEditPageKey, type ProfileEditServer } from '@/src/lib/profile-edit-pages';
import { PROFILE_EDIT_ROUTE } from '@/src/lib/profile-edit-routes';
import { knowsProfilePhase } from '@/src/lib/profile-view-model';
import { redactedFields } from '@/src/lib/redaction-notice';
import { safeBack } from '@/src/lib/safe-back';
import { signOutToWelcome } from '@/src/lib/sign-out';
import { getOwnTalentProfile, updateTalentProfile } from '@/src/lib/talent-client';
import { knowsValueLists } from '@/src/lib/value-lists';
import { SettingsPage, SettingsPageState } from '@/src/screens/settings/SettingsPage';
import type { TalentPublicView } from '@/src/shared/dto/talent';
import { UpdateTalentProfileInput } from '@/src/shared/dto/talent';
import { skillsDraft, useSkillsDraft } from '@/src/store/skills-draft';
import { useSkillTaxonomy } from '@/src/store/skill-taxonomy';

// =============================================================================
// useProfilePage — one Edit profile page (Basics, About & links, Skills &
// languages, Look & sizes, Work & experience): its load, its form, its one
// Save and its question before leaving.
// -----------------------------------------------------------------------------
//   - Save sends only the fields changed on this page (profileEditPatch with
//     the page's fields, src/lib/profile-edit-pages.ts); with nothing
//     changed it just goes back. A cleared height or weight goes as null and
//     saves.
//   - Back, the edge swipe and Android's back ask "Discard your changes?"
//     when something on the page is unsaved (useDiscardGuard); held while a
//     save is in flight; lifted before the page leaves after a save.
//   - Back on the page (from an editor it opened, or Manage media) the
//     profile is read again, and every field not touched here takes the
//     fresh value (refreshUntouched).
//   - Skills & languages edits the skills through the skills draft, which
//     the Skills page (/profile-skills) changes while it is open.
// =============================================================================

export type ProfilePageStatus = 'loading' | 'error' | 'ready';

export interface ProfilePageServer extends ProfileEditServer {
  /** The B3a lists: the gender identity, build, Non-binary. */
  readonly newValueLists: boolean;
  /** Union membership is asked of actors only. */
  readonly unionMember: boolean;
}

export interface ProfilePageOptions<F extends string> {
  /** The fields this page flags, in screen order. */
  readonly errorFields: readonly F[];
  /** What is wrong with the form right now, by field (checked on leave and on Save). */
  readonly check?: (form: ProfileEditForm) => FieldErrorMap<F>;
  /** The value of each flagged field (a field's error clears once it changes). */
  readonly valuesOf: (form: ProfileEditForm) => Record<F, unknown>;
  /** The page edits the skills through the skills draft (Skills & languages). */
  readonly skillsDraft?: boolean;
}

function serverOf(profile: TalentPublicView): ProfilePageServer {
  return {
    phase: knowsProfilePhase(profile),
    designFields: knowsDesignFields(profile),
    newValueLists: knowsValueLists(profile),
    unionMember: profile.categories.includes('ACTOR'),
  };
}

export function useProfilePage<F extends string>(pageKey: ProfileEditPageKey, options: ProfilePageOptions<F>) {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const page = profileEditPage(pageKey);
  const { index: skillIndex, levels: skillLevels } = useSkillTaxonomy();
  const usesSkillsDraft = options.skillsDraft === true;

  const [status, setStatus] = useState<ProfilePageStatus>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [profile, setProfile] = useState<TalentPublicView | null>(null);
  const [baseForm, setForm] = useState<ProfileEditForm | null>(null);
  // The profile as last read: Save sends only what differs from it.
  const [baseline, setBaseline] = useState<ProfileEditForm | null>(null);
  const [saving, setSaving] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);

  const draftSkills = useSkillsDraft();
  const form = useMemo(
    () =>
      baseForm && usesSkillsDraft && draftSkills ? { ...baseForm, skillsDetailed: [...draftSkills] } : baseForm,
    [baseForm, draftSkills, usesSkillsDraft],
  );

  // Loaded once on mount; state is set only in the request's callbacks.
  useEffect(() => {
    let cancelled = false;
    getOwnTalentProfile()
      .then((loaded) => {
        if (cancelled) return;
        const initial = profileEditFormOf(loaded);
        setProfile(loaded);
        setForm(initial);
        setBaseline(initial);
        if (usesSkillsDraft) skillsDraft.start(initial.skillsDetailed);
        setStatus('ready');
      })
      .catch(async (err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          await signOutToWelcome(router);
          return;
        }
        setLoadError(apiErrorCopy(err, t, { fallbackKey: 'profile.errors.load' }));
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [router, t, usesSkillsDraft]);

  // The skills draft lives as long as this page: saved or thrown away with it.
  useEffect(() => {
    if (!usesSkillsDraft) return undefined;
    return () => skillsDraft.clear();
  }, [usesSkillsDraft]);

  // Back on this page: the profile is read again; every field not touched
  // here takes the fresh value. Read through a ref: the reply lands after
  // the focus, against the form as it is then.
  const latest = useRef({ baseline, form });
  useEffect(() => {
    latest.current = { baseline, form };
  });
  const focusedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!focusedOnce.current) {
        focusedOnce.current = true;
        return;
      }
      getOwnTalentProfile()
        .then((fresh) => {
          const { baseline: base, form: current } = latest.current;
          setProfile(fresh);
          if (!base || !current) return;
          const freshForm = profileEditFormOf(fresh);
          const next = refreshUntouched(base, current, freshForm);
          if (usesSkillsDraft && sameField('skillsDetailed', base, current)) {
            skillsDraft.set(freshForm.skillsDetailed);
          }
          setBaseline(next.baseline);
          setForm(next.form);
        })
        .catch(() => undefined);
    }, [usesSkillsDraft, setForm]),
  );

  const dirty = form !== null && baseline !== null && changedFields(baseline, form, page.fields).length > 0;

  // Back, the edge swipe and Android's back all ask the same question when
  // something on this page is unsaved; held while a save is in flight.
  const { allowLeave } = useDiscardGuard({
    dirty,
    busy: saving,
    enabled: status === 'ready' && form !== null,
  });

  // Only the fields changed on this page; a cleared text or number goes as null.
  const newValueLists = profile !== null && knowsValueLists(profile);
  const patch = useMemo(() => {
    if (!form || !baseline) return null;
    const raw = profileEditPatch(baseline, form, { skillIndex, skillLevels, newValueLists }, page.fields);
    return UpdateTalentProfileInput.safeParse(raw);
  }, [baseline, form, newValueLists, page.fields, skillIndex, skillLevels]);

  // What is wrong right now, under the field it is about: checked when a
  // field is left, all at once on Save (which stays tappable): the page's
  // own checks over the schema's issues.
  const fieldErrors = ((): FieldErrorMap<F> => {
    if (!form) return {};
    const out: FieldErrorMap<F> = {};
    if (patch && !patch.success) {
      Object.assign(out, issuesToFieldErrors(patch.error.issues, t, { fields: options.errorFields }).fields);
    }
    Object.assign(out, options.check?.(form) ?? {});
    return out;
  })();
  const formErrors = useFormErrors({
    order: options.errorFields,
    errors: fieldErrors,
    values: form ? options.valuesOf(form) : undefined,
    scrollRef,
  });

  const setFormValues = useCallback((update: (prev: ProfileEditForm) => ProfileEditForm) => {
    setForm((prev) => (prev ? update(prev) : prev));
  }, [setForm]);

  const onBack = () => safeBack(router, PROFILE_EDIT_ROUTE);

  const onSave = async () => {
    if (saving || !form) return;
    if (!formErrors.validate()) return;
    // A schema issue no field shows is said once, under Save.
    if (patch && !patch.success) {
      const { orphans } = issuesToFieldErrors(patch.error.issues, t, { fields: options.errorFields });
      formErrors.setMessage(orphanMessage(orphans));
      return;
    }
    if (!patch || !patch.success) return;
    // Nothing changed here: back without claiming a save.
    if (Object.keys(patch.data).length === 0) {
      allowLeave();
      safeBack(router, PROFILE_EDIT_ROUTE);
      return;
    }
    setSaving(true);
    try {
      const saved = await updateTalentProfile(patch.data);
      // The server hides contact details in free text until a booking is
      // accepted; say so instead of a bare "Saved".
      const redacted = redactedFields(
        { bio: patch.data.bio ?? undefined, displayName: patch.data.displayName },
        { bio: saved.bio, displayName: saved.displayName },
      );
      if (redacted.length > 0) toast.showInfo(t('profile.redactedOnSave'));
      else toast.showSuccess(t('profile.saveSuccess'));
      // Saved: leaving is not a discard.
      allowLeave();
      safeBack(router, PROFILE_EDIT_ROUTE);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        allowLeave();
        await signOutToWelcome(router);
        return;
      }
      const mapped =
        err instanceof ApiError ? serverErrorToFormErrors(err, t, { fields: options.errorFields }) : null;
      if (mapped) {
        formErrors.showServerErrors(mapped);
        return;
      }
      toast.showServerError(apiErrorCopy(err, t, { fallbackKey: 'profile.errors.save' }));
    } finally {
      setSaving(false);
    }
  };

  return {
    page,
    status,
    loadError,
    profile,
    form,
    setForm: setFormValues,
    server: profile ? serverOf(profile) : null,
    saving,
    dirty,
    onBack,
    onSave: () => void onSave(),
    formErrors,
    scrollRef,
  };
}

export type ProfilePageApi<F extends string> = ReturnType<typeof useProfilePage<F>>;

interface FrameProps<F extends string> {
  readonly api: ProfilePageApi<F>;
  /** One line under the header saying what the page is for. */
  readonly intro?: string;
  readonly children: (form: ProfileEditForm, profile: TalentPublicView, server: ProfilePageServer) => ReactNode;
}

/**
 * The frame of an Edit profile page, as the design draws its forms: the
 * system Back (asks before throwing edits away) and the compact title, the
 * fields, then the one gold Save at the end, with a refusal no field owns
 * right under it.
 */
export function ProfilePageFrame<F extends string>({ api, intro, children }: FrameProps<F>) {
  const { t } = useTranslation();
  const title = t(api.page.titleKey);
  if (api.status !== 'ready' || !api.form || !api.profile || !api.server) {
    return (
      <SettingsPage
        title={title}
        backFallback={PROFILE_EDIT_ROUTE}
        state={
          <SettingsPageState
            title={api.status === 'error' ? t('profile.errors.title') : undefined}
            message={api.status === 'error' ? (api.loadError ?? '') : null}
          />
        }
      />
    );
  }
  return (
    <SettingsPage
      title={title}
      backFallback={PROFILE_EDIT_ROUTE}
      scrollRef={api.scrollRef as RefObject<ScrollViewInstance | null>}
      scrollProps={{ keyboardShouldPersistTaps: 'handled' }}
    >
      {intro ? (
        <Text variant="callout" tone="secondary">
          {intro}
        </Text>
      ) : null}
      {children(api.form, api.profile, api.server)}
      <Stack gap={3}>
        <Button
          label={t('profile.saveShort')}
          variant="primary"
          size="lg"
          fullWidth
          loading={api.saving}
          disabled={api.saving}
          onPress={api.onSave}
        />
        <FormMessage ref={api.formErrors.messageRef()} message={api.formErrors.message} />
      </Stack>
    </SettingsPage>
  );
}
