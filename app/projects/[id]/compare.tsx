import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, View } from 'react-native';

import {
  Button,
  NativeHeader,
  Stack,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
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
import { withProducerRoute } from '@/src/lib/route-guard';
import { listApplicationTapeRequests } from '@/src/lib/tape-client';
import { CompareTable } from '@/src/screens/compare/CompareTable';
import type { ApplicationView } from '@/src/shared/dto/application';
import type { ProjectView, RoleView } from '@/src/shared/dto/project';

// =============================================================================
// Compare applicants (ON-SET 2, R-13).
// -----------------------------------------------------------------------------
// Opened from the applicant list's Select mode with 2–4 people of one role:
//   /projects/:id/compare?roleId=…&ids=a,b,c
// Side by side against the role's brief (age range, height, place, dialects,
// languages, must-have skills, tape), with the same Shortlist / Not this time
// the applicant screen offers, per column. No new backend: the producer's
// application read, the talent's public comp card (height, dialects,
// languages) and the tape requests, all calls the applicant screen makes.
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
  // Both are enhancements: without them the column shows "—".
  const [profile, tapeRequests] = await Promise.all([
    getTalentPublicProfile(app.talentId).catch((err: unknown) => {
      // Dev only: TALENT_PROFILE_UNAVAILABLE or NOT_FOUND (profile-load-error).
      if (__DEV__) {
        const { status, code } = (err ?? {}) as { status?: number; code?: string };
        console.warn('[compare] public profile read failed:', status, code);
      }
      return null;
    }),
    listApplicationTapeRequests(applicationId).catch(() => null),
  ]);
  return { app, profile, tapeRequests };
}

function ApplicantCompareScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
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
      // A block closed it: "This application is closed.", then re-read.
      if (isApplicationClosedError(err)) setAttempt((n) => n + 1);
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
      if (isApplicationClosedError(err)) setAttempt((n) => n + 1);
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

  const header = <NativeHeader title={t('applications.producer.compare.title')} />;

  if (load.status !== 'ready') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        {header}
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: space[6],
          }}
        >
          {load.status === 'loading' ? (
            <ActivityIndicator color={theme.text.secondary} />
          ) : (
            <Stack gap={4} style={{ alignItems: 'center' }}>
              <Text variant="callout" tone="secondary" align="center">
                {load.message}
              </Text>
              <Button label={t('common.retry')} variant="secondary" size="md" onPress={retry} />
            </Stack>
          )}
        </View>
      </View>
    );
  }

  const castingOpen = projectAcceptsCastingActions(load.project);
  const columns = load.sources
    .map((source) => compareColumn(source, load.role, castingOpen))
    .filter((c): c is CompareColumn => c !== null);
  const requirements = compareRequirements(load.role, load.project.governorate);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {header}
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[3],
          paddingBottom: space[10],
          gap: space[4],
        }}
      >
        {/* Which brief the columns are measured against, said once. */}
        <Text variant="subhead" tone="secondary" uiDirection numberOfLines={2}>
          {load.role.title}
        </Text>
        {columns.length < COMPARE_MIN ? (
          <Text variant="callout" tone="secondary" align="center" style={{ paddingVertical: space[8] }}>
            {t('applications.producer.compare.tooFew')}
          </Text>
        ) : (
          <CompareTable
            lang={lang}
            requirements={requirements}
            columns={columns}
            busyId={busyId}
            onShortlist={(c) => void onShortlist(c)}
            onReject={onReject}
            onOpen={onOpen}
          />
        )}
      </ScrollView>
    </View>
  );
}

export default withProducerRoute(ApplicantCompareScreen);
