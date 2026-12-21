import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
} from 'react-native';

import { Button, SheetHeader, Stack, Text, useConfirmSheet, useToast } from '@/src/design/components';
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
// The talent profile phase's field editors (M3): playing age, training,
// recent brands, "not open to" and chest / waist / hips. Each is a modal
// form sheet over the owner's profile, like Edit profile: Cancel leading
// (asks before throwing edits away), Save trailing (the one amber verb),
// solid content. The editor loads GET /talents/me, keeps a draft, and Save
// sends only its own keys with PATCH /talents/me, then goes back.
// Save stays tappable on an untouched draft: writing a section, even
// unchanged or empty, stamps sectionsSavedAt, which readiness counts
// (delta 2, B4).
// =============================================================================

/** Where Cancel and Save go back to when the stack has no previous screen. */
const BACK_FALLBACK = '/(tabs)';
const KEYBOARD_OFFSET_IOS = 12;

type Load =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly message: string }
  | { readonly status: 'ready'; readonly profile: TalentPublicView; readonly initial: string };

export interface SaveOptions {
  /** Whether the server changed text it was sent (contact-detail redaction). */
  readonly redacted?: (saved: TalentPublicView) => boolean;
}

export interface ProfileFieldEditorApi<D> {
  readonly load: Load;
  readonly draft: D | null;
  readonly setDraft: (update: (prev: D) => D) => void;
  readonly saving: boolean;
  /** Back, after asking when the draft has changed. */
  readonly cancel: () => void;
  /** PATCH /talents/me with the checked body, then back. */
  readonly save: (patch: ProfilePatch, options?: SaveOptions) => Promise<void>;
}

/** One editor's load, draft, Cancel and Save. */
export function useProfileFieldEditor<D>(draftOf: (profile: TalentPublicView) => D): ProfileFieldEditorApi<D> {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [draft, setDraftState] = useState<D | null>(null);
  const [saving, setSaving] = useState(false);
  // Read once on mount; a later draftOf identity must not reload the form.
  const draftOfRef = useRef(draftOf);

  useEffect(() => {
    let cancelled = false;
    getOwnTalentProfile()
      .then((profile) => {
        if (cancelled) return;
        const initial = draftOfRef.current(profile);
        setDraftState(initial);
        setLoad({ status: 'ready', profile, initial: JSON.stringify(initial) });
      })
      .catch(async (err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          await signOutToWelcome(router);
          return;
        }
        setLoad({ status: 'error', message: apiErrorCopy(err, t, { fallbackKey: 'profile.errors.load' }) });
      });
    return () => {
      cancelled = true;
    };
  }, [router, t]);

  const dirty = load.status === 'ready' && draft !== null && JSON.stringify(draft) !== load.initial;

  const cancel = () => {
    if (!dirty) {
      safeBack(router, BACK_FALLBACK);
      return;
    }
    confirmSheet.show({
      title: t('profile.discard.title'),
      message: t('profile.discard.body'),
      actions: [
        {
          label: t('profile.discard.confirm'),
          variant: 'destructive',
          onPress: () => safeBack(router, BACK_FALLBACK),
        },
      ],
      cancelLabel: t('profile.discard.keepEditing'),
    });
  };

  const save = async (patch: ProfilePatch, options: SaveOptions = {}) => {
    if (saving) return;
    setSaving(true);
    try {
      const saved = await updateTalentProfile(patch);
      if (options.redacted?.(saved)) toast.showInfo(t('profile.redactedOnSave'));
      else toast.showSuccess(t('profile.saveSuccess'));
      safeBack(router, BACK_FALLBACK);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await signOutToWelcome(router);
        return;
      }
      toast.showServerError(apiErrorCopy(err, t, { fallbackKey: 'profile.errors.save' }));
    } finally {
      setSaving(false);
    }
  };

  const setDraft = (update: (prev: D) => D) => setDraftState((prev) => (prev === null ? prev : update(prev)));

  return { load, draft, setDraft, saving, cancel, save };
}

interface FrameProps<D> {
  readonly title: string;
  readonly editor: ProfileFieldEditorApi<D>;
  /** Checks the draft and calls editor.save, or marks what is wrong. */
  readonly onSave: () => void;
  /** One line under the header saying what the section is for. */
  readonly intro?: string;
  readonly children: (draft: D) => ReactNode;
}

/** The sheet around an editor: header, loading and error states, scrolling form. */
export function ProfileFieldEditorFrame<D>({ title, editor, onSave, intro, children }: FrameProps<D>) {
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
          ready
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
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={Platform.OS === 'ios' ? KEYBOARD_OFFSET_IOS : 0}
        >
          <ScrollView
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
          </ScrollView>
        </KeyboardAvoidingView>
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
