import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Avatar,
  Button,
  Chip,
  Segment,
  Stack,
  Surface,
  Tag,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { API_ERROR_AUDIENCES, apiErrorCopy } from '@/src/lib/api-error-copy';
import { locationLabel } from '@/src/lib/location-labels';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import {
  listProjectApplications,
  rejectApplication,
  shortlistApplication,
} from '@/src/lib/application-client';
import {
  applicantRoleHint,
  projectAcceptsCastingActions,
  type ApplicantRoleHint,
} from '@/src/lib/applicant-role-context';
import { isolate, numberRange } from '@/src/lib/bidi';
import {
  getProject,
  getProjectStats,
  markApplicationsSeen,
} from '@/src/lib/project-client';
import { folderCounts as toFolderCounts } from '@/src/lib/project-stats';
import { isMinorApplicant } from '@/src/lib/role-fit';
import { skillLabel } from '@/src/shared/taxonomy/skills';
import { setApplicantQueue } from '@/src/lib/applicant-queue';
import { skillMatchTags } from '@/src/lib/skill-match';
import type { ApplicationFolder } from '@/src/shared/enums';
import type { ApplicantSort, ApplicationView } from '@/src/shared/dto/application';
import type { ProjectView } from '@/src/shared/dto/project';

// =============================================================================
// Producer applications list — Sprint 4 marketplace review surface.
// -----------------------------------------------------------------------------
// Folder-segmented list of applications to a single project. Tap a row to
// open the application detail (shortlist / reject buttons live there). Quick
// actions (✓ shortlist / ✕ reject) inline on each SUBMITTED row so the
// producer can triage without leaving the list — matches Backstage's
// triage-card pattern.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: ApplicationView[]; nextCursor: string | null };

const FOLDER_OPTIONS: ApplicationFolder[] = ['to_review', 'shortlist', 'booked', 'no'];

/** Server caps this at 50; 20 is a screenful with room to page. */
const PAGE_SIZE = 20;

function ProjectApplicationsScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  // roleId arrives from a project-dashboard row ("3 new · 2 with tapes") so
  // the list opens on the role whose numbers the producer just tapped.
  const { id, roleId } = useLocalSearchParams<{ id: string; roleId?: string }>();
  const toast = useToast();

  const [folder, setFolder] = useState<ApplicationFolder>('to_review');
  // ON-SET Phase 6 — trust-first by default. A producer can switch back to
  // recency, but the fair order is the one they see first.
  const [sort, setSort] = useState<ApplicantSort>('TRUST');
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  // Folder counts come from the same aggregate the dashboard uses, scoped to
  // the role when the list is. A segment labelled "Shortlist 12" above a list
  // of 3 is worse than a segment with no number at all.
  const [counts, setCounts] = useState<Record<ApplicationFolder, number> | null>(null);
  const hasLoadedRef = useRef(false);
  // The project read gives each row its role title and age range, and tells
  // the screen whether casting is still open (a CLOSED call takes no new
  // shortlists). Null while loading or on failure: rows simply go without.
  const [project, setProject] = useState<ProjectView | null>(null);
  const confirmSheet = useConfirmSheet();

  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      void getProject(id)
        .then(setProject)
        .catch(() => undefined);
    }, [id]),
  );
  const castingOpen = projectAcceptsCastingActions(project);

  // Q2.8 (P-25): its own callback, not an inline focus effect, because the
  // counts go stale the moment the producer shortlists or passes from THIS
  // screen — no navigation happens, so no focus event fires, and the tabs sat
  // at "To review 17 · Shortlist 2" over a Shortlist folder listing 3 rows.
  // Every mutation now refreshes the list and the counts together.
  const refreshCounts = useCallback(async () => {
    if (!id) return;
    try {
      const stats = await getProjectStats(id);
      const scope = roleId ? stats.roles.find((r) => r.roleId === roleId) : stats;
      // A roleId with no matching row means the role was deleted out from
      // under this screen. No counts beats wrong counts.
      setCounts(scope ? toFolderCounts(scope) : null);
    } catch {
      setCounts(null);
    }
  }, [id, roleId]);

  useFocusEffect(
    useCallback(() => {
      void refreshCounts();
    }, [refreshCounts]),
  );

  const refresh = useCallback(
    async (selected: ApplicationFolder, selectedSort: ApplicantSort) => {
      if (!id) return;
      try {
        const result = await listProjectApplications(id, {
          folder: selected,
          limit: PAGE_SIZE,
          sort: selectedSort,
          ...(roleId ? { roleId } : {}),
        });
        setLoad({ status: 'ready', items: result.items, nextCursor: result.nextCursor });
        hasLoadedRef.current = true;
      } catch (err) {
        if (!hasLoadedRef.current) {
          const message =
            apiErrorCopy(err, t, {
          fallbackKey: 'applications.errors.load',
          audience: API_ERROR_AUDIENCES.PRODUCER,
        });
          setLoad({ status: 'error', message });
        }
        toast.showServerError(
          apiErrorCopy(err, t, {
          fallbackKey: 'applications.errors.load',
          audience: API_ERROR_AUDIENCES.PRODUCER,
        }),
        );
      }
    },
    [id, roleId, t, toast],
  );

  /**
   * Next page.
   *
   * The screen has always stored `nextCursor` and never read it, so a project
   * with more than PAGE_SIZE applicants silently lost the rest — the server
   * has paginated since Sprint 4. Appends rather than replaces, so a
   * producer's scroll position survives.
   */
  const loadMore = useCallback(async () => {
    if (!id || load.status !== 'ready' || !load.nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const result = await listProjectApplications(id, {
        folder,
        limit: PAGE_SIZE,
        sort,
        cursor: load.nextCursor,
        ...(roleId ? { roleId } : {}),
      });
      setLoad((prev) =>
        prev.status === 'ready'
          ? { ...prev, items: [...prev.items, ...result.items], nextCursor: result.nextCursor }
          : prev,
      );
    } catch (err) {
      toast.showServerError(
        apiErrorCopy(err, t, {
          fallbackKey: 'applications.errors.load',
          audience: API_ERROR_AUDIENCES.PRODUCER,
        }),
      );
    } finally {
      setLoadingMore(false);
    }
  }, [id, roleId, folder, sort, load, loadingMore, t, toast]);

  // Re-fetch on focus + when the segment changes.
  useFocusEffect(
    useCallback(() => {
      void refresh(folder, sort);
    }, [folder, sort, refresh]),
  );

  // Hand the ordered ids to the applicant detail screen so it can offer
  // "Applicant 3 of 24" and next/prev. Republished on every list change, so
  // the queue always describes what the producer is actually looking at.
  useEffect(() => {
    if (!id || load.status !== 'ready') return;
    setApplicantQueue({
      projectId: id,
      roleId: roleId ?? null,
      folder,
      ids: load.items.map((app) => app.id),
      // The folder total, which may exceed what has been loaded. The pager
      // shows both honestly rather than pretending the page is the list.
      total: counts?.[folder] ?? load.items.length,
    });
  }, [id, roleId, folder, load, counts]);

  // Mark seen once the applicants have actually landed — the one thing the
  // server cannot know, and why it refuses to clear the counter on a GET.
  //
  // Fire-and-forget, and driven off `load` rather than a one-shot ref: the
  // screen refetches on every focus, so applicants that arrive while the
  // producer is elsewhere get marked when they come back. The call is
  // idempotent, so repeating it costs one no-op write.
  useEffect(() => {
    if (!id || load.status !== 'ready' || load.items.length === 0) return;
    // A failure costs a stale badge, not the screen.
    void markApplicationsSeen(id, roleId ? { roleId } : {}).catch(() => undefined);
  }, [id, roleId, load]);

  const onShortlist = async (app: ApplicationView) => {
    if (busyId) return;
    setBusyId(app.id);
    try {
      await shortlistApplication(app.id);
      await Promise.all([refresh(folder, sort), refreshCounts()]);
    } catch (err) {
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

  // Pass is final and tells the talent, so it asks first (QA 2026-11-02).
  const onReject = (app: ApplicationView) => {
    if (busyId) return;
    confirmSheet.show({
      title: t('applications.rejectConfirmTitle', {
        name: isolate(app.talent?.displayName ?? ''),
      }),
      message: t('applications.rejectConfirmBody'),
      actions: [
        {
          label: t('applications.rejectCta'),
          variant: 'destructive',
          onPress: () => void doReject(app),
        },
      ],
      cancelLabel: t('common.cancel'),
    });
  };

  const doReject = async (app: ApplicationView) => {
    if (busyId) return;
    setBusyId(app.id);
    try {
      await rejectApplication(app.id);
      await Promise.all([refresh(folder, sort), refreshCounts()]);
    } catch (err) {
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

  const rolesById = new Map((project?.roles ?? []).map((role) => [role.id, role]));
  // A role-scoped list already says which role in its title; repeating it on
  // every row is noise.
  const showRoleTitle = !roleId && (project?.roles.length ?? 0) > 1;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: space[5],
          paddingTop: space[2],
          paddingBottom: space[3],
        }}
      >
        <Pressable
          onPress={() => safeBack(router, '/(tabs)/projects')}
          hitSlop={14}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
        >
          <Text variant="label" tone="secondary">
            {t('common.back')}
          </Text>
        </Pressable>
      </View>

      <View style={{ paddingHorizontal: space[5], paddingBottom: space[3] }}>
        <Stack gap={3}>
          <Text variant="display" tone="primary">
            {t('applications.tabTitle')}
          </Text>
          {/* Folder tabs as a single scrolling row of chips. Four labels plus
              counts in a fixed-width segmented control wrapped onto two or
              three lines in Arabic. */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: space[2] }}
          >
            {FOLDER_OPTIONS.map((f) => {
              const label = t(`applications.folder${capitalize(f)}`);
              return (
                <Chip
                  key={f}
                  size="sm"
                  selected={folder === f}
                  onPress={() => setFolder(f)}
                  label={counts ? `${label} · ${counts[f]}` : label}
                />
              );
            })}
          </ScrollView>
          <Segment<ApplicantSort>
            value={sort}
            onChange={setSort}
            options={[
              { value: 'TRUST', label: t('applications.sort.trust') },
              { value: 'NEWEST', label: t('applications.sort.newest') },
            ]}
          />
        </Stack>
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: space[5],
          paddingBottom: space[16],
        }}
      >
        {load.status === 'loading' ? (
          <View style={{ paddingVertical: space[10], alignItems: 'center' }}>
            <ActivityIndicator color={theme.accent} />
          </View>
        ) : load.status === 'error' ? (
          <Surface padding={4} radiusKey="md" variant="outlined">
            <Text variant="body" tone="primary">
              {load.message}
            </Text>
          </Surface>
        ) : load.items.length === 0 ? (
          <Surface padding={5} radiusKey="lg" variant="outlined">
            <Text variant="body" tone="primary" align="center">
              {t('applications.emptyForProducer')}
            </Text>
          </Surface>
        ) : (
          <Stack gap={3}>
            {load.items.map((app) => (
              <ApplicationRow
                key={app.id}
                app={app}
                lang={lang}
                busy={busyId === app.id}
                castingOpen={castingOpen}
                roleHint={roleHintFor(app, rolesById)}
                showRoleTitle={showRoleTitle}
                onShortlist={() => onShortlist(app)}
                onReject={() => onReject(app)}
                onPress={() =>
                  router.push({
                    pathname: '/applications/[id]',
                    params: { id: app.id },
                  } as never)
                }
              />
            ))}
            {load.nextCursor ? (
              <Button
                label={loadingMore ? t('common.loading') : t('applications.loadMore')}
                variant="secondary"
                size="md"
                fullWidth
                disabled={loadingMore}
                onPress={loadMore}
              />
            ) : null}
            {/* Naming the ranking inputs is part of the anti-pay-to-win
                commitment: a producer can only trust the order if they can
                read what produced it — and see that money isn't in it. */}
            <Text variant="caption" tone="tertiary" align="center">
              {t(
                sort === 'TRUST'
                  ? 'applications.sort.trustFooter'
                  : 'applications.sort.newestFooter',
              )}
            </Text>
          </Stack>
        )}
      </ScrollView>
      </SafeAreaView>
    </View>
  );
}

// =============================================================================
// ApplicationRow — single application card with talent preview + quick actions.
// =============================================================================
function ApplicationRow({
  app,
  lang,
  busy,
  castingOpen,
  roleHint,
  showRoleTitle,
  onShortlist,
  onReject,
  onPress,
}: {
  app: ApplicationView;
  lang: 'en' | 'ar';
  busy: boolean;
  castingOpen: boolean;
  roleHint: ApplicantRoleHint | null;
  showRoleTitle: boolean;
  onShortlist: () => void;
  onReject: () => void;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  if (!app.talent) return null;
  const { talent } = app;

  const meta = [
    talent.gender ? t(`projects.role.genderOptions.${talent.gender}`, { defaultValue: talent.gender }) : null,
    talent.ageYears !== null ? `${talent.ageYears}` : null,
    locationLabel(talent.city, talent.governorate, lang),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable onPress={onPress} hitSlop={4}>
      <Surface padding={4} radiusKey="lg" variant="outlined">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <Avatar
            photoUrl={talent.primaryPhotoUrl}
            name={talent.displayName}
            size={56}
          />
          <View style={{ flex: 1, gap: 2 }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: space[2],
                flexWrap: 'wrap',
              }}
            >
              <Text variant="h3" tone="primary" weight="600" numberOfLines={1}>
                {talent.displayName}
              </Text>
              {/* The two visible ranking inputs, shown on the row that they
                  ordered. A producer seeing an applicant ranked first should
                  be able to see why without opening anything. */}
              {talent.verifiedAt ? (
                <Tag label={t('applications.trust.verified')} tone="success" size="sm" />
              ) : null}
              {app.hasTape ? (
                <Tag label={t('applications.trust.hasTape')} tone="neutral" size="sm" />
              ) : null}
              {/* Q1 (P-27): a 16-year-old was sitting unbadged in an 18–54
                  role's inbox. Kid accounts are not live, so a minor here is
                  something the producer has to see before they open the row,
                  not a filter to apply afterwards. */}
              {isMinorApplicant(talent) ? (
                <Tag
                  label={t('applications.minor', { defaultValue: 'Minor' })}
                  tone="warning"
                  size="sm"
                />
              ) : null}
              {/* The other two ranking inputs. Absent entirely when the role
                  asked for no skills — a tag reading "0 of 0" would look
                  like something the applicant failed to do. */}
              {skillMatchTags(app.skillMatch).map((tag) => (
                <Tag
                  key={tag.kind}
                  label={t(`applications.trust.${tag.kind}Skills`, {
                    hits: tag.hits,
                    total: tag.total,
                  })}
                  tone={tag.complete ? 'success' : 'neutral'}
                  size="sm"
                />
              ))}
            </View>
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              {meta}
            </Text>
            {roleHint ? <RoleHintLine hint={roleHint} showTitle={showRoleTitle} /> : null}
            {talent.highlightSkills.length > 0 ? (
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  gap: space[1],
                  marginTop: 4,
                }}
              >
                {talent.highlightSkills.map((s) => (
                  <Tag key={s} label={skillLabel(s, lang)} />
                ))}
              </View>
            ) : null}
          </View>
        </View>

        {/* Quick actions — only on SUBMITTED rows (the to_review folder). */}
        {app.status === 'SUBMITTED' && castingOpen ? (
          <View style={{ marginTop: space[3] }}>
            <Stack direction="row" gap={2}>
              <View style={{ flex: 1 }}>
                <Button
                  label={t('applications.shortlistCta')}
                  variant="primary"
                  size="sm"
                  fullWidth
                  loading={busy}
                  disabled={busy}
                  onPress={onShortlist}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  label={t('applications.rejectCta')}
                  variant="ghost"
                  size="sm"
                  fullWidth
                  disabled={busy}
                  onPress={onReject}
                />
              </View>
            </Stack>
          </View>
        ) : null}
      </Surface>
    </Pressable>
  );
}

/**
 * "For: Lead · role age 25–35". The age range turns warning-toned when the
 * applicant sits outside it, so the producer sees the mismatch on the row
 * instead of after opening it. Advisory only: casting is the producer's call.
 */
function RoleHintLine({
  hint,
  showTitle,
}: {
  hint: ApplicantRoleHint;
  showTitle: boolean;
}) {
  const { t } = useTranslation();
  const hasRange = hint.ageMin !== null || hint.ageMax !== null;
  if (!showTitle && !hasRange) return null;
  const outside = hint.ageFit === 'below' || hint.ageFit === 'above';
  return (
    <Text variant="caption" tone="tertiary" numberOfLines={1}>
      {showTitle ? t('applications.appliedFor', { role: isolate(hint.roleTitle) }) : ''}
      {showTitle && hasRange ? ' · ' : ''}
      {hasRange ? (
        <Text variant="caption" tone={outside ? 'danger' : 'tertiary'}>
          {t('applications.roleAgeRange', {
            range: numberRange(hint.ageMin ?? '–', hint.ageMax ?? '–'),
          })}
          {outside ? ` · ${t('applications.outsideAgeRange')}` : ''}
        </Text>
      ) : null}
    </Text>
  );
}

function roleHintFor(
  app: ApplicationView,
  rolesById: ReadonlyMap<string, ProjectView['roles'][number]>,
): ApplicantRoleHint | null {
  const role = rolesById.get(app.roleId);
  return app.talent && role ? applicantRoleHint(app.talent, role) : null;
}

function capitalize(s: string): string {
  if (!s) return s;
  // Folder mnemonics are snake_case; convert to PascalCase for the i18n key
  // (folder_to_review → ToReview).
  return s
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

export default withProducerRoute(ProjectApplicationsScreen);
