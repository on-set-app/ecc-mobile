import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/src/lib/api';
import { getProject } from '@/src/lib/project-client';
import { routeOpensBoard } from '@/src/lib/project-board';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { ProjectBoard } from '@/src/screens/projects/board/ProjectBoard';
import { ProjectOverview } from '@/src/screens/projects/ProjectOverview';
import { ProjectPage, ProjectPageState } from '@/src/screens/projects/ProjectPage';
import type { ProjectView } from '@/src/shared/dto/project';

// =============================================================================
// /projects/[id] — a project.
// -----------------------------------------------------------------------------
// A project tap opens the project page (ProjectOverview): its details, its
// roles list and the "…" menu with Edit, Finish, Archive and Delete. The
// applicants board (New · Shortlist · Offers · Booked,
// src/screens/projects/board) opens when the link asks for it and the
// project has applicants to show (routeOpensBoard): `board=1` (the page's
// Applicants and Bookings rows), `segment` (new | shortlist | offers |
// booked | no, from the Needs you rows and the old
// /projects/[id]/applications route, which redirects here) and `roleId`
// (the role to open on; empty = all roles). The project is read once here
// to choose; each view then keeps itself fresh on focus.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; project: ProjectView };

function ProjectScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id, board, segment, roleId } = useLocalSearchParams<{
    id: string;
    board?: string;
    segment?: string;
    roleId?: string;
  }>();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    getProject(id)
      .then((project) => {
        if (!cancelled) setLoad({ status: 'ready', project });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message = err instanceof ApiError ? err.message : t('projects.errors.load');
        setLoad({ status: 'error', message });
      });
    return () => {
      cancelled = true;
    };
  }, [id, t, attempt]);

  if (load.status === 'ready') {
    return routeOpensBoard(load.project, { board, segment, roleId }) ? (
      <ProjectBoard initialProject={load.project} />
    ) : (
      <ProjectOverview initialProject={load.project} />
    );
  }

  const onBack = () => safeBack(router, '/(tabs)/projects');
  return (
    <ProjectPage title={t('projects.detail.title')} backFallback="/(tabs)/projects">
      <ProjectPageState
        error={load.status === 'error' ? load.message : null}
        errorTitle={t('projects.errors.title')}
        retryLabel={t('projects.errors.retry')}
        onRetry={() => {
          setLoad({ status: 'loading' });
          setAttempt((n) => n + 1);
        }}
        backLabel={t('common.back')}
        onBack={onBack}
      />
    </ProjectPage>
  );
}

export default withProducerRoute(ProjectScreen);
