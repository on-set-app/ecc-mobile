import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import {
  Avatar,
  Button,
  HeaderTextButton,
  ListGroup,
  NativeHeader,
  Segment,
  Stack,
  Tag,
  Text,
  useConfirmSheet,
  useToast,
  type TagTone,
} from '@/src/design/components';
import { CheckGlyph } from '@/src/design/icons/glyphs';
import { MoreIcon } from '@/src/design/icons/MoreIcon';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, space } from '@/src/design/tokens';
import { API_ERROR_AUDIENCES, apiErrorCopy } from '@/src/lib/api-error-copy';
import { governorateLabel } from '@/src/lib/location-labels';
import { withProducerRoute } from '@/src/lib/route-guard';
import {
  listProjectApplications,
  rejectApplication,
  rejectApplications,
  shortlistApplication,
} from '@/src/lib/application-client';
import { isApplicationClosedError } from '@/src/lib/application-error-codes';
import { bulkRejectToasts } from '@/src/lib/bulk-reject';
import { canCompare, isRejectable, serializeCompareIds } from '@/src/lib/applicant-compare';
import {
  applicantRoleHint,
  projectAcceptsCastingActions,
  type ApplicantRoleHint,
} from '@/src/lib/applicant-role-context';
import { isolate } from '@/src/lib/bidi';
import {
  getProject,
  getProjectStats,
  markApplicationsSeen,
} from '@/src/lib/project-client';
import { folderCounts as toFolderCounts } from '@/src/lib/project-stats';
import { isMinorApplicant } from '@/src/lib/role-fit';
import { setApplicantQueue } from '@/src/lib/applicant-queue';
import { skillMatchTags } from '@/src/lib/skill-match';
import type { ApplicationFolder } from '@/src/shared/enums';
import type { ApplicantSort, ApplicationView } from '@/src/shared/dto/application';
import type { ProjectView } from '@/src/shared/dto/project';
import { VerifiedCheck } from '@/src/screens/casting/CastingBits';

// =============================================================================
// Producer applications list — Sprint 4 marketplace review surface.
// -----------------------------------------------------------------------------
// ON-SET 2 (R-11): native header whose title is the role (a pull-down when
// the project has several), "…" for sort and the Not this time folder, one
// stage segment, then an inset list of applicants. Tap a row to open the
// applicant; long press (or a VoiceOver action) triages a SUBMITTED row
// without leaving the list.
//
// Select mode (R-11 edit mode, from "…"): the title becomes the count, Done
// replaces "…", rows take a checkmark, and a bottom toolbar offers plain
// text actions: Compare (2–4 of one role, R-13) and Not this time (bulk,
// confirmed in a sheet, R-17).
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: ApplicationView[]; nextCursor: string | null };

/** The stage segment. The fourth folder, Not this time, is reached from "…". */
const STAGE_OPTIONS: ApplicationFolder[] = ['to_review', 'shortlist', 'booked'];
const AVATAR_SIZE = 52;
const ROW_MIN_HEIGHT = 72;
const CHECK_SIZE = 24;
/** Scroll clearance for the Select-mode toolbar (48 action + 2×8 + hairline). */
const TOOLBAR_CLEARANCE = 72;

/** Server caps this at 50; 20 is a screenful with room to page. */
const PAGE_SIZE = 20;

function ProjectApplicationsScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  // roleId arrives from a project-dashboard row ("3 new · 2 with tapes") so
  // the list opens on the role whose numbers the producer just tapped.
  const params = useLocalSearchParams<{ id: string; roleId?: string }>();
  const id = params.id;
  // The title pull-down clears the role with an empty string.
  const roleId = params.roleId ? params.roleId : undefined;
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
  const insets = useSafeAreaInsets();
  // R-11 Select mode. Ids, not rows: the list refetches on every focus.
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<readonly string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  // A different folder or role is a different list: what was ticked in the
  // old one is not on screen any more, so it must not stay selected.
  // Adjust-on-change, not an effect, so no render shows the stale ticks.
  const selectionScope = `${folder}|${roleId ?? ''}`;
  const [selectionScopeSeen, setSelectionScopeSeen] = useState(selectionScope);
  if (selectionScopeSeen !== selectionScope) {
    setSelectionScopeSeen(selectionScope);
    setSelected([]);
  }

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
      // A block closed it: "This application is closed.", then re-read.
      if (isApplicationClosedError(err)) void Promise.all([refresh(folder, sort), refreshCounts()]);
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
      if (isApplicationClosedError(err)) void Promise.all([refresh(folder, sort), refreshCounts()]);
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
  const currentRole = roleId ? rolesById.get(roleId) ?? null : null;
  const screenTitle =
    currentRole?.title ?? project?.title ?? t('applications.producer.title');
  const canSwitchRole = (project?.roles.length ?? 0) > 1;

  // The role is switched from the title (pull-down), not a control row.
  const openRoleMenu = () => {
    if (!project) return;
    confirmSheet.show({
      title: t('applications.producer.switchRoleTitle'),
      actions: [
        ...project.roles.map((role) => ({
          label: role.title,
          variant: 'secondary' as const,
          onPress: () => router.setParams({ roleId: role.id }),
        })),
        {
          label: t('applications.producer.allRoles'),
          variant: 'secondary' as const,
          onPress: () => router.setParams({ roleId: '' }),
        },
      ],
      cancelLabel: t('common.cancel'),
    });
  };

  // "…": sort and the Not this time folder. The message names the ranking
  // inputs — a producer can only trust the order if they can read what
  // produced it, and see that money isn't in it.
  const openMoreMenu = () => {
    confirmSheet.show({
      presentation: 'menu',
      title: t('applications.producer.moreTitle'),
      message: t(
        sort === 'TRUST' ? 'applications.sort.trustFooter' : 'applications.sort.newestFooter',
      ),
      actions: [
        ...(load.status === 'ready' && load.items.length > 0
          ? [
              {
                label: t('applications.producer.select.cta'),
                variant: 'secondary' as const,
                onPress: () => {
                  setSelected([]);
                  setSelectMode(true);
                },
              },
            ]
          : []),
        {
          label:
            sort === 'TRUST'
              ? t('applications.producer.sortNewest')
              : t('applications.producer.sortTrust'),
          variant: 'secondary',
          onPress: () => setSort(sort === 'TRUST' ? 'NEWEST' : 'TRUST'),
        },
        folder === 'no'
          ? {
              label: t('applications.producer.backToReview'),
              variant: 'secondary',
              onPress: () => setFolder('to_review'),
            }
          : {
              label: counts
                ? t('applications.producer.notThisTimeCount', { count: counts.no })
                : t('applications.folderNo'),
              variant: 'secondary',
              onPress: () => setFolder('no'),
            },
      ],
      cancelLabel: t('common.cancel'),
    });
  };

  // Row quick actions (long press / VoiceOver actions): the triage the old
  // inline Shortlist / Pass buttons gave, without a button pair on every row.
  const openRowActions = (app: ApplicationView) => {
    confirmSheet.show({
      title: app.talent?.displayName ?? '',
      actions: [
        {
          label: t('applications.shortlistCta'),
          variant: 'secondary',
          onPress: () => void onShortlist(app),
        },
        {
          label: t('applications.rejectCta'),
          variant: 'destructive',
          onPress: () => onReject(app),
        },
      ],
      cancelLabel: t('common.cancel'),
    });
  };

  // ---------------------------------------------------------------------------
  // Select mode (R-11 toolbar, R-13 Compare, R-17 bulk Not this time)
  // ---------------------------------------------------------------------------
  const items = load.status === 'ready' ? load.items : [];
  const selectedApps = items.filter((app) => selected.includes(app.id));
  // Only live applications can be told "Not this time"; the rest are skipped
  // by the server, so the count in the sheet is the people who will hear.
  const rejectableIds = selectedApps
    .filter((app) => isRejectable(app.status))
    .map((app) => app.id);
  const compareEnabled = canCompare(selectedApps);

  const exitSelect = () => {
    setSelectMode(false);
    setSelected([]);
  };
  const toggleSelected = (appId: string) =>
    setSelected((prev) =>
      prev.includes(appId) ? prev.filter((x) => x !== appId) : [...prev, appId],
    );

  const openCompare = () => {
    if (!id || !compareEnabled) return;
    router.push({
      pathname: '/projects/[id]/compare',
      params: {
        id,
        roleId: selectedApps[0].roleId,
        ids: serializeCompareIds(selectedApps.map((app) => app.id)),
      },
    } as never);
  };

  const doBulkReject = async (ids: readonly string[]) => {
    if (bulkBusy) return;
    setBulkBusy(true);
    try {
      const summary = await rejectApplications(ids);
      // SKIPPED (already final, or closed by a block) is never counted as
      // moved; a neutral line says how many could not be changed.
      const result = bulkRejectToasts(summary);
      if (result.info.length > 0) {
        toast.showInfo(result.info.map((line) => t(line.key, { count: line.count })).join(' '));
      }
      if (result.error) {
        toast.showServerError(t(result.error.key, { count: result.error.count }));
      }
      exitSelect();
      await Promise.all([refresh(folder, sort), refreshCounts()]);
    } catch {
      // A refused batch changes nothing, but a dropped connection or a 5xx
      // may land after the server committed. Never claim either way: say we
      // could not confirm, and reload so the list shows where everyone is.
      toast.showServerError(t('applications.producer.select.bulkUncertain'));
      exitSelect();
      await Promise.all([refresh(folder, sort), refreshCounts()]);
    } finally {
      setBulkBusy(false);
    }
  };

  // R-17: the one destructive bulk action confirms, saying how many people
  // will be told and that the message is kind and final.
  const openBulkReject = () => {
    const ids = rejectableIds;
    if (ids.length === 0 || bulkBusy) return;
    confirmSheet.show({
      title: t('applications.producer.select.bulkTitle'),
      message: t('applications.producer.select.bulkBody', { count: ids.length }),
      actions: [
        {
          label: t('applications.producer.select.bulkCta', { count: ids.length }),
          variant: 'destructive',
          onPress: () => void doBulkReject(ids),
        },
      ],
      cancelLabel: t('common.cancel'),
    });
  };

  const selectTitle =
    selected.length > 0
      ? t('applications.producer.select.titleCount', { count: selected.length })
      : t('applications.producer.select.titleNone');

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {/* Select mode: the count as the title, Done in place of "…". */}
      <NativeHeader
        title={selectMode ? selectTitle : screenTitle}
        titleView={
          !selectMode && canSwitchRole
            ? () => <RoleTitleButton title={screenTitle} onPress={openRoleMenu} />
            : undefined
        }
        rightAction={
          selectMode
            ? {
                label: t('applications.producer.select.done'),
                onPress: exitSelect,
                emphasized: true,
              }
            : undefined
        }
        right={
          selectMode
            ? undefined
            : () => (
                <Pressable
                  onPress={openMoreMenu}
                  accessibilityRole="button"
                  accessibilityLabel={t('applications.producer.moreA11y')}
                  style={{
                    minWidth: MIN_TOUCH_TARGET,
                    minHeight: MIN_TOUCH_TARGET,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <MoreIcon color={theme.text.primary} size={22} />
                </Pressable>
              )
        }
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[3],
          paddingBottom: selectMode ? TOOLBAR_CLEARANCE + insets.bottom : space[16],
          gap: space[4],
        }}
      >
        {/* One control row: the stages. "Not this time" lives in "…". */}
        <Segment<ApplicationFolder>
          value={folder === 'no' ? null : folder}
          onChange={setFolder}
          options={STAGE_OPTIONS.map((f) => ({
            value: f,
            label: t(`applications.folder${capitalize(f)}`),
          }))}
          widths="content"
        />

        {load.status === 'loading' ? (
          <View style={{ paddingVertical: space[10], alignItems: 'center' }}>
            <ActivityIndicator color={theme.text.secondary} />
          </View>
        ) : load.status === 'error' ? (
          <Text variant="callout" tone="secondary" align="center" style={{ paddingVertical: space[8] }}>
            {load.message}
          </Text>
        ) : load.items.length === 0 ? (
          <Stack gap={1} style={{ alignItems: 'center', paddingVertical: space[10] }}>
            <Text variant="headline" align="center">
              {folder === 'to_review'
                ? t('applications.producer.emptyReviewTitle')
                : t('applications.producer.emptyFolderTitle')}
            </Text>
            <Text variant="subhead" tone="secondary" align="center">
              {folder === 'to_review'
                ? t('applications.producer.emptyReviewBody')
                : t('applications.emptyForProducer')}
            </Text>
          </Stack>
        ) : (
          <Stack gap={4}>
            <ListGroup header={folder === 'no' ? t('applications.folderNo') : undefined}>
              {load.items.map((app) => (
                <ApplicantRow
                  key={app.id}
                  app={app}
                  lang={lang}
                  busy={busyId === app.id}
                  roleHint={roleHintFor(app, rolesById)}
                  showRoleTitle={showRoleTitle}
                  selection={
                    selectMode
                      ? { selected: selected.includes(app.id), onToggle: () => toggleSelected(app.id) }
                      : undefined
                  }
                  onTriage={
                    !selectMode && app.status === 'SUBMITTED' && castingOpen && !busyId
                      ? () => openRowActions(app)
                      : undefined
                  }
                  onShortlist={() => void onShortlist(app)}
                  onReject={() => onReject(app)}
                  onPress={() =>
                    router.push({
                      pathname: '/applications/[id]',
                      params: { id: app.id },
                    } as never)
                  }
                />
              ))}
            </ListGroup>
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
            <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }}>
              {t(
                sort === 'TRUST'
                  ? 'applications.sort.trustFooter'
                  : 'applications.sort.newestFooter',
              )}
            </Text>
          </Stack>
        )}
      </ScrollView>

      {selectMode ? (
        <SelectToolbar
          bottomInset={insets.bottom}
          busy={bulkBusy}
          compareEnabled={compareEnabled}
          rejectEnabled={rejectableIds.length > 0}
          onCompare={openCompare}
          onReject={openBulkReject}
        />
      ) : null}
    </View>
  );
}

// =============================================================================
// SelectToolbar — the edit-mode toolbar (HIG): plain text actions, no amber.
// Compare leads; the destructive Not this time sits at the trailing end.
// =============================================================================
function SelectToolbar({
  bottomInset,
  busy,
  compareEnabled,
  rejectEnabled,
  onCompare,
  onReject,
}: {
  bottomInset: number;
  busy: boolean;
  compareEnabled: boolean;
  rejectEnabled: boolean;
  onCompare: () => void;
  onReject: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: space[3],
        paddingTop: space[2],
        paddingBottom: bottomInset + space[2],
        backgroundColor: theme.bg,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: theme.border,
      }}
    >
      <HeaderTextButton
        label={t('applications.producer.select.compareCta')}
        onPress={onCompare}
        disabled={!compareEnabled || busy}
      />
      {busy ? (
        <ActivityIndicator color={theme.text.secondary} />
      ) : (
        <HeaderTextButton
          label={t('applications.rejectCta')}
          onPress={onReject}
          disabled={!rejectEnabled}
          tone="danger"
        />
      )}
    </View>
  );
}

// =============================================================================
// RoleTitleButton — the navigation-bar title as a pull-down: the role name and
// a small chevron. Switching the role happens here, not in a control row.
// =============================================================================
function RoleTitleButton({ title, onPress }: { title: string; onPress: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={t('applications.producer.switchRoleHint')}
      style={{
        minHeight: MIN_TOUCH_TARGET,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[1],
        maxWidth: 240,
      }}
    >
      <Text variant="headline" numberOfLines={1} uiDirection style={{ flexShrink: 1 }}>
        {title}
      </Text>
      <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
        <Path
          d="M6 9l6 6 6-6"
          stroke={theme.text.primary}
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </Pressable>
  );
}

// =============================================================================
// ApplicantRow — headshot, name with the verified check, one meta line, one
// status tag trailing. Long press (and the VoiceOver actions) offer the quick
// triage: Shortlist / Not this time.
// =============================================================================
function ApplicantRow({
  app,
  lang,
  busy,
  roleHint,
  showRoleTitle,
  selection,
  onTriage,
  onShortlist,
  onReject,
  onPress,
}: {
  app: ApplicationView;
  lang: 'en' | 'ar';
  busy: boolean;
  roleHint: ApplicantRoleHint | null;
  showRoleTitle: boolean;
  /** Present in Select mode: the row toggles instead of opening. */
  selection?: { selected: boolean; onToggle: () => void };
  /** Present only while the row can be triaged (SUBMITTED, casting open). */
  onTriage?: () => void;
  onShortlist: () => void;
  onReject: () => void;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  if (!app.talent) return null;
  const { talent } = app;

  // Q1 (P-27): a minor in an adult role's inbox is something the producer
  // has to see before opening the row, so it leads the meta line in the
  // danger tone. An age outside the role's range is advisory (casting is
  // their call): it follows the age as plain words, not a colour alarm.
  const outsideAge = roleHint?.ageFit === 'below' || roleHint?.ageFit === 'above';
  const warnings = isMinorApplicant(talent)
    ? [t('applications.minor', { defaultValue: 'Minor' })]
    : [];
  // UI-language place only (the governorate): the stored city is often
  // Arabic, and "الأقصر, Luxor" in an English row truncates mid-word.
  const meta = [
    talent.ageYears !== null ? `${talent.ageYears}` : null,
    talent.governorate ? isolate(governorateLabel(talent.governorate, lang)) : null,
    // Only on rows where it is true, and short.
    outsideAge ? t('applications.producer.outsideAgeShort') : null,
    showRoleTitle && roleHint ? isolate(roleHint.roleTitle) : null,
    // The ranking inputs, shown on the row they ordered.
    ...skillMatchTags(app.skillMatch).map((tag) =>
      t(`applications.trust.${tag.kind}Skills`, { hits: tag.hits, total: tag.total }),
    ),
  ]
    .filter(Boolean)
    .join(' · ');

  // Trailing status only when it adds to the folder: an offer out, a
  // withdrawal, else the tape if there is one.
  const status: { label: string; tone: TagTone } | null =
    app.status === 'SHORTLISTED' && app.activeBookingId
      ? { label: t('applications.producer.offerSent'), tone: 'accent' }
      : app.status === 'WITHDRAWN'
        ? { label: t('applications.status.WITHDRAWN'), tone: 'neutral' }
        : app.hasTape
          ? { label: t('applications.trust.hasTape'), tone: 'neutral' }
          : null;

  const label = [talent.displayName, talent.verifiedAt ? t('applications.trust.verified') : null, ...warnings, meta, status?.label]
    .filter(Boolean)
    .join(', ');

  if (selection) {
    return (
      <Pressable
        onPress={selection.onToggle}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: selection.selected }}
        accessibilityLabel={label}
        accessibilityHint={t('applications.producer.select.rowA11y', {
          name: isolate(talent.displayName),
        })}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[3],
          minHeight: ROW_MIN_HEIGHT,
          paddingHorizontal: space[4],
          paddingVertical: space[3],
          backgroundColor: pressed ? theme.pressedFill : 'transparent',
        })}
      >
        <View
          style={{
            width: CHECK_SIZE,
            height: CHECK_SIZE,
            borderRadius: CHECK_SIZE / 2,
            alignItems: 'center',
            justifyContent: 'center',
            // Ink does the selecting (DESIGN.md), never amber.
            backgroundColor: selection.selected ? theme.text.primary : 'transparent',
            borderWidth: selection.selected ? 0 : 1.5,
            borderColor: theme.borderControl,
          }}
        >
          {selection.selected ? <CheckGlyph size={15} color={theme.bg} /> : null}
        </View>
        <Avatar photoUrl={talent.primaryPhotoUrl} name={talent.displayName} size={AVATAR_SIZE} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
            <Text variant="rowTitle" numberOfLines={1} style={{ flexShrink: 1 }}>
              {talent.displayName}
            </Text>
            {talent.verifiedAt ? <VerifiedCheck size={15} /> : null}
          </View>
          <Text variant="subhead" tone="secondary" numberOfLines={1}>
            {warnings.length > 0 ? (
              <Text variant="subhead" tone="danger">
                {warnings.join(' · ')}
                {meta ? ' · ' : ''}
              </Text>
            ) : null}
            {meta}
          </Text>
        </View>
        {status ? <Tag label={status.label} tone={status.tone} /> : null}
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onTriage}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityActions={
        onTriage
          ? [
              { name: 'shortlist', label: t('applications.shortlistCta') },
              { name: 'reject', label: t('applications.rejectCta') },
            ]
          : undefined
      }
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'shortlist') onShortlist();
        if (e.nativeEvent.actionName === 'reject') onReject();
      }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        minHeight: ROW_MIN_HEIGHT,
        paddingHorizontal: space[4],
        paddingVertical: space[3],
        backgroundColor: pressed ? theme.pressedFill : 'transparent',
      })}
    >
      <Avatar photoUrl={talent.primaryPhotoUrl} name={talent.displayName} size={AVATAR_SIZE} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
          <Text variant="rowTitle" numberOfLines={1} style={{ flexShrink: 1 }}>
            {talent.displayName}
          </Text>
          {talent.verifiedAt ? <VerifiedCheck size={15} /> : null}
        </View>
        <Text variant="subhead" tone="secondary" numberOfLines={1}>
          {warnings.length > 0 ? (
            <Text variant="subhead" tone="danger">
              {warnings.join(' · ')}
              {meta ? ' · ' : ''}
            </Text>
          ) : null}
          {meta}
        </Text>
      </View>
      {busy ? (
        <ActivityIndicator color={theme.text.secondary} />
      ) : status ? (
        <Tag label={status.label} tone={status.tone} />
      ) : null}
    </Pressable>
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
