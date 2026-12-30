import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';

import { Button, EmptyState, Notice, Section, Text, useConfirmSheet, useToast, useScrollUnderNavBar } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { API_ERROR_AUDIENCES, apiErrorCopy } from '@/src/lib/api-error-copy';
import {
  COMPARE_MIN,
  compareColumn,
  compareRequirements,
  parseCompareIds,
  type CompareColumn,
  type CompareSource,
} from '@/src/lib/applicant-compare';
import { projectAcceptsCastingActions } from '@/src/lib/applicant-role-context';
import { isApplicationClosedError } from '@/src/lib/application-error-codes';
import {
  getApplication,
  rejectApplication,
  shortlistApplication,
} from '@/src/lib/application-client';
import { isolate } from '@/src/lib/bidi';
import { getTalentPublicProfile } from '@/src/lib/profile-client';
import { getProject } from '@/src/lib/project-client';
import { isProjectTeamRefusal, projectAllows } from '@/src/lib/project-team';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { CompareTable } from '@/src/screens/compare/CompareTable';
import { ProjectPage, ProjectPageState } from '@/src/screens/projects/ProjectPage';
import type { ApplicationView } from '@/src/shared/dto/application';
import type { ProjectView, RoleView } from '@/src/shared/dto/project';

// =============================================================================
// Compare applicants (ON-SET 2, R-13).
// -----------------------------------------------------------------------------
// Opened from the applicant list's Select mode with 2–4 people of one role:
//   /projects/:id/compare?roleId=…&ids=a,b,c
// Side by side against the role's brief (age range, height, place, dialects,
// languages, must-have skills), with the same Shortlist / Not this time
// the applicant screen offers, per column. No new backend: the producer's
// application read and the talent's public comp card (height, dialects,
// languages), calls the applicant screen makes.
//
// UI/UX step 4b: the native navigation bar (system Back, "Compare
// talent"); the role and project the columns are measured against lead, and
// a line under the table says the comparison uses only professional
// profile information.
//
// UX phase B6: Shortlist needs APPLICANT_SHORTLIST and Not this time
// APPLICANT_DECIDE on the project (read with the columns; a project without
// myPermission is the owner's). A team refusal reads everything again.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; project: ProjectView; role: RoleView; sources: CompareSource[] };

async function loadSource(applicationId: string): Promise<CompareSource | null> {
  let app: ApplicationView;
  try {
    app = await getApplication(applicationId);
  } catch {
    // One applicant failing (withdrawn account, stale link) must not take
    // the other columns down with it.
    return null;
  }
  // An enhancement: without it the column shows "—".
  const profile = await getTalentPublicProfile(app.talentId).catch((err: unknown) => {
    // Dev only: TALENT_PROFILE_UNAVAILABLE or NOT_FOUND (profile-load-error).
    if (__DEV__) {
      const { status, code } = (err ?? {}) as { status?: number; code?: string };
      console.warn('[compare] public profile read failed:', status, code);
    }
    return null;
  });
  return { app, profile };
}

function ApplicantCompareScreen() {
  const underNavBar = useScrollUnderNavBar();
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const router = useRouter();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const params = useLocalSearchParams<{ id: string; roleId?: string; ids?: string }>();
  const projectId = params.id;
  const roleIdParam = params.roleId ? params.roleId : null;
  const ids = useMemo(() => parseCompareIds(params.ids), [params.ids]);
  const idsKey = ids.join(',');

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [busyId, setBusyId] = useState<string | null>(null);
  const hasLoadedRef = useRef(false);
  // Bumped by Try again to rerun the load below.
  const [attempt, setAttempt] = useState(0);
  const retry = () => {
    hasLoadedRef.current = false;
    setLoad({ status: 'loading' });
    setAttempt((n) => n + 1);
  };

  // Refetch on focus: coming back from an applicant's screen may have
  // changed their status.
  useFocusEffect(
    useCallback(() => {
      if (!projectId) return;
      let cancelled = false;
      void (async () => {
        try {
          const [project, loaded] = await Promise.all([
            getProject(projectId),
            Promise.all(idsKey.split(',').filter(Boolean).map(loadSource)),
          ]);
          const sources = loaded.filter((s): s is CompareSource => s !== null);
          // Every applicant failed: an error with Try again, not an empty
          // table that looks like a finished screen.
          if (sources.length === 0) throw new Error('no applicants loaded');
          const roleId = roleIdParam ?? sources[0]?.app.roleId ?? null;
          const role = project.roles.find((r) => r.id === roleId);
          if (!role) throw new Error('role not found');
          if (cancelled) return;
          // Only the role's own applicants: Compare is one role's brief.
          setLoad({
            status: 'ready',
            project,
            role,
            sources: sources.filter((s) => s.app.roleId === role.id),
          });
          hasLoadedRef.current = true;
        } catch (err) {
          if (cancelled || hasLoadedRef.current) return;
          setLoad({
            status: 'error',
            message: apiErrorCopy(err, t, {
              fallbackKey: 'applications.producer.compare.loadError',
              audience: API_ERROR_AUDIENCES.PRODUCER,
            }),
          });
        }
      })();
      return () => {
        cancelled = true;
      };
      // `attempt` is the Try again trigger: it is read by nothing, but
      // changing it must rerun this load.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [projectId, roleIdParam, idsKey, t, attempt]),
  );

  /** Swap one applicant's application in place after an action. */
  const replaceApp = (updated: ApplicationView) => {
    setLoad((prev) =>
      prev.status === 'ready'
        ? {
            ...prev,
            sources: prev.sources.map((s) =>
              s.app.id === updated.id ? { ...s, app: { ...s.app, status: updated.status } } : s,
            ),
          }
        : prev,
    );
  };

  const onShortlist = async (column: CompareColumn) => {
    if (busyId) return;
    setBusyId(column.applicationId);
    try {
      replaceApp(await shortlistApplication(column.applicationId));
      toast.showSuccess(t('applications.shortlistSuccess'));
    } catch (err) {
      // A block closed it: "This application is closed.", then re-read; a
      // changed permission (B6) re-reads the project too.
      if (isApplicationClosedError(err) || isProjectTeamRefusal(err)) setAttempt((n) => n + 1);
      toast.showServerError(
        apiErrorCopy(err, t, {
          fallbackKey: 'applications.errors.shortlistFailed',
          audience: API_ERROR_AUDIENCES.PRODUCER,
        }),
      );
    } finally {
      setBusyId(null);
    }
  };

  const doReject = async (column: CompareColumn) => {
    if (busyId) return;
    setBusyId(column.applicationId);
    try {
      replaceApp(await rejectApplication(column.applicationId));
      toast.showInfo(t('applications.rejectSuccess'));
    } catch (err) {
      if (isApplicationClosedError(err) || isProjectTeamRefusal(err)) setAttempt((n) => n + 1);
      toast.showServerError(
        apiErrorCopy(err, t, {
          fallbackKey: 'applications.errors.rejectFailed',
          audience: API_ERROR_AUDIENCES.PRODUCER,
        }),
      );
    } finally {
      setBusyId(null);
    }
  };

  // Final and it tells the talent, so it asks first, as on the applicant screen.
  const onReject = (column: CompareColumn) => {
    if (busyId) return;
    confirmSheet.show({
      anchor: `reject-${column.applicationId}`,
      title: t('applications.rejectConfirmTitle', { name: isolate(column.name) }),
      message: t('applications.rejectConfirmBody'),
      actions: [
        {
          label: t('applications.rejectCta'),
          variant: 'destructive',
          onPress: () => void doReject(column),
        },
      ],
      cancelLabel: t('common.cancel'),
    });
  };

  const onOpen = (column: CompareColumn) =>
    router.push({
      pathname: '/applications/[id]',
      params: { id: column.applicationId },
    } as never);

  const title = t('applications.producer.compare.title');
  const backHref: Href = projectId ? `/projects/${projectId}` : '/(tabs)/projects';
  const onBack = () => safeBack(router, backHref);

  if (load.status !== 'ready') {
    return (
      <ProjectPage title={title} backFallback={backHref}>
        <ProjectPageState
          error={load.status === 'error' ? load.message : null}
          errorTitle={t('applications.producer.compare.loadError')}
          retryLabel={t('common.retry')}
          onRetry={retry}
        />
      </ProjectPage>
    );
  }

  const castingOpen = projectAcceptsCastingActions(load.project);
  const mayShortlist = projectAllows(load.project, 'APPLICANT_SHORTLIST');
  const mayDecide = projectAllows(load.project, 'APPLICANT_DECIDE');
  const columns = load.sources
    .map((source) => compareColumn(source, load.role, castingOpen))
    .filter((c): c is CompareColumn => c !== null)
    .map((c) => ({ ...c, canShortlist: c.canShortlist && mayShortlist, canReject: c.canReject && mayDecide }));
  const requirements = compareRequirements(load.role, load.project.governorate);

  return (
    <ProjectPage title={title} backFallback={backHref} underNavBar>
      <ScrollView
        {...underNavBar}
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[12],
          gap: space[4],
        }}
      >
        {/* Which brief the columns are measured against, said once; then the
            design's note on what is compared. */}
        <Text variant="subhead" tone="secondary" uiDirection numberOfLines={2}>
          {[load.role.title, load.project.title].join(' · ')}
        </Text>
        <Notice message={t('applications.producer.compare.note')} />
        {columns.length < COMPARE_MIN ? (
          <EmptyState message={t('applications.producer.compare.tooFew')} />
        ) : (
          <Section title={t('projects.board.segments.shortlist')}>
            <CompareTable
              lang={lang}
              requirements={requirements}
              columns={columns}
              busyId={busyId}
              onShortlist={(c) => void onShortlist(c)}
              onReject={onReject}
              onOpen={onOpen}
            />
          </Section>
        )}
        <Button label={t('applications.producer.compare.back')} variant="primary" size="lg" fullWidth onPress={onBack} />
      </ScrollView>
    </ProjectPage>
  );
}

export default withProducerRoute(ApplicantCompareScreen);
