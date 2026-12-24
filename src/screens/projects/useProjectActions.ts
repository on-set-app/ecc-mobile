import { useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useConfirmSheet, useToast } from '@/src/design/components';
import { ApiError } from '@/src/lib/api';
import { API_ERROR_AUDIENCES, apiErrorCopy } from '@/src/lib/api-error-copy';
import { isolate } from '@/src/lib/bidi';
import { listProducerBookings } from '@/src/lib/booking-client';
import {
  blockersFromBookings,
  unnamedBlockerCount,
  type CloseBlockers,
} from '@/src/lib/close-blockers';
import { archiveProject, closeProject, deleteProject, getProject } from '@/src/lib/project-client';
import { invalidTransitionMoved, lifecycleRefusal } from '@/src/lib/project-lifecycle';
import { requestProjectShelf, SHELF_AFTER, type ProjectSegment } from '@/src/lib/project-segments';
import { deleteDraftErrorKey } from '@/src/lib/project-submit-check';
import { isProjectTeamRefusal } from '@/src/lib/project-team';
import type { ProjectView } from '@/src/shared/dto/project';

// =============================================================================
// The project actions that are more than a link, as the project page's "…" menu offers
// them: Finish (close), Archive (UX B3b) and delete a never-published draft.
// -----------------------------------------------------------------------------
// Finish and Archive ask first, and name the live bookings in the way BEFORE
// asking (a pre-check of the producer's bookings; the server's 409
// PROJECT_HAS_LIVE_BOOKINGS stays the authority and is named the same way).
// A state the server will not move from (409 PROJECT_INVALID_TRANSITION) is
// re-read: if the project moved meanwhile the toast says so, and if it is
// where it was, that it cannot be finished or archived yet; then a refresh.
// A 404 (gone, or a server without the route) is localized copy. A team
// refusal (403, UX phase B6: Archive, Finish and Delete are the owner's) is
// the shared calm line and a re-read. Done, the producer lands on the
// Projects shelf the project moved to.
// =============================================================================

/** One page of live bookings is enough to name the blockers (server max 50). */
const CLOSE_PRECHECK_LIMIT = 50;

type LifecycleAction = 'finish' | 'archive';

/** Where each action moves the project on the Projects tab. */
const COPY: Record<LifecycleAction, 'projects.close' | 'projects.archive'> = {
  finish: 'projects.close',
  archive: 'projects.archive',
};

/** Said when the server refuses and the project is still where it was. */
const NOT_YET: Record<LifecycleAction, string> = {
  finish: 'projects.lifecycle.cannotFinishYet',
  archive: 'projects.lifecycle.cannotArchiveYet',
};

export interface ProjectActions {
  /** A request is in flight: disable the rows that start one. */
  busy: boolean;
  finish: (project: ProjectView) => Promise<void>;
  archive: (project: ProjectView) => Promise<void>;
  deleteDraft: (project: ProjectView) => void;
}

export function useProjectActions({ onChanged }: { onChanged: () => Promise<void> | void }): ProjectActions {
  const { t } = useTranslation();
  const router = useRouter();
  const confirmSheet = useConfirmSheet();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  // Synchronous guard: a second tap during the bookings pre-check (before
  // `busy` re-renders the rows) must not start a second flow.
  const startedRef = useRef(false);

  // The shelf waits in project-segments for the tab to take on focus; the
  // param stays for a cold start, where the tab mounts with it.
  const toShelf = useCallback(
    (segment: ProjectSegment) => {
      requestProjectShelf(segment);
      router.dismissTo({ pathname: '/(tabs)/projects', params: { segment } } as never);
    },
    [router],
  );

  // Q2.7 (P-24): the way out of a draft. Confirmed (nothing is recoverable),
  // then leaves for the Drafts shelf, which refetches on focus.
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
                  toShelf(SHELF_AFTER.deleteDraft);
                } catch (err) {
                  if (isProjectTeamRefusal(err)) {
                    // B6: the caller's standing changed: the calm line, then
                    // a re-read so the screen offers only what is left.
                    toast.showError(
                      apiErrorCopy(err, t, { fallbackKey: 'common.errorGeneric', audience: API_ERROR_AUDIENCES.PRODUCER }),
                    );
                    setBusy(false);
                    await onChanged();
                    return;
                  }
                  // Went live between load and tap, or was ever published /
                  // holds applications: each says Finish instead.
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
    [confirmSheet, onChanged, t, toShelf, toast],
  );

  // Name the bookings in the way: a bare "couldn't finish" would leave the
  // producer guessing which of a dozen bookings to deal with.
  const showBlocked = useCallback(
    (action: LifecycleAction, blockers: CloseBlockers | null) => {
      const lines = blockers
        ? blockers.named.map((b) =>
            t('projects.close.blockerLine', {
              talent: isolate(b.talentDisplayName),
              role: isolate(b.roleTitle),
            }),
          )
        : [];
      const extra = blockers ? unnamedBlockerCount(blockers) : 0;
      if (extra > 0) lines.push(t('projects.close.blockerMore', { count: extra }));
      const body = t(`${COPY[action]}.blockedBody`);
      confirmSheet.show({
        title: blockers
          ? t('projects.close.blockedTitle', { count: blockers.total })
          : t('projects.lifecycle.blockedTitle'),
        message: lines.length > 0 ? `${body}\n\n${lines.join('\n')}` : body,
        actions: [{ label: t('common.ok'), variant: 'secondary' }],
      });
    },
    [confirmSheet, t],
  );

  const run = useCallback(
    async (action: LifecycleAction, project: ProjectView) => {
      // QA 2026-11-02: name the live bookings BEFORE asking "are you sure?".
      // A failed pre-check falls through to the confirm.
      if (startedRef.current) return;
      startedRef.current = true;
      setBusy(true);
      try {
        const active = await listProducerBookings({
          folder: 'active',
          projectId: project.id,
          limit: CLOSE_PRECHECK_LIMIT,
        });
        const blockers = blockersFromBookings(active.items);
        if (blockers) {
          showBlocked(action, blockers);
          return;
        }
      } catch {
        // Fall through to the confirm.
      } finally {
        startedRef.current = false;
        setBusy(false);
      }
      const copy = COPY[action];
      confirmSheet.show({
        title: t(`${copy}.confirmTitle`),
        message: t(`${copy}.confirmBody`, { title: isolate(project.title) }),
        cancelLabel: t('common.cancel'),
        actions: [
          {
            label: t(`${copy}.confirmCta`),
            variant: 'destructive',
            onPress: async () => {
              setBusy(true);
              try {
                await (action === 'archive' ? archiveProject(project.id) : closeProject(project.id));
                toast.showSuccess(t(`${copy}.done`));
                toShelf(SHELF_AFTER[action]);
              } catch (err) {
                const refusal = lifecycleRefusal(err);
                if (refusal.kind === 'live-bookings') showBlocked(action, refusal.blockers);
                else if (refusal.kind === 'live-bookings-unnamed') showBlocked(action, null);
                else if (refusal.kind === 'invalid-transition') {
                  // Re-read: it moved meanwhile (a live edit, a submit,
                  // another device), or it is where it was and the server
                  // will not take this from there yet. Then show it.
                  const now = await getProject(project.id).catch(() => null);
                  toast.showError(
                    t(
                      invalidTransitionMoved(project.status, now?.status ?? null)
                        ? 'projects.lifecycle.invalidTransition'
                        : NOT_YET[action],
                    ),
                  );
                  await onChanged();
                } else if (refusal.kind === 'team') {
                  // B6: Archive and Finish are the owner's; a stale screen
                  // (the owner changed this member's permission, or their
                  // account is on hold) hears the calm line and re-reads.
                  toast.showError(
                    apiErrorCopy(err, t, { fallbackKey: 'common.errorGeneric', audience: API_ERROR_AUDIENCES.PRODUCER }),
                  );
                  await onChanged();
                } else if (refusal.kind === 'not-found') {
                  toast.showError(t('projects.lifecycle.notFound'));
                } else {
                  toast.showError(
                    apiErrorCopy(err, t, { fallbackKey: 'common.errorGeneric', audience: API_ERROR_AUDIENCES.PRODUCER }),
                  );
                }
              } finally {
                setBusy(false);
              }
            },
          },
        ],
      });
    },
    [confirmSheet, onChanged, showBlocked, t, toShelf, toast],
  );

  const finish = useCallback((project: ProjectView) => run('finish', project), [run]);
  const archive = useCallback((project: ProjectView) => run('archive', project), [run]);

  return { busy, finish, archive, deleteDraft };
}
