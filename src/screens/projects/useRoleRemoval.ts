import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useConfirmSheet, useToast } from '@/src/design/components';
import { ApiError } from '@/src/lib/api';
import { isolate } from '@/src/lib/bidi';
import { closeRole, deleteRole } from '@/src/lib/role-client';
import { isRoleNotDeletable, roleRemovalAction, type RoleRemovalAction } from '@/src/lib/role-removal';
import type { ProjectView, RoleView } from '@/src/shared/dto/project';

// =============================================================================
// Remove a role from the project's roles list: Delete a role that never went
// anywhere, Close one with history (which can never be deleted). Each asks
// first. A delete the server refuses as not deletable (applications, or the
// call was live once) offers Close instead of a dead end. Moved here from
// the old Roles screen (/projects/[id]/roles), which now opens the project.
// =============================================================================

/** The ConfirmAnchor around a role's "…" button: the question it asks grows from it. */
export function roleRemovalAnchor(role: Pick<RoleView, 'id'>): string {
  return `role-remove-${role.id}`;
}

export interface RoleRemoval {
  /** A request is in flight: disable the controls that start one. */
  busy: boolean;
  /** What the role's "…" offers on this project: delete, close or nothing. */
  actionFor: (project: Pick<ProjectView, 'status'>, role: RoleView) => RoleRemovalAction;
  /** Ask, then delete or close the role. */
  request: (project: Pick<ProjectView, 'status'>, role: RoleView) => void;
}

export function useRoleRemoval({ onChanged }: { onChanged: () => Promise<void> | void }): RoleRemoval {
  const { t } = useTranslation();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const performClose = useCallback(
    async (role: RoleView) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      try {
        await closeRole(role.id);
        await onChanged();
        toast.showSuccess(t('projects.roles.close.done'));
      } catch {
        toast.showError(t('projects.roles.close.failed'));
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [onChanged, t, toast],
  );

  const askClose = useCallback(
    (role: RoleView, afterRefusedDelete = false) => {
      confirmSheet.show({
        // Asked by the role's button; after a refused delete it follows the
        // server's answer, and rises from the bottom centre.
        anchor: afterRefusedDelete ? undefined : roleRemovalAnchor(role),
        title: t('projects.roles.close.title', { name: isolate(role.title) }),
        message: t(afterRefusedDelete ? 'projects.roles.close.bodyNotDeletable' : 'projects.roles.close.body'),
        cancelLabel: t('common.cancel'),
        actions: [
          {
            label: t('projects.roles.close.confirm'),
            variant: 'destructive',
            onPress: () => void performClose(role),
          },
        ],
      });
    },
    [confirmSheet, performClose, t],
  );

  const performDelete = useCallback(
    async (role: RoleView) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      let offerClose = false;
      try {
        await deleteRole(role.id);
        await onChanged();
      } catch (err) {
        // It has applications or the call was live once: it can only be
        // closed now. Offer that rather than a dead end.
        if (err instanceof ApiError && isRoleNotDeletable(err)) offerClose = true;
        else toast.showError(t('projects.role.errors.delete'));
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
      if (offerClose) askClose(role, true);
    },
    [askClose, onChanged, t, toast],
  );

  const askDelete = useCallback(
    (role: RoleView) => {
      confirmSheet.show({
        anchor: roleRemovalAnchor(role),
        title: t('projects.roles.delete.title', { name: isolate(role.title) }),
        message: t('projects.roles.delete.subtitle'),
        cancelLabel: t('projects.roles.delete.cancel'),
        actions: [
          {
            label: t('projects.roles.delete.confirm'),
            variant: 'destructive',
            onPress: () => void performDelete(role),
          },
        ],
      });
    },
    [confirmSheet, performDelete, t],
  );

  const actionFor = useCallback(
    (project: Pick<ProjectView, 'status'>, role: RoleView) => roleRemovalAction(project, role),
    [],
  );

  const request = useCallback(
    (project: Pick<ProjectView, 'status'>, role: RoleView) => {
      const action = roleRemovalAction(project, role);
      if (action === 'delete') askDelete(role);
      else if (action === 'close') askClose(role);
    },
    [askClose, askDelete],
  );

  return { busy, actionFor, request };
}
