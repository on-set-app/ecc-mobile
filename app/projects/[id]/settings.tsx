import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';

import { ListGroup, ListRow, ProjectStatusBadge, Section } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { getProject } from '@/src/lib/project-client';
import {
  isArchivedDraft,
  mayArchive,
  mayDeleteDraft,
  mayEditProject,
  mayFinish,
  maySubmitProject,
  projectStatusKey,
} from '@/src/lib/project-lifecycle';
import { projectAllows } from '@/src/lib/project-team';
import { roleAddBlock } from '@/src/lib/role-add-window';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { ProjectPage, ProjectPageState } from '@/src/screens/projects/ProjectPage';
import { useProjectActions } from '@/src/screens/projects/useProjectActions';
import type { ProjectView } from '@/src/shared/dto/project';
import { ProjectStatuses } from '@/src/shared/enums';

// =============================================================================
// /projects/[id]/settings — Project settings (UI/UX step 4a). Reached from the project page's round "…" button and
// its Manage project list, and from the applicants board's "…" menu.
// -----------------------------------------------------------------------------
//   1. The project and its status (an archived draft says Archived).
//   2. Actions: edit the project, its dates and address, add or edit roles.
//      (Project team, UI/UX step 8, joins this list: see the marked spot.)
//   3. Status: Finish (live, or a draft that was ever published), Archive
//      (live → Drafts, off every talent surface; UX B3b), and Delete for a
//      draft that was never published. Each asks first and names the live
//      bookings in the way (useProjectActions).
// Every row is offered only where the server would take it, and (UX phase
// B6) only where the caller's permission on the project allows it: edits
// for the owner and editors, Finish, Archive and Delete for the owner. The
// server stays the authority and its refusals are said, not hidden.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; project: ProjectView };

function ProjectSettingsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const hasLoadedRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      const project = await getProject(id);
      setLoad({ status: 'ready', project });
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        const message = err instanceof ApiError ? err.message : t('projects.errors.load');
        setLoad({ status: 'error', message });
      }
    }
  }, [id, t]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const actions = useProjectActions({ onChanged: refresh });
  const onBack = () => safeBack(router, id ? `/projects/${id}` : '/(tabs)/projects');

  if (load.status !== 'ready') {
    return (
      <ProjectPage title={t('projects.settings.title')} onBack={onBack}>
        <ProjectPageState
          error={load.status === 'error' ? load.message : null}
          errorTitle={t('projects.errors.title')}
          retryLabel={t('projects.errors.retry')}
          onRetry={() => {
            setLoad({ status: 'loading' });
            void refresh();
          }}
        />
      </ProjectPage>
    );
  }

  const { project } = load;
  const go = (pathname: string, params: Record<string, string> = {}) =>
    router.push({ pathname, params: { id: project.id, ...params } } as never);

  const live = project.status === ProjectStatuses.PUBLISHED;
  const isDraft = project.status === ProjectStatuses.DRAFT;
  // UX phase B6: each row also needs the caller's permission. Edits are
  // PROJECT_EDIT and ROLE_EDIT (owner, editor); Finish, Archive and Delete
  // are the owner's alone (PROJECT_CLOSE, PROJECT_DELETE).
  const editable = mayEditProject(project);
  const rolesEditable = (live || (isDraft && !project.rolesFrozen)) && projectAllows(project, 'ROLE_EDIT');
  const canAddRole = rolesEditable && roleAddBlock(project) === null;
  const hasRoles = project.roles.length > 0;
  const deletable = mayDeleteDraft(project);
  const finishable = mayFinish(project);
  const archivable = mayArchive(project);
  const archived = isArchivedDraft(project);
  // An archived draft's footer says how it goes live again, and who may do
  // that (B6 addendum: the owner only).
  const archivedFooter = archived
    ? t(maySubmitProject(project) ? 'projects.detail.archivedBody' : 'projects.detail.archivedBodyTeam')
    : undefined;
  const statusKey = projectStatusKey(project);
  const busy = actions.busy;

  return (
    <ProjectPage title={t('projects.settings.title')} onBack={onBack}>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[12],
          gap: space[6],
        }}
      >
        <ListGroup>
          <ListRow kind="fact" title={t('projects.settings.project')} value={project.title} />
          <ListRow
            kind="fact"
            title={t('projects.settings.status')}
            trailing={<ProjectStatusBadge status={statusKey} size="md" />}
            accessibilityLabel={`${t('projects.settings.status')}, ${t(`projects.status.${statusKey}`)}`}
          />
        </ListGroup>

        {editable || rolesEditable ? (
          <Section title={t('projects.settings.actions')}>
            <ListGroup>
              {editable ? (
                <ListRow
                  icon="pencil"
                  title={t('projects.settings.edit.title')}
                  subtitle={t('projects.settings.edit.subtitle')}
                  onPress={() => router.push({ pathname: '/projects/new', params: { id: project.id } } as never)}
                />
              ) : null}
              {editable ? (
                <ListRow
                  icon="calendar"
                  title={t('projects.settings.schedule.title')}
                  subtitle={t('projects.settings.schedule.subtitle')}
                  onPress={() => go('/projects/[id]/logistics', live ? { mode: 'edit' } : {})}
                />
              ) : null}
              {canAddRole ? (
                <ListRow
                  icon="plus"
                  title={t('projects.settings.addRole.title')}
                  subtitle={t('projects.settings.addRole.subtitle')}
                  onPress={() => go('/projects/[id]/role-builder')}
                />
              ) : null}
              {rolesEditable && hasRoles ? (
                <ListRow
                  icon="person.2"
                  title={t('projects.settings.roles.title')}
                  subtitle={t('projects.detail.rolesLabel', { count: project.roles.length })}
                  onPress={() => go('/projects/[id]/roles')}
                />
              ) : null}
              {/* UI/UX step 8: the "Project team" row goes here. */}
            </ListGroup>
          </Section>
        ) : null}

        {finishable || archivable ? (
          <ListGroup header={t('projects.settings.statusHeader')} footer={archivedFooter}>
            {finishable ? (
              <ListRow
                icon="checkmark.circle"
                title={t('projects.settings.finish.title')}
                subtitle={t('projects.settings.finish.subtitle')}
                disabled={busy}
                onPress={() => void actions.finish(project)}
              />
            ) : null}
            {archivable ? (
              <ListRow
                icon="archivebox"
                title={t('projects.settings.archive.title')}
                subtitle={t('projects.settings.archive.subtitle')}
                disabled={busy}
                onPress={() => void actions.archive(project)}
              />
            ) : null}
          </ListGroup>
        ) : null}

        {deletable ? (
          <ListGroup>
            <ListRow
              title={t('projects.detail.deleteDraft.cta')}
              tone="danger"
              chevron={false}
              disabled={busy}
              onPress={() => actions.deleteDraft(project)}
            />
          </ListGroup>
        ) : null}
      </ScrollView>
    </ProjectPage>
  );
}

export default withProducerRoute(ProjectSettingsScreen);
