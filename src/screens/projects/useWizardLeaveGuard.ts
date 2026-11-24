import { useIsFocused, useNavigation, usePreventRemove, useRoute, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useConfirmSheet, useToast } from '@/src/design/components';
import { ApiError } from '@/src/lib/api';
import { deleteProject } from '@/src/lib/project-client';
import { deleteDraftErrorKey } from '@/src/lib/project-submit-check';
import {
  WIZARD_LEAVE_PROMPTS,
  previousRouteName,
  wizardLeavePrompt,
} from '@/src/lib/project-wizard-leave';
import type { ProjectWizardStep } from '@/src/shared/constants/wizard';

// =============================================================================
// useWizardLeaveGuard — the "are you sure?" when leaving the project wizard
// (production round 2, decision 9; the rules live in project-wizard-leave.ts).
// -----------------------------------------------------------------------------
// One mechanism for every exit: Cancel and Back call router.back(), the iOS
// swipe and Android hardware back dispatch the same action, and
// usePreventRemove catches all of them (the native stack turns it into
// preventNativeDismiss, so the swipe stops instead of half-completing).
//
// Active only while the step is focused: a step further down the stack is
// removed by the success screen's dismissTo, and that must never ask.
// A screen that navigates away after a successful save or submit calls
// `allowLeave()` first.
// =============================================================================

const PROJECTS_HREF = '/(tabs)/projects';
const NOOP = () => undefined;

interface WizardLeaveGuardOptions {
  step: ProjectWizardStep;
  /** `?id=` on step 1, `?mode=edit` on step 2 — never guarded. */
  isEditing: boolean;
  /** Step 1: something typed that is not saved yet. */
  hasUnsavedInput?: boolean;
  /** Step 2+: the draft "Delete draft" removes; null hides the action. */
  deletableProjectId?: string | null;
  /** False while the step is loading or failed to load — Back just goes back. */
  enabled?: boolean;
}

export function useWizardLeaveGuard({
  step,
  isEditing,
  hasUnsavedInput = false,
  deletableProjectId = null,
  enabled = true,
}: WizardLeaveGuardOptions): { allowLeave: () => void } {
  const { t } = useTranslation();
  const router = useRouter();
  const navigation = useNavigation();
  const route = useRoute();
  const isFocused = useIsFocused();
  const confirmSheet = useConfirmSheet();
  const toast = useToast();
  // Set once the screen is leaving on purpose; never reset — the screen is
  // on its way out.
  const [released, setReleased] = useState(false);
  // usePreventRemove's `disablePrevention`, which only exists after the hook
  // below runs; held here so `allowLeave` can be declared first.
  const disablePreventionRef = useRef<() => void>(NOOP);
  // One DELETE at a time: a second Back during the first would offer it again.
  const deletingRef = useRef(false);

  /** Lift the guard before a navigation that is not "leaving the setup". */
  const allowLeave = useCallback(() => {
    setReleased(true);
    disablePreventionRef.current();
  }, []);

  // Read on every render; the routes below a focused screen cannot change
  // while it stays focused, and focus changes re-render it.
  const prompt = wizardLeavePrompt({
    step,
    isEditing,
    hasUnsavedInput,
    previousRoute: previousRouteName(navigation.getState(), route.key),
  });
  const guarded = enabled && isFocused && !released && prompt !== WIZARD_LEAVE_PROMPTS.NONE;

  const deleteDraft = async (projectId: string) => {
    if (deletingRef.current) return;
    deletingRef.current = true;
    try {
      await deleteProject(projectId);
    } catch (err) {
      toast.showError(t(deleteDraftErrorKey(err instanceof ApiError ? err : null)));
      return;
    } finally {
      deletingRef.current = false;
    }
    allowLeave();
    toast.showSuccess(t('projects.detail.deleteDraft.done'));
    router.dismissTo(PROJECTS_HREF as never);
  };

  const disablePrevention = usePreventRemove(guarded, ({ repeat }) => {
    // Lift the guard in the same handler that lets the action through, so
    // the hook's state and its `preventRemove` input agree.
    const leave = () => {
      setReleased(true);
      repeat();
    };
    if (prompt === WIZARD_LEAVE_PROMPTS.DISCARD) {
      confirmSheet.show({
        title: t('projects.leave.discardTitle'),
        message: t('projects.leave.discardBody'),
        actions: [{ label: t('projects.leave.discardCta'), variant: 'destructive', onPress: leave }],
        cancelLabel: t('projects.leave.keepEditing'),
      });
      return;
    }
    confirmSheet.show({
      title: t('projects.leave.leaveTitle'),
      message: t('projects.leave.leaveBody'),
      actions: [
        { label: t('projects.leave.leaveCta'), variant: 'primary', onPress: leave },
        ...(deletableProjectId
          ? [
              {
                label: t('projects.detail.deleteDraft.cta'),
                variant: 'destructive' as const,
                onPress: () => void deleteDraft(deletableProjectId),
              },
            ]
          : []),
      ],
      cancelLabel: t('projects.leave.keepEditing'),
    });
  });

  useEffect(() => {
    disablePreventionRef.current = disablePrevention;
  }, [disablePrevention]);

  return { allowLeave };
}
