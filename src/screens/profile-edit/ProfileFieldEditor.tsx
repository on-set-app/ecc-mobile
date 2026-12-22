import { usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  ActivityIndicator,
  View,
  type ScrollViewInstance,
} from 'react-native';

import {
  Button,
  KeyboardAvoider,
  KeyboardScrollView,
  SheetHeader,
  Stack,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import type { ProfilePatch } from '@/src/lib/profile-field-forms';
import { safeBack } from '@/src/lib/safe-back';
import { signOutToWelcome } from '@/src/lib/sign-out';
import { getOwnTalentProfile, updateTalentProfile } from '@/src/lib/talent-client';
import type { TalentPublicView } from '@/src/shared/dto/talent';

// =============================================================================
// The talent profile phase's field editors (M3): work types, playing age,
// training, recent brands, "not open to", chest / waist / hips and the intro
// video. Each is a modal
// form sheet over the owner's profile, like Edit profile: Cancel leading
// (asks before throwing edits away), Save trailing (the one amber verb),
// solid content. The editor loads GET /talents/me, keeps a draft, and Save
// sends only its own keys with PATCH /talents/me, then goes back.
// Save stays tappable on an untouched draft: writing a section, even
// unchanged or empty, stamps sectionsSavedAt, which readiness counts
// (delta 2, B4).
// With unsaved edits, Cancel and the swipe-down both ask before discarding
// (usePreventRemove). One Save at a time: a second tap while the first is in
// flight does nothing, so the sheet never pops twice.
// =============================================================================

/** Where Cancel and Save go back to when the stack has no previous screen. */
const BACK_FALLBACK = '/(tabs)';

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
  /** Back, after asking when there are unsaved edits. */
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
  const confirmSheet = useConfirmSheet();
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
  // The swipe-down asks too (usePreventRemove, below); lifted before every
  // deliberate exit. The hook's release function reaches `leave` via a ref.
  const allowDismissRef = useRef<() => void>(() => undefined);

  const leave = () => {
    allowDismissRef.current();
    safeBack(router, BACK_FALLBACK);
  };

  const askDiscard = () => {
    confirmSheet.show({
      title: t('profile.discard.title'),
      message: t('profile.discard.body'),
      actions: [{ label: t('profile.discard.confirm'), variant: 'destructive', onPress: leave }],
      cancelLabel: t('profile.discard.keepEditing'),
    });
  };

  // Blocked while saving too: a swipe-down then would pop the sheet, and the
  // successful save's leave() would pop the profile behind it. During a save
  // the blocked swipe does nothing; otherwise it asks, and Discard pops once
  // (leave lifts the block, the blocked action is not repeated).
  const allowDismiss = usePreventRemove(dirty || saving, () => {
    if (!inFlight.current) askDiscard();
  });
  useEffect(() => {
    allowDismissRef.current = allowDismiss;
  }, [allowDismiss]);

  const cancel = () => {
    if (dirty) askDiscard();
    else leave();
  };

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
      // Saving stays on: the sheet is leaving (no flicker, no update after unmount).
      leave();
      return;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        allowDismissRef.current();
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
}

/** The sheet around an editor: header, loading and error states, scrolling form. */
export function ProfileFieldEditorFrame<D, S>({
  title,
  editor,
  onSave,
  intro,
  children,
  canSave = true,
  scrollRef,
}: FrameProps<D, S>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const { load, draft, saving, cancel } = editor;
  const cancelAction = { label: t('common.cancel'), onPress: cancel };
  const ready = load.status === 'ready' && draft !== null;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SheetHeader
        title={title}
        leftAction={cancelAction}
        rightAction={
          ready && canSave
            ? { label: t('profile.saveShort'), emphasized: true, busy: saving, disabled: saving, onPress: onSave }
            : undefined
        }
      />
      {load.status === 'loading' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} accessibilityLabel={t('common.loading')} />
        </View>
      ) : load.status === 'error' || draft === null ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[4] }}>
          <Stack gap={4} style={{ alignItems: 'center' }}>
            <Text variant="headline" align="center" accessibilityRole="header">
              {t('profile.errors.title')}
            </Text>
            {load.status === 'error' ? (
              <Text variant="callout" tone="secondary" align="center">
                {load.message}
              </Text>
            ) : null}
            <Button
              label={t('common.back')}
              variant="secondary"
              size="md"
              onPress={() => safeBack(router, BACK_FALLBACK)}
            />
          </Stack>
        </View>
      ) : (
        <KeyboardAvoider>
          <KeyboardScrollView
            ref={scrollRef}
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={{ padding: space[4], paddingBottom: space[16] }}
            keyboardShouldPersistTaps="handled"
          >
            <Stack gap={5}>
              {intro ? (
                <Text variant="callout" tone="secondary">
                  {intro}
                </Text>
              ) : null}
              {children(draft)}
            </Stack>
          </KeyboardScrollView>
        </KeyboardAvoider>
      )}
    </View>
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
