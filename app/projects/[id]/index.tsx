import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/src/lib/api';
import { getProject } from '@/src/lib/project-client';
import { BOARD_PARAM_ON, hasApplicantsBoard, opensOnBoard } from '@/src/lib/project-board';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { ProjectBoard } from '@/src/screens/projects/board/ProjectBoard';
import { ProjectOverview } from '@/src/screens/projects/ProjectOverview';
import { ProjectPage, ProjectPageState } from '@/src/screens/projects/ProjectPage';
import type { ProjectView } from '@/src/shared/dto/project';

// =============================================================================
// /projects/[id] — a project (simplification step 4).
// -----------------------------------------------------------------------------
// A live or closed project with roles opens on its applicants board (New ·
// Shortlist · Offers · Booked, src/screens/projects/board). Anything else
// (a draft, a project in review or needing changes, one without roles)
// opens on the project overview, as before. The project is read once here
// to choose; each view then keeps itself fresh on focus.
//
// Params: `roleId` (the role to open on; empty = all roles) and `segment`
// (new | shortlist | offers | booked | no), set by the Needs you rows and by
// the old /projects/[id]/applications route, which redirects here. `board=1`
// opens an archived draft's applicants (its Roles list sends it): archived
// from live, its applications keep their state, but it opens on its details,
// where its next step (submit again, or finish) is.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; project: ProjectView };

function ProjectScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id, board } = useLocalSearchParams<{ id: string; board?: string }>();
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
    const onBoard =
      opensOnBoard(load.project) || (board === BOARD_PARAM_ON && hasApplicantsBoard(load.project));
    return onBoard ? (
      <ProjectBoard initialProject={load.project} />
    ) : (
      <ProjectOverview initialProject={load.project} />
    );
  }

  const onBack = () => safeBack(router, '/(tabs)/projects');
  return (
    <ProjectPage title={t('projects.detail.title')} onBack={onBack}>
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
