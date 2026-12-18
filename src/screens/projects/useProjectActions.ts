import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useConfirmSheet, useToast } from '@/src/design/components';
import { ApiError } from '@/src/lib/api';
import { isolate } from '@/src/lib/bidi';
import { listProducerBookings } from '@/src/lib/booking-client';
import {
  blockersFromBookings,
  parseCloseBlockers,
  unnamedBlockerCount,
  type CloseBlockers,
} from '@/src/lib/close-blockers';
import { closeProject, deleteProject } from '@/src/lib/project-client';
import { deleteDraftErrorKey } from '@/src/lib/project-submit-check';
import type { ProjectView } from '@/src/shared/dto/project';

// =============================================================================
// The project actions that are more than a link: wrap up (close) and delete a
// never-published draft. Shared by the project board's "…" menu and the
// project details screen, so both ask, refuse and name blockers the same way.
// =============================================================================

/** One page of live bookings is enough to name the blockers (server max 50). */
const CLOSE_PRECHECK_LIMIT = 50;

export interface ProjectActions {
  /** A request is in flight: disable the menu that started it. */
  busy: boolean;
  close: (project: ProjectView) => Promise<void>;
  deleteDraft: (project: ProjectView) => void;
}

export function useProjectActions({ onChanged }: { onChanged: () => Promise<void> | void }): ProjectActions {
  const { t } = useTranslation();
  const router = useRouter();
  const confirmSheet = useConfirmSheet();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  // Q2.7 (P-24): the way out of a draft. Confirmed (nothing is recoverable),
  // then leaves; the Projects tab refetches on focus.
  const deleteDraft = useCallback(
    (project: ProjectView) => {
      confirmSheet.show({
        title: t('projects.detail.deleteDraft.confirmTitle'),
        message: t('projects.detail.deleteDraft.confirmMessage', { title: project.title }),
        actions: [
          {
            label: t('projects.detail.deleteDraft.confirmCta'),
            variant: 'destructive',
            onPress: () => {
              void (async () => {
                setBusy(true);
                try {
                  await deleteProject(project.id);
                  toast.showSuccess(t('projects.detail.deleteDraft.done'));
                  router.replace('/(tabs)/projects' as never);
                } catch (err) {
                  // Went live between load and tap, or was ever published /
                  // holds applications: each says Close instead.
                  toast.showError(t(deleteDraftErrorKey(err instanceof ApiError ? err : null)));
                  setBusy(false);
                }
              })();
            },
          },
        ],
        cancelLabel: t('common.cancel'),
      });
    },
    [confirmSheet, router, t, toast],
  );

  // Wrap up is a two-step: confirm, then handle the server's refusal by
  // NAMING the bookings in the way. A bare "couldn't close" would leave the
  // producer guessing which of a dozen bookings to deal with.
  const showCloseBlocked = useCallback(
    (blockers: CloseBlockers) => {
      const extra = unnamedBlockerCount(blockers);
      const lines = blockers.named.map((b) =>
        t('projects.close.blockerLine', {
          talent: isolate(b.talentDisplayName),
          role: isolate(b.roleTitle),
        }),
      );
      if (extra > 0) lines.push(t('projects.close.blockerMore', { count: extra }));
      confirmSheet.show({
        title: t('projects.close.blockedTitle', { count: blockers.total }),
        message: `${t('projects.close.blockedBody')}\n\n${lines.join('\n')}`,
        actions: [{ label: t('common.ok'), variant: 'secondary' }],
      });
    },
    [confirmSheet, t],
  );

  const close = useCallback(
    async (project: ProjectView) => {
      // QA 2026-11-02: name the live bookings BEFORE asking "are you sure?".
      // A failed pre-check falls through to the confirm; the server's 409
      // still names the blockers then.
      try {
        const active = await listProducerBookings({
          folder: 'active',
          projectId: project.id,
          limit: CLOSE_PRECHECK_LIMIT,
        });
        const blockers = blockersFromBookings(active.items);
        if (blockers) {
          showCloseBlocked(blockers);
          return;
        }
      } catch {
        // Fall through to the confirm.
      }
      confirmSheet.show({
        title: t('projects.close.confirmTitle'),
        message: t('projects.close.confirmBody', { title: isolate(project.title) }),
        cancelLabel: t('common.cancel'),
        actions: [
          {
            label: t('projects.close.confirmCta'),
            variant: 'destructive',
            onPress: async () => {
              setBusy(true);
              try {
                await closeProject(project.id);
                await onChanged();
                toast.showSuccess(t('projects.close.done'));
              } catch (err) {
                const blockers = parseCloseBlockers(err);
                if (blockers) showCloseBlocked(blockers);
                else {
                  toast.showError(err instanceof ApiError ? err.message : t('common.errorGeneric'));
                }
              } finally {
                setBusy(false);
              }
            },
          },
        ],
      });
    },
    [confirmSheet, onChanged, showCloseBlocked, t, toast],
  );

  return { busy, close, deleteDraft };
}
