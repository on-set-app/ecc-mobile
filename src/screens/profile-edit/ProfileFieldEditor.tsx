import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, type ScrollViewInstance } from 'react-native';

import { Button, ConfirmAnchor, Stack, Text, useToast } from '@/src/design/components';
import { useDiscardGuard } from '@/src/design/use-discard-guard';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { PROFILE_EDIT_ROUTE } from '@/src/lib/profile-edit-routes';
import type { ProfilePatch } from '@/src/lib/profile-field-forms';
import { safeBack } from '@/src/lib/safe-back';
import { signOutToWelcome } from '@/src/lib/sign-out';
import { getOwnTalentProfile, updateTalentProfile } from '@/src/lib/talent-client';
import { SettingsPage, SettingsPageState } from '@/src/screens/settings/SettingsPage';
import type { TalentPublicView } from '@/src/shared/dto/talent';

// =============================================================================
// The talent profile phase's field editors (M3): work types, playing age,
// training, recent brands, "not open to", chest / waist / hips, the intro
// video, availability and the design fields. Each is a page pushed from the
// Edit profile page it belongs to (or from the profile):
// the system Back (asks before throwing edits away), the fields, then the one
// gold Save at the end of the form. The editor loads GET /talents/me, keeps a draft, and Save
// sends only its own keys with PATCH /talents/me, then goes back.
// Save stays tappable on an untouched draft: writing a section, even
// unchanged or empty, stamps sectionsSavedAt, which readiness counts
// (delta 2, B4).
// With unsaved edits, Back, the edge swipe and Android's back all ask before
// discarding (useDiscardGuard, the one guard every edit form uses). One Save
// at a time: a second tap while the first is in flight does nothing, so the
// page never pops twice.
// =============================================================================

/** Where Cancel and Save go back to when the stack has no previous screen. */
const BACK_FALLBACK = PROFILE_EDIT_ROUTE;

type Load<S> =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly message: string }
  | { readonly status: 'ready'; readonly profile: S; readonly initial: string };

export interface SaveOptions {
  /** Whether the server changed text it was sent (contact-detail redaction). */
  readonly redacted?: (saved: TalentPublicView) => boolean;
}

export interface SubmitOptions {
  /** The toast when the write fails with nothing more specific. */
  readonly fallbackKey?: string;
  /**
   * A refusal the editor shows itself (under its fields): true when it did,
   * and then no toast is shown.
   */
  readonly onRefused?: (err: unknown) => boolean;
}

export interface EditorOptions<S> {
  /** What the editor reads on mount; GET /talents/me by default. */
  readonly loader?: () => Promise<S>;
  /** Unsaved input outside the draft (an open entry form) also counts as an edit. */
  readonly extraDirty?: boolean;
  /** The line when the load fails with nothing more specific. */
  readonly loadErrorKey?: string;
}

export interface ProfileFieldEditorApi<D, S = TalentPublicView> {
  readonly load: Load<S>;
  readonly draft: D | null;
  readonly setDraft: (update: (prev: D) => D) => void;
  readonly saving: boolean;
  /** Back; the guard asks first when there are unsaved edits. */
  readonly cancel: () => void;
  /**
   * PATCH /talents/me with the checked body, then back. A null body (the
   * shared schema refused what the form let through) says the save failed.
   */
  readonly save: (patch: ProfilePatch | null, options?: SaveOptions) => Promise<void>;
  /** Any other write, then back: the toast says "Profile saved." on success. */
  readonly submit: (write: () => Promise<unknown>, options?: SubmitOptions) => Promise<void>;
}

/** One editor's load, draft, Cancel and Save. */
export function useProfileFieldEditor<D, S = TalentPublicView>(
  draftOf: (source: S) => D,
  { loader, extraDirty = false, loadErrorKey = 'profile.errors.load' }: EditorOptions<S> = {},
): ProfileFieldEditorApi<D, S> {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const [load, setLoad] = useState<Load<S>>({ status: 'loading' });
  const [draft, setDraftState] = useState<D | null>(null);
  const [saving, setSaving] = useState(false);
  // A double tap lands before `saving` re-renders: this ref holds the second.
  const inFlight = useRef(false);
  // Read once on mount; a later draftOf or loader identity must not reload the form.
  const draftOfRef = useRef(draftOf);
  const loaderRef = useRef(loader ?? (getOwnTalentProfile as unknown as () => Promise<S>));
  const loadErrorKeyRef = useRef(loadErrorKey);

  useEffect(() => {
    let cancelled = false;
    loaderRef.current()
      .then((source) => {
        if (cancelled) return;
        const initial = draftOfRef.current(source);
        setDraftState(initial);
        setLoad({ status: 'ready', profile: source, initial: JSON.stringify(initial) });
      })
      .catch(async (err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          await signOutToWelcome(router);
          return;
        }
        setLoad({ status: 'error', message: apiErrorCopy(err, t, { fallbackKey: loadErrorKeyRef.current }) });
      });
    return () => {
      cancelled = true;
    };
  }, [router, t]);

  const dirty =
    load.status === 'ready' && draft !== null && (extraDirty || JSON.stringify(draft) !== load.initial);
  // Back, the edge swipe and Android's back all ask "Discard your changes?"
  // with unsaved edits; held while a save is in flight (a swipe then would
  // pop the page, and the save's leave would pop the one behind it).
  const { allowLeave } = useDiscardGuard({ dirty, busy: saving, enabled: load.status === 'ready' });

  // The guard asks when there is something to lose.
  const cancel = () => safeBack(router, BACK_FALLBACK);

  const run = async <R,>(
    write: () => Promise<R>,
    onSaved: (result: R) => void,
    fallbackKey: string,
    onRefused?: (err: unknown) => boolean,
  ): Promise<void> => {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    try {
      const result = await write();
      onSaved(result);
      // Saving stays on: the page is leaving (no flicker, no update after
      // unmount). Saved: leaving is not a discard.
      allowLeave();
      safeBack(router, BACK_FALLBACK);
      return;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        allowLeave();
        await signOutToWelcome(router);
        return;
      }
      if (!onRefused?.(err)) toast.showServerError(apiErrorCopy(err, t, { fallbackKey }));
    }
    inFlight.current = false;
    setSaving(false);
  };

  const save = async (patch: ProfilePatch | null, options: SaveOptions = {}) => {
    if (patch === null) {
      const message = t('profile.errors.save');
      toast.showError(message);
      AccessibilityInfo.announceForAccessibility(message);
      return;
    }
    await run(
      () => updateTalentProfile(patch),
      (saved) => {
        if (options.redacted?.(saved)) toast.showInfo(t('profile.redactedOnSave'));
        else toast.showSuccess(t('profile.saveSuccess'));
      },
      'profile.errors.save',
    );
  };

  const submit = (
    write: () => Promise<unknown>,
    { fallbackKey = 'profile.errors.save', onRefused }: SubmitOptions = {},
  ) => run(write, () => toast.showSuccess(t('profile.saveSuccess')), fallbackKey, onRefused);

  const setDraft = (update: (prev: D) => D) => setDraftState((prev) => (prev === null ? prev : update(prev)));

  return { load, draft, setDraft, saving, cancel, save, submit };
}

/** The ConfirmAnchor around the frame's Save: a question Save asks grows from it. */
export const PROFILE_SAVE_ANCHOR = 'profile-save';

interface FrameProps<D, S> {
  readonly title: string;
  readonly editor: ProfileFieldEditorApi<D, S>;
  /** Checks the draft and calls editor.save, or marks what is wrong. */
  readonly onSave: () => void;
  /** One line under the header saying what the section is for. */
  readonly intro?: string;
  readonly children: (draft: D) => ReactNode;
  /** False hides Save (nothing to save yet, e.g. no videos to pick). */
  readonly canSave?: boolean;
  /** The form's scroll view, for an editor that scrolls a field into view. */
  readonly scrollRef?: RefObject<ScrollViewInstance | null>;
  /** Shown right under Save: the one message for a refusal no field owns. */
  readonly underSave?: ReactNode;
}

/**
 * The page around an editor, as the design draws Availability and the other
 * profile editors: the system Back and the compact title (SettingsPage), the
 * fields, then the one gold Save at the end of the form. Back asks before
 * throwing edits away; loading and a failed read replace the body.
 */
export function ProfileFieldEditorFrame<D, S>({
  title,
  editor,
  onSave,
  intro,
  children,
  canSave = true,
  scrollRef,
  underSave,
}: FrameProps<D, S>) {
  const { t } = useTranslation();
  const { load, draft, saving } = editor;
  const ready = load.status === 'ready' && draft !== null;

  return (
    <SettingsPage
      title={title}
      backFallback={BACK_FALLBACK}
      scrollRef={scrollRef}
      state={
        ready ? undefined : (
          <SettingsPageState
            title={load.status === 'error' ? t('profile.errors.title') : undefined}
            message={load.status === 'error' ? load.message : load.status === 'loading' ? null : ''}
          />
        )
      }
    >
      {ready ? (
        <>
          <Stack gap={5}>
            {intro ? (
              <Text variant="callout" tone="secondary">
                {intro}
              </Text>
            ) : null}
            {children(draft)}
          </Stack>
          {canSave ? (
            <Stack gap={3}>
              <ConfirmAnchor id={PROFILE_SAVE_ANCHOR}>
                <Button
                  label={t('profile.saveShort')}
                  variant="primary"
                  size="lg"
                  fullWidth
                  loading={saving}
                  disabled={saving}
                  onPress={onSave}
                />
              </ConfirmAnchor>
              {underSave}
            </Stack>
          ) : null}
        </>
      ) : null}
    </SettingsPage>
  );
}

/**
 * Say the first thing wrong after a refused Save: the field errors show
 * under their fields (and Android reads them as live regions); VoiceOver
 * needs to hear it too.
 */
export function announceFirstError(messages: readonly (string | undefined)[]): void {
  const first = messages.find((message) => message !== undefined);
  if (first !== undefined) AccessibilityInfo.announceForAccessibility(first);
}
