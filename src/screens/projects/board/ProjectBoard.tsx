import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Button,
  type ConfirmSheetAction,
  EmptyState,
  ListGroup,
  Notice,
  Section,
  Segment,
  Stack,
  Text,
  useConfirmSheet,
  useToast,
  useScrollUnderNavBar,
} from '@/src/design/components';
import { MoreIcon } from '@/src/design/icons/MoreIcon';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { API_ERROR_AUDIENCES, apiErrorCopy } from '@/src/lib/api-error-copy';
import {
  listProjectApplications,
  rejectApplication,
  rejectApplications,
  shortlistApplication,
} from '@/src/lib/application-client';
import { isApplicationClosedError } from '@/src/lib/application-error-codes';
import { canCompare, COMPARE_MIN, serializeCompareIds } from '@/src/lib/applicant-compare';
import { DecisionEvents, isDecisionPending, onDecisionChange, scheduleDecision, undoAction } from '@/src/lib/applicant-decision';
import { firstName } from '@/src/lib/applicant-notes';
import { setApplicantQueue } from '@/src/lib/applicant-queue';
import {
  applicantRoleHint,
  projectAcceptsCastingActions,
  type ApplicantRoleHint,
} from '@/src/lib/applicant-role-context';
import { isolate } from '@/src/lib/bidi';
import { listProducerBookings } from '@/src/lib/booking-client';
import { bulkRejectToasts } from '@/src/lib/bulk-reject';
import { selectActions, shortlistMany } from '@/src/lib/board-select-actions';
import { appDeferredCommits, UNDO_COMMIT_DELAY_MS } from '@/src/lib/deferred-commit';
import { toCalendarDay, todayCalendarDay } from '@/src/lib/calendar-days';
import { collectPages } from '@/src/lib/collect-pages';
import { cityLabel, governorateLabel, locationLabel } from '@/src/lib/location-labels';
import { nextShootDay, shootBounds } from '@/src/lib/producer-today';
import {
  BOARD_HINT_KEYS,
  BOARD_SEGMENTS,
  boardCounts,
  boardRoleId,
  BoardSegments,
  bookingSegmentComplete,
  bookingsInSegment,
  CLOSED_OFFERS_VIEW,
  closedOffers,
  countsAfterTriage,
  folderForView,
  issuedApplicationIds,
  NOT_THIS_TIME_VIEW,
  parseBoardView,
  scopeBookings,
  SwipeActions,
  withoutOffers,
  type BoardCounts,
  type BookingReads,
  type BoardSegment,
  type BoardView,
  type SwipeAction,
} from '@/src/lib/project-board';
import { getProject, getProjectStats, markApplicationsSeen } from '@/src/lib/project-client';
import { applicantMarks } from '@/src/lib/guardian-minors';
import { isArchivedDraft, mayEditProject } from '@/src/lib/project-lifecycle';
import { projectEditHref } from '@/src/lib/retired-project-routes';
import { isProjectTeamRefusal, projectAllows } from '@/src/lib/project-team';
import { safeBack } from '@/src/lib/safe-back';
import { skillMatchTags } from '@/src/lib/skill-match';
import { bookingDates } from '@/src/screens/booking/booking-facts';
import { formatProjectWhen } from '@/src/screens/projects/format-date';
import { ProjectPage } from '@/src/screens/projects/ProjectPage';
import { ReopenApplicationsCard } from '@/src/screens/projects/ReopenApplicationsCard';
import { formatSentDay, formatShootDay } from '@/src/screens/projects/sent-day';
import type { ApplicantSort, ApplicationView } from '@/src/shared/dto/application';
import type { BookingView } from '@/src/shared/dto/booking';
import type { ProjectStats, ProjectView } from '@/src/shared/dto/project';
import { ApplicationStatuses, BookingStatuses } from '@/src/shared/enums';
import { talentCategoryLabel } from '@/src/lib/talent-types';
import type { TFunction } from 'i18next';
import { useGuardianMinors } from '@/src/store/public-features';

import { BULK_REJECT_ANCHOR, metaLine, PersonRow, SelectToolbar, type RowStatus } from './BoardRows';

// =============================================================================
// Project board (simplification step 4).
// -----------------------------------------------------------------------------
// A project's applicants, one role at a time (UI/UX step 4b layout), opened
// from the project page's Applicants, Bookings and role rows and from the
// Needs you rows. The native navigation bar: the system Back, the role
// title as a menu to switch role (or all roles), Select (while there is a
// list to pick from), and a round "…" holding sort, the cancelled and
// declined offers, and the project's own
// screens (Edit project; client links; project details; Project team).
// Finishing, archiving and deleting are in the project page's "…". UX phase
// B6: each entry shows only where the caller's permission allows it.
//
// Content: the facts line "Project · dates · place", then one segmented
// control, scrolling sideways when the five do not fit:
//
//   New N · Shortlist N · Offers N · Booked N · Rejected N
//                                                  (src/lib/project-board.ts)
//
// New and Shortlist list applications (to_review / shortlist folders, the
// people with an offer out left out of Shortlist); Offers and Booked list the
// project's bookings for the role (ISSUED; ACCEPTED and COMPLETED). Booked is
// the one place a project's bookings appear: it replaces the old Bookings
// tab, one project at a time. Rejected (the Not this time folder: REJECTED
// and WITHDRAWN) is the fifth segment. A hint line under each list says what to do; on the
// Shortlist, Casting actions compares the people on it.
//
// New rows swipe: toward the end edge to shortlist, toward the start for Not
// this time (held for its Undo window before it is sent, as on the
// applicant page: it tells the talent). Both leave the list at once, come
// back with a message when the server refuses, and both are offered as
// accessibility actions and on long press.
//
// Tapping a person opens the applicant (app/applications/[id]); an Offers or
// Booked row opens the booking, where an offer is cancelled or a shoot marked
// complete. "…" also lists the project's cancelled and declined bookings,
// read-only. Select mode (the header's Select, or Compare on a Shortlist
// longer than Compare takes): Compare, Shortlist (one call per person) and
// bulk Not this time (board-select-actions.ts). Its title and Done take the
// header's place. A person whose decision the applicant page holds for its
// Undo window is left out until it settles (applicant-decision.ts).
//
// The bookings are read a bounded number of pages per folder: when a read
// stops short, its segment shows no number and its list says it is capped.
// =============================================================================

type AppsLoad =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: ApplicationView[]; nextCursor: string | null };

type BookingsLoad =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; items: BookingView[]; reads: BookingReads };

type ClosedLoad =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; items: BookingView[]; complete: boolean };

/** Server caps applicants at 50; 20 is a screenful with room to page. */
const PAGE_SIZE = 20;
/** Bookings per page (the API max) and pages per folder. */
const BOOKINGS_PAGE_SIZE = 50;
const BOOKINGS_MAX_PAGES = 4;
/** The most bookings one folder read lists (the capped footnote's number). */
const BOOKINGS_CAP = BOOKINGS_PAGE_SIZE * BOOKINGS_MAX_PAGES;
/** Scroll clearance for the Select-mode toolbar (48 action + 2×8 + hairline). */
const TOOLBAR_CLEARANCE = 72;
const MORE_ICON_SIZE = 22;
/** The board's segments: the four stages, then Rejected (Not this time). */
type BoardTab = BoardSegment | typeof NOT_THIS_TIME_VIEW;

const SEGMENT_LABEL_KEYS: Record<BoardSegment, string> = {
  new: 'projects.board.segments.new',
  shortlist: 'projects.board.segments.shortlist',
  offers: 'projects.board.segments.offers',
  booked: 'projects.board.segments.booked',
};

export function ProjectBoard({ initialProject }: { initialProject: ProjectView }) {
  const underNavBar = useScrollUnderNavBar();
  const { t, i18n } = useTranslation();
  const guardianMinors = useGuardianMinors();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const router = useRouter();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string; roleId?: string; segment?: string }>();
  const id = initialProject.id;

  const [project, setProject] = useState<ProjectView>(initialProject);
  const roleId = boardRoleId(params.roleId, project.roles);

  // The segment opens where the link said (a Needs you row, an old route);
  // a later param change (same screen, new link) moves it again.
  const [view, setView] = useState<BoardView>(() => parseBoardView(params.segment));
  const [segmentParamSeen, setSegmentParamSeen] = useState(params.segment);
  if (segmentParamSeen !== params.segment) {
    setSegmentParamSeen(params.segment);
    setView(parseBoardView(params.segment));
  }
  const folder = folderForView(view);

  // ON-SET Phase 6 — trust-first by default; "…" switches to newest.
  const [sort, setSort] = useState<ApplicantSort>('TRUST');
  const [apps, setApps] = useState<AppsLoad>({ status: 'loading' });
  const [bookings, setBookings] = useState<BookingsLoad>({ status: 'loading' });
  // Cancelled and declined: read only when that view is open.
  const [closed, setClosed] = useState<ClosedLoad>({ status: 'loading' });
  // A New row holds a swipe: the list stops scrolling until it lets go.
  const [swipeActive, setSwipeActive] = useState(false);
  const [stats, setStats] = useState<ProjectStats | null>(null);
  // Optimistic counts while a swipe is with the server; null = the reads'.
  const [countsOverride, setCountsOverride] = useState<BoardCounts | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  // The latest applicants request: an older one landing late is dropped.
  const appsRequestRef = useRef(0);
  const inFlightRef = useRef(0);
  // The role New was last marked seen for: once per role, on its first load.
  const markedSeenRef = useRef<string | null>(null);

  // R-11 Select mode. Ids, not rows: the list refetches on every focus.
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<readonly string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  // A different view or role is a different list: nothing stays ticked.
  // Adjust-on-change, not an effect, so no render shows stale ticks.
  const selectionScope = `${view}|${roleId ?? ''}`;
  const [selectionScopeSeen, setSelectionScopeSeen] = useState(selectionScope);
  if (selectionScopeSeen !== selectionScope) {
    setSelectionScopeSeen(selectionScope);
    setSelected([]);
    setSelectMode(false);
  }

  const castingOpen = projectAcceptsCastingActions(project);
  // UX phase B6: what the caller's permission on the project allows. Row
  // triage (swipe, long press) shortlists; it also decides only for those
  // who may (a reviewer just shortlists).
  const can = (action: Parameters<typeof projectAllows>[1]) => projectAllows(project, action);
  const canTriageRows = castingOpen && can('APPLICANT_SHORTLIST');
  const canDecide = can('APPLICANT_DECIDE');

  // ---------------------------------------------------------------------------
  // Reads
  // ---------------------------------------------------------------------------

  const refreshProject = useCallback(async () => {
    try {
      setProject(await getProject(id));
    } catch {
      // Keep the project on screen; the next focus tries again.
    }
  }, [id]);

  // Counts come from the stats aggregate, scoped to the role when the board
  // is. A failure keeps the last numbers rather than blanking them. A read
  // that lands with no swipe in flight replaces the optimistic counts.
  const refreshCounts = useCallback(async () => {
    try {
      const next = await getProjectStats(id);
      setStats(next);
      if (inFlightRef.current === 0) setCountsOverride(null);
    } catch {
      // Stale counts beat none; the optimistic ones stay until a read lands.
    }
  }, [id]);

  const readBookings = useCallback(
    (bookingFolder: 'active' | 'completed' | 'cancelled') =>
      collectPages(
        (cursor) =>
          listProducerBookings({
            folder: bookingFolder,
            projectId: id,
            limit: BOOKINGS_PAGE_SIZE,
            cursor,
          }),
        BOOKINGS_MAX_PAGES,
      ),
    [id],
  );

  // Offers and Booked are the project's bookings, read whole up to a cap (a
  // project has tens): active (ISSUED + ACCEPTED) and completed.
  const refreshBookings = useCallback(async () => {
    try {
      const [active, completed] = await Promise.all([readBookings('active'), readBookings('completed')]);
      setBookings({
        status: 'ready',
        items: [...active.items, ...completed.items],
        reads: { active: active.complete, completed: completed.complete },
      });
    } catch {
      // Keep what is on screen; only a first read that fails says so.
      setBookings((prev) => (prev.status === 'ready' ? prev : { status: 'error' }));
    }
  }, [readBookings]);

  const refreshClosed = useCallback(async () => {
    try {
      const read = await readBookings('cancelled');
      setClosed({ status: 'ready', items: closedOffers(read.items), complete: read.complete });
    } catch {
      setClosed((prev) => (prev.status === 'ready' ? prev : { status: 'error' }));
    }
  }, [readBookings]);

  const refreshApps = useCallback(
    async (target: BoardView, targetSort: ApplicantSort) => {
      const targetFolder = folderForView(target);
      if (!targetFolder) return;
      appsRequestRef.current += 1;
      const request = appsRequestRef.current;
      try {
        const result = await listProjectApplications(id, {
          folder: targetFolder,
          limit: PAGE_SIZE,
          sort: targetSort,
          ...(roleId ? { roleId } : {}),
        });
        if (request !== appsRequestRef.current) return;
        setApps({ status: 'ready', items: result.items, nextCursor: result.nextCursor });
      } catch (err) {
        if (request !== appsRequestRef.current) return;
        const message = apiErrorCopy(err, t, {
          fallbackKey: 'applications.errors.load',
          audience: API_ERROR_AUDIENCES.PRODUCER,
        });
        // A refresh that fails keeps the rows on screen and says so.
        setApps((prev) => (prev.status === 'ready' ? prev : { status: 'error', message }));
        toast.showServerError(message);
      }
    },
    [id, roleId, t, toast],
  );

  useFocusEffect(
    useCallback(() => {
      void refreshProject();
      void refreshCounts();
      void refreshBookings();
    }, [refreshProject, refreshCounts, refreshBookings]),
  );

  // A new view, sort or role is a new list: show the spinner, not the old rows.
  const appsKey = `${view}|${sort}|${roleId ?? ''}`;
  const [appsKeySeen, setAppsKeySeen] = useState(appsKey);
  if (appsKeySeen !== appsKey) {
    setAppsKeySeen(appsKey);
    setApps({ status: 'loading' });
  }

  useFocusEffect(
    useCallback(() => {
      if (view === CLOSED_OFFERS_VIEW) void refreshClosed();
      else void refreshApps(view, sort);
    }, [refreshApps, refreshClosed, view, sort]),
  );

  const loadMore = useCallback(async () => {
    if (!folder || apps.status !== 'ready' || !apps.nextCursor || loadingMore) return;
    setLoadingMore(true);
    // A refresh, or another view, sort or role, while this page is out
    // makes it stale: it is dropped rather than appended to the new list.
    const request = appsRequestRef.current;
    try {
      const result = await listProjectApplications(id, {
        folder,
        limit: PAGE_SIZE,
        sort,
        cursor: apps.nextCursor,
        ...(roleId ? { roleId } : {}),
      });
      if (request !== appsRequestRef.current) return;
      setApps((prev) =>
        prev.status === 'ready'
          ? { ...prev, items: [...prev.items, ...result.items], nextCursor: result.nextCursor }
          : prev,
      );
    } catch (err) {
      if (request !== appsRequestRef.current) return;
      toast.showServerError(
        apiErrorCopy(err, t, {
          fallbackKey: 'applications.errors.load',
          audience: API_ERROR_AUDIENCES.PRODUCER,
        }),
      );
    } finally {
      setLoadingMore(false);
    }
  }, [apps, folder, id, loadingMore, roleId, sort, t, toast]);

  // ---------------------------------------------------------------------------
  // Derived
  // ---------------------------------------------------------------------------

  const funnel = stats ? (roleId ? (stats.roles.find((r) => r.roleId === roleId) ?? null) : stats) : null;
  const scoped = useMemo(
    () => (bookings.status === 'ready' ? scopeBookings(bookings.items, roleId) : null),
    [bookings, roleId],
  );
  const reads = bookings.status === 'ready' ? bookings.reads : null;
  const counts = countsOverride ?? boardCounts(funnel, scoped, reads ?? undefined);
  // Shortlist leaves out the people with an offer out, so it waits for the
  // bookings (a failed read shows everyone rather than nothing).
  const shortlistPending = view === BoardSegments.Shortlist && bookings.status === 'loading';
  // A decision held for its Undo window (the applicant page's Not this
  // time) is not on the server yet: the person is left out until it settles.
  const [decisionsSeen, setDecisionsSeen] = useState(0);
  const appItems = useMemo(() => {
    if (apps.status !== 'ready') return [];
    // decisionsSeen: filter again whenever a decision is held or settles.
    void decisionsSeen;
    const live = apps.items.filter((app) => !isDecisionPending(appDeferredCommits, app.id));
    if (view !== BoardSegments.Shortlist) return live;
    return withoutOffers(live, issuedApplicationIds(scoped ?? []));
  }, [apps, scoped, view, decisionsSeen]);

  // The applicant page decides while this board waits under it: leave a held
  // person out at once, and read the list and counts again once it settles
  // (sent, refused, or undone).
  useEffect(
    () =>
      onDecisionChange((event) => {
        setDecisionsSeen((n) => n + 1);
        if (event.kind === DecisionEvents.Pending) return;
        if (view !== CLOSED_OFFERS_VIEW) void refreshApps(view, sort);
        void refreshCounts();
      }),
    [refreshApps, refreshCounts, sort, view],
  );
  const today = todayCalendarDay();
  const rolesById = new Map(project.roles.map((role) => [role.id, role]));
  const showRoleTitle = !roleId && project.roles.length > 1;
  const currentRole = roleId ? (rolesById.get(roleId) ?? null) : null;

  // Hand the ordered ids to the applicant screen ("Applicant 3 of 24", next
  // and previous), republished whenever the list changes.
  useEffect(() => {
    if (!folder || apps.status !== 'ready') return;
    const total =
      view === NOT_THIS_TIME_VIEW ? counts.rejected : view === BoardSegments.New ? counts.new : counts.shortlist;
    // The server still counts a person whose decision is held: not the list.
    const held = apps.status === 'ready' ? apps.items.filter((app) => isDecisionPending(appDeferredCommits, app.id)).length : 0;
    setApplicantQueue({
      projectId: id,
      roleId,
      folder,
      ids: appItems.map((app) => app.id),
      total: total === null || total === undefined ? appItems.length : Math.max(0, total - held),
    });
  }, [apps, appItems, counts.new, counts.shortlist, counts.rejected, folder, id, roleId, view]);

  // Mark seen once New applicants have actually landed: the one thing the
  // server cannot know (it never clears the badge on a GET). Once per role,
  // on its first list: a swipe or a page more is not a new look.
  const newLanded = view === BoardSegments.New && apps.status === 'ready' && apps.items.length > 0;
  useEffect(() => {
    if (!newLanded) return;
    const key = roleId ?? '';
    if (markedSeenRef.current === key) return;
    markedSeenRef.current = key;
    void markApplicationsSeen(id, roleId ? { roleId } : {}).catch(() => undefined);
  }, [newLanded, id, roleId]);

  // ---------------------------------------------------------------------------
  // Triage: swipe, long press and accessibility actions, optimistic
  // ---------------------------------------------------------------------------

  // The last swipe to settle reads the counts again; they replace the
  // optimistic ones only when that read succeeds (refreshCounts).
  const settleTriage = useCallback(async () => {
    inFlightRef.current -= 1;
    if (inFlightRef.current > 0) return;
    await refreshCounts();
  }, [refreshCounts]);

  const triage = useCallback(
    async (app: ApplicationView, action: SwipeAction) => {
      if (apps.status !== 'ready') return;
      const index = apps.items.findIndex((a) => a.id === app.id);
      if (index < 0) return;
      inFlightRef.current += 1;
      setApps((prev) =>
        prev.status === 'ready' ? { ...prev, items: prev.items.filter((a) => a.id !== app.id) } : prev,
      );
      setCountsOverride((prev) => countsAfterTriage(prev ?? counts, action));
      try {
        if (action === SwipeActions.Shortlist) await shortlistApplication(app.id);
        else await rejectApplication(app.id);
        // The same words as the applicant page: "Omar moved to Shortlist".
        const name = isolate(firstName(app.talent?.displayName) || app.talent?.displayName || '');
        toast.showSuccess(
          action === SwipeActions.Shortlist
            ? t('applications.decision.movedShortlist', { name })
            : t('applications.decision.movedNotThisTime', { name }),
        );
      } catch (err) {
        // Roll back: the person returns where they were, the counts with them.
        setApps((prev) => {
          if (prev.status !== 'ready' || prev.items.some((a) => a.id === app.id)) return prev;
          const items = [...prev.items];
          items.splice(Math.min(index, items.length), 0, app);
          return { ...prev, items };
        });
        setCountsOverride((prev) => (prev ? countsAfterTriage(prev, action, true) : prev));
        // A block closed it: "This application is closed.", then re-read so
        // the closed row leaves the board.
        if (isApplicationClosedError(err)) void refreshApps(view, sort);
        // The caller's permission changed under them: re-read the project.
        if (isProjectTeamRefusal(err)) void refreshProject();
        toast.showServerError(
          apiErrorCopy(err, t, {
            fallbackKey:
              action === SwipeActions.Shortlist
                ? 'applications.errors.shortlistFailed'
                : 'applications.errors.rejectFailed',
            audience: API_ERROR_AUDIENCES.PRODUCER,
          }),
        );
      } finally {
        void settleTriage();
      }
    },
    [apps, counts, refreshApps, refreshProject, settleTriage, sort, t, toast, view],
  );

  // Not this time tells the talent, so it is held for the Undo window
  // first (applicant-decision.ts), as on the applicant page: no "Are you
  // sure?", an Undo instead. The held person leaves the list at once (the
  // decision listener above), and the list is read again once it settles.
  const deferReject = useCallback(
    (app: ApplicationView) => {
      const name = isolate(firstName(app.talent?.displayName) || app.talent?.displayName || '');
      const decision = scheduleDecision({
        scheduler: appDeferredCommits,
        applicationId: app.id,
        delayMs: UNDO_COMMIT_DELAY_MS,
        send: () => rejectApplication(app.id),
        onFailed: (err) => {
          if (isProjectTeamRefusal(err)) void refreshProject();
          toast.showServerError(
            isApplicationClosedError(err)
              ? apiErrorCopy(err, t, { fallbackKey: 'applications.errors.rejectFailed', audience: API_ERROR_AUDIENCES.PRODUCER })
              : t('applications.decision.notThisTimeFailed', { name }),
          );
        },
      });
      toast.showSuccess(t('applications.decision.movedNotThisTime', { name }), {
        action: undoAction({ decision, name, label: t('common.undo'), t, toast }),
      });
    },
    [refreshProject, t, toast],
  );

  const onSwipe = (app: ApplicationView, action: SwipeAction) => {
    if (action === SwipeActions.Shortlist) void triage(app, action);
    else if (canDecide) deferReject(app);
  };

  const openRowActions = (app: ApplicationView) => {
    confirmSheet.show({
      title: app.talent?.displayName ?? '',
      actions: [
        {
          label: t('applications.shortlistCta'),
          variant: 'secondary',
          onPress: () => void triage(app, SwipeActions.Shortlist),
        },
        ...(canDecide
          ? [{ label: t('applications.rejectCta'), variant: 'destructive' as const, onPress: () => deferReject(app) }]
          : []),
      ],
      cancelLabel: t('common.cancel'),
    });
  };

  // ---------------------------------------------------------------------------
  // Select mode (R-11 toolbar, R-13 Compare, R-17 bulk Not this time)
  // ---------------------------------------------------------------------------

  const selectedApps = appItems.filter((app) => selected.includes(app.id));
  const {
    compareEnabled,
    shortlistIds,
    rejectIds: rejectableIds,
  } = selectActions({
    selected: selectedApps,
    mayShortlist: can('APPLICANT_SHORTLIST'),
    mayDecide: canDecide,
    castingOpen,
  });

  const exitSelect = () => {
    setSelectMode(false);
    setSelected([]);
  };
  const toggleSelected = (appId: string) =>
    setSelected((prev) => (prev.includes(appId) ? prev.filter((x) => x !== appId) : [...prev, appId]));

  const openCompare = () => {
    if (!compareEnabled) return;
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
    } catch {
      // A refused batch changes nothing, but a dropped connection may land
      // after the server committed: never claim either way, and reload.
      toast.showServerError(t('applications.producer.select.bulkUncertain'));
    } finally {
      exitSelect();
      await Promise.all([refreshApps(view, sort), refreshCounts()]);
      setBulkBusy(false);
    }
  };

  // Shortlist from Select mode: one shortlist per person (the server has no
  // bulk route), then the list says where everyone stands.
  const doBulkShortlist = async () => {
    const ids = shortlistIds ?? [];
    if (ids.length === 0 || bulkBusy) return;
    setBulkBusy(true);
    try {
      const result = await shortlistMany(ids, shortlistApplication);
      if (result.shortlisted.length > 0) {
        toast.showSuccess(t('applications.producer.select.shortlistDone', { count: result.shortlisted.length }));
      }
      if (result.failed.length > 0) {
        if (isProjectTeamRefusal(result.firstError)) void refreshProject();
        toast.showServerError(t('applications.producer.select.shortlistFailed', { count: result.failed.length }));
      }
    } finally {
      exitSelect();
      await Promise.all([refreshApps(view, sort), refreshCounts()]);
      setBulkBusy(false);
    }
  };

  const openBulkReject = () => {
    const ids = rejectableIds ?? [];
    if (ids.length === 0 || bulkBusy) return;
    confirmSheet.show({
      anchor: BULK_REJECT_ANCHOR,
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

  // ---------------------------------------------------------------------------
  // Menus
  // ---------------------------------------------------------------------------

  // The role switcher grows from the bar's title (NativeHeader titleMenu).
  const roleMenuActions = [
    ...project.roles.map((role) => ({
      label: role.title,
      variant: 'secondary' as const,
      selected: role.id === roleId,
      onPress: () => router.setParams({ roleId: role.id }),
    })),
    {
      label: t('applications.producer.allRoles'),
      variant: 'secondary' as const,
      selected: roleId === null,
      onPress: () => router.setParams({ roleId: '' }),
    },
  ];

  const go = (pathname: string, extra: Record<string, string> = {}) =>
    router.push({ pathname, params: { id, ...extra } } as never);

  // Select is in the header, beside "…", while there is a list to pick from.
  const canSelect = folder !== null && appItems.length > 0;
  const enterSelect = () => {
    setSelected([]);
    setSelectMode(true);
  };

  // "…": the list's own controls first (sort, Not this time), then the
  // project's screens and actions. The message names the ranking inputs
  // when the list is ordered by them.
  const openMoreMenu = () => {
    const actions: ConfirmSheetAction[] = [];
    if (folder) {
      actions.push({
        label: sort === 'TRUST' ? t('applications.producer.sortNewest') : t('applications.producer.sortTrust'),
        variant: 'secondary',
        onPress: () => setSort(sort === 'TRUST' ? 'NEWEST' : 'TRUST'),
      });
    }
    // The one folder off the segments: the cancelled and declined bookings.
    // From it, the way back is New.
    if (view === CLOSED_OFFERS_VIEW) {
      actions.push({
        label: t('projects.board.menu.backToNew'),
        variant: 'secondary',
        onPress: () => setView(BoardSegments.New),
      });
    } else {
      actions.push({
        label: t('projects.board.menu.closedOffers'),
        variant: 'secondary',
        onPress: () => {
          setClosed({ status: 'loading' });
          setView(CLOSED_OFFERS_VIEW);
        },
      });
    }
    // The one Edit project form (details, dates and location), where the
    // project page's "…" offers it too.
    if (mayEditProject(project)) {
      actions.push({
        label: t('projects.menu.edit'),
        variant: 'secondary',
        onPress: () => router.push(projectEditHref(project.id) as never),
      });
    }
    // An archived draft's board is opened from its details: client links
    // stay with live and closed calls (as on the details), for those who
    // may manage them (B6), and Project details goes back there rather
    // than stacking another copy.
    const archived = isArchivedDraft(project);
    if (!archived && can('CLIENT_LINK_MANAGE')) {
      actions.push({
        label: t('clientLinks.row.title'),
        variant: 'secondary',
        onPress: () => go('/projects/[id]/client-links'),
      });
    }
    actions.push({
      label: t('projects.board.menu.details'),
      variant: 'secondary',
      onPress: archived
        ? () => safeBack(router, `/projects/${project.id}/details`)
        : () => go('/projects/[id]/details'),
    });
    // Older servers have no teams (no myPermission on the project).
    if (project.myPermission !== undefined) {
      actions.push({
        label: t('projectTeam.title'),
        variant: 'secondary',
        onPress: () => go('/projects/[id]/team'),
      });
    }
    // Finish, Archive and Delete are in the project page's "…" menu
    // (Project details above).
    confirmSheet.show({
      presentation: 'menu',
      title: project.title,
      message: folder
        ? t(sort === 'TRUST' ? 'applications.sort.trustFooter' : 'applications.sort.newestFooter')
        : undefined,
      actions,
      cancelLabel: t('common.cancel'),
    });
  };

  // ---------------------------------------------------------------------------
  // Rows
  // ---------------------------------------------------------------------------

  // A row's status shows only where the segment does not already say it
  // (the design's rows carry none): Rejected tells Not this time from
  // withdrawn.
  const appStatus = (app: ApplicationView): RowStatus | null => {
    if (view !== NOT_THIS_TIME_VIEW) return null;
    switch (app.status) {
      case ApplicationStatuses.SHORTLISTED:
        return { label: t('applications.status.SHORTLISTED'), tone: 'accent' };
      case ApplicationStatuses.BOOKED:
        return { label: t('applications.status.BOOKED'), tone: 'success' };
      case ApplicationStatuses.REJECTED:
      case ApplicationStatuses.WITHDRAWN:
        return { label: t(`applications.status.${app.status}`), tone: 'neutral' };
      default:
        return null;
    }
  };

  const renderApp = (app: ApplicationView) => {
    if (!app.talent) return null;
    const { talent } = app;
    const role = rolesById.get(app.roleId);
    const hint: ApplicantRoleHint | null = role ? applicantRoleHint(talent, role) : null;
    // Q1 (P-27): a minor in an adult role's inbox leads the meta line in the
    // danger tone; an age outside the role's range is advisory, plain words.
    // B7 (switch on): a guardian-managed child leads it calmly instead on a
    // role for minors; on any other role the warning stays beside the mark.
    const outsideAge = hint?.ageFit === 'below' || hint?.ageFit === 'above';
    const marks = applicantMarks(talent, role?.ageGroup, guardianMinors);
    const warnings = marks.minorWarning ? [t('applications.minor')] : [];
    const meta = metaLine([
      marks.guardianMark ? t('guardian.mark') : null,
      talent.ageYears !== null ? `${talent.ageYears}` : null,
      // UI-language place only (the governorate): the stored city is often
      // Arabic, and a mixed row truncates mid-word.
      talent.governorate ? isolate(governorateLabel(talent.governorate, lang)) : null,
      // The design's "age · city · talent type": the type the role asks for
      // when the talent has it, else their first.
      talentTypeLabel(talent.categories, role?.category, t),
      outsideAge ? t('applications.producer.outsideAgeShort') : null,
      showRoleTitle && hint ? isolate(hint.roleTitle) : null,
      ...skillMatchTags(app.skillMatch).map((tag) =>
        t(`applications.trust.${tag.kind}Skills`, { hits: tag.hits, total: tag.total }),
      ),
    ]);
    const canTriage = view === BoardSegments.New && app.status === ApplicationStatuses.SUBMITTED && canTriageRows;
    return (
      <PersonRow
        key={app.id}
        name={talent.displayName}
        photoUrl={talent.primaryPhotoUrl}
        verified={Boolean(talent.verifiedAt)}
        warnings={warnings}
        meta={meta}
        status={appStatus(app)}
        selection={
          selectMode
            ? {
                selected: selected.includes(app.id),
                onToggle: () => toggleSelected(app.id),
                hint: t('applications.producer.select.rowA11y', { name: isolate(talent.displayName) }),
              }
            : undefined
        }
        onPress={() => router.push({ pathname: '/applications/[id]', params: { id: app.id } } as never)}
        onLongPress={canTriage && !selectMode ? () => openRowActions(app) : undefined}
        triage={
          canTriage && !selectMode
            ? {
                onShortlist: () => void triage(app, SwipeActions.Shortlist),
                onReject: canDecide ? () => deferReject(app) : undefined,
              }
            : undefined
        }
        swipe={canTriage && !selectMode ? (action) => onSwipe(app, action) : undefined}
        onSwipeActive={setSwipeActive}
      />
    );
  };

  const renderBooking = (booking: BookingView) => {
    if (!booking.talent) return null;
    const { talent } = booking;
    const role = booking.role;
    const place = role?.city ? isolate(cityLabel(role.city, lang)) : null;
    let meta: string;
    // Only what the segment does not say: declined or cancelled, completed.
    let status: RowStatus | null;
    // Every booking row opens the booking: an offer is cancelled there, a
    // shoot marked complete there.
    const onPress = () => router.push({ pathname: '/bookings/[id]', params: { id: booking.id } } as never);
    if (booking.status === BookingStatuses.DECLINED || booking.status === BookingStatuses.CANCELLED) {
      meta = metaLine([bookingDates(booking, lang, t), place]);
      status = {
        label: t(booking.status === BookingStatuses.DECLINED ? 'bookings.status.declined' : 'bookings.status.cancelled'),
        tone: 'neutral',
      };
    } else if (booking.status === BookingStatuses.ISSUED) {
      // "Sent Tue · 12–14 Jan": when it went out, and the days it asks for.
      const sent = t('projects.needsYou.sentOne', {
        day: formatSentDay(toCalendarDay(new Date(booking.issuedAt)), today, lang),
      });
      meta = metaLine([sent, bookingDates(booking, lang, t)]);
      status = null;
    } else {
      // "Sun 12 Jan · Giza": the next shoot day (the last, once it is over);
      // a completed booking keeps its whole span. No call time exists on a
      // booking, so none is shown.
      const day =
        booking.status === BookingStatuses.ACCEPTED && role
          ? (nextShootDay(role, today) ?? shootBounds(role)?.last ?? null)
          : null;
      meta = metaLine([day ? formatShootDay(day, lang) : bookingDates(booking, lang, t), place]);
      status =
        booking.status === BookingStatuses.COMPLETED
          ? { label: t('bookings.status.completed'), tone: 'neutral' }
          : null;
    }
    return (
      <PersonRow
        key={booking.id}
        name={talent.displayName}
        photoUrl={talent.primaryPhotoUrl}
        // The booking's talent preview carries no verification: the check
        // shows on the applicant and booking screens instead.
        verified={false}
        meta={showRoleTitle && role ? metaLine([meta, isolate(role.title)]) : meta}
        status={status}
        onPress={onPress}
      />
    );
  };

  // ---------------------------------------------------------------------------
  // Layout
  // ---------------------------------------------------------------------------

  const roleTitle = currentRole?.title ?? t('applications.producer.allRoles');
  const facts = [
    isolate(project.title),
    formatProjectWhen(project, lang, t),
    locationLabel(project.city, project.governorate, lang) || null,
  ]
    .filter(Boolean)
    .join(' · ');
  const hintKey = BOARD_HINT_KEYS[view];
  // Each hint names an action ("Swipe right to shortlist", "Tap a person to
  // make an offer"): it shows only to whoever may take it.
  const showHint =
    hintKey !== null &&
    (view === BoardSegments.New
      ? canTriageRows && canDecide
      : view !== BoardSegments.Shortlist || can('OFFER_SEND'));

  const bookingRows =
    folder === null && view !== CLOSED_OFFERS_VIEW && scoped
      ? bookingsInSegment(scoped, view as BoardSegment)
          // Upcoming before finished; otherwise the server's order.
          .sort((a, b) => completedLast(a) - completedLast(b))
      : [];
  // A bookings list the page cap cut short says so under it.
  const bookingsCapped =
    view === CLOSED_OFFERS_VIEW
      ? closed.status === 'ready' && !closed.complete
      : folder === null && reads !== null && !bookingSegmentComplete(view as BoardSegment, reads);
  const closedRows = closed.status === 'ready' ? scopeBookings(closed.items, roleId) : [];

  const retry = (onRetry: () => void) => (
    <EmptyState message={t('projects.board.bookingsError')} action={{ label: t('common.retry'), onPress: onRetry }} />
  );
  const retryBookings = () => {
    setBookings({ status: 'loading' });
    void refreshBookings();
  };

  const listBody = view === CLOSED_OFFERS_VIEW ? (
    closed.status === 'loading' ? (
      <Spinner />
    ) : closed.status === 'error' ? (
      retry(() => {
        setClosed({ status: 'loading' });
        void refreshClosed();
      })
    ) : closedRows.length === 0 ? (
      <EmptyState message={t('projects.board.empty.closedTitle')} />
    ) : (
      <ListGroup>{closedRows.map(renderBooking)}</ListGroup>
    )
  ) : folder ? (
    apps.status === 'loading' || shortlistPending ? (
      <Spinner />
    ) : apps.status === 'error' ? (
      <EmptyState message={apps.message} />
    ) : appItems.length === 0 ? (
      <EmptyState message={t('projects.board.empty.stage')} />
    ) : (
      <Stack gap={4}>
        {view === BoardSegments.Shortlist && bookings.status === 'error' ? retry(retryBookings) : null}
        <ListGroup>{appItems.map(renderApp)}</ListGroup>
        {apps.nextCursor ? (
          <Button
            label={loadingMore ? t('common.loading') : t('applications.loadMore')}
            variant="secondary"
            size="md"
            fullWidth
            disabled={loadingMore}
            onPress={loadMore}
          />
        ) : null}
      </Stack>
    )
  ) : bookings.status === 'loading' ? (
    <Spinner />
  ) : bookings.status === 'error' ? (
    retry(retryBookings)
  ) : bookingRows.length === 0 ? (
    <EmptyState
      message={view === BoardSegments.Offers ? t('projects.board.empty.offersTitle') : t('projects.board.empty.bookedTitle')}
    />
  ) : (
    <ListGroup>{bookingRows.map(renderBooking)}</ListGroup>
  );

  const selectTitle =
    selected.length > 0
      ? t('applications.producer.select.titleCount', { count: selected.length })
      : t('applications.producer.select.titleNone');

  // Casting actions (the Shortlist): Compare takes 2–4 people of one role,
  // so a longer or mixed list opens Select mode to pick them.
  const showCastingActions =
    view === BoardSegments.Shortlist && !selectMode && appItems.length >= COMPARE_MIN;
  const compareShortlist = () => {
    if (canCompare(appItems)) {
      router.push({
        pathname: '/projects/[id]/compare',
        params: {
          id,
          roleId: appItems[0].roleId,
          ids: serializeCompareIds(appItems.map((app) => app.id)),
        },
      } as never);
      return;
    }
    setSelected([]);
    setSelectMode(true);
  };

  // The design's labels, without counts: the list under it says how many.
  const tabs: { value: BoardTab; label: string }[] = [
    ...BOARD_SEGMENTS.map((segment) => ({ value: segment, label: t(SEGMENT_LABEL_KEYS[segment]) })),
    { value: NOT_THIS_TIME_VIEW, label: t('projects.board.segments.rejected') },
  ];

  return (
    <ProjectPage
      // Select mode: its title and Done take the header's place; Back stays.
      title={selectMode ? selectTitle : roleTitle}
      backFallback="/(tabs)/projects"
      underNavBar
      titleMenu={
        project.roles.length > 1 && !selectMode
          ? {
              title: t('applications.producer.switchRoleTitle'),
              actions: roleMenuActions,
              accessibilityHint: t('applications.producer.switchRoleHint'),
            }
          : undefined
      }
      items={
        selectMode
          ? [{ type: 'button', label: t('applications.producer.select.done'), onPress: exitSelect, emphasized: true }]
          : [
              canSelect && { type: 'button', label: t('applications.producer.select.cta'), onPress: enterSelect },
              // Opens the bottom-sheet menu: it carries the sort's footnote.
              {
                type: 'button',
                label: t('projects.board.moreA11y'),
                sf: 'ellipsis',
                glyph: (color) => <MoreIcon size={MORE_ICON_SIZE} color={color} />,
                onPress: openMoreMenu,
              },
            ]
      }
      bottomBar={
        selectMode ? (
          <SelectToolbar
            bottomInset={insets.bottom}
            busy={bulkBusy}
            compareEnabled={compareEnabled}
            shortlistEnabled={(shortlistIds?.length ?? 0) > 0}
            rejectEnabled={(rejectableIds?.length ?? 0) > 0}
            onCompare={openCompare}
            onShortlist={shortlistIds ? () => void doBulkShortlist() : undefined}
            onReject={rejectableIds ? openBulkReject : undefined}
          />
        ) : undefined
      }
    >
      <ScrollView
        {...underNavBar}
        scrollEnabled={!swipeActive}
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[1],
          paddingBottom: selectMode ? TOOLBAR_CLEARANCE + insets.bottom : space[16],
          gap: space[4],
        }}
      >
        <Stack gap={1}>
          <Text variant="subhead" tone="secondary">
            {facts}
          </Text>
          {/* An archived draft (opened from its details): casting waits. */}
          {isArchivedDraft(project) ? (
            <Text variant="subhead" tone="secondary">
              {t('projects.board.archivedNote')}
            </Text>
          ) : null}
        </Stack>

        {/* Only when the deadline sweep closed roles. */}
        {can('PROJECT_EDIT') ? (
          <ReopenApplicationsCard
            project={project}
            onReopened={(updated) => {
              setProject(updated);
              void refreshProject();
            }}
          />
        ) : null}

        {/* One full-width control: the four stages and Rejected. */}
        <Segment<BoardTab>
          value={view === CLOSED_OFFERS_VIEW ? null : view}
          onChange={setView}
          options={tabs}
          widths="content"
        />

        {view === CLOSED_OFFERS_VIEW ? (
          <Text variant="headline" accessibilityRole="header" style={{ paddingHorizontal: space[1] }}>
            {t('projects.board.menu.closedOffers')}
          </Text>
        ) : null}

        {listBody}

        {bookingsCapped ? (
          <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }}>
            {t('projects.board.capped', { max: BOOKINGS_CAP })}
          </Text>
        ) : null}

        {showCastingActions ? (
          <Section title={t('projects.board.castingActions')}>
            <Button
              label={t('projects.board.compareShortlist')}
              variant="secondary"
              size="md"
              fullWidth
              onPress={compareShortlist}
            />
          </Section>
        ) : null}

        {/* The design's closing note: what to do on this stage. */}
        {showHint && hintKey ? <Notice message={t(hintKey)} /> : null}
      </ScrollView>
    </ProjectPage>
  );
}

function Spinner() {
  const theme = useTheme();
  return (
    <View style={{ paddingVertical: space[10], alignItems: 'center' }}>
      <ActivityIndicator color={theme.text.secondary} />
    </View>
  );
}

function talentTypeLabel(categories: readonly string[], roleCategory: string | undefined, t: TFunction): string | null {
  const category = roleCategory && categories.includes(roleCategory) ? roleCategory : categories[0];
  // Worded through the fold: any modeling type reads "Model".
  return category ? talentCategoryLabel(t, category) : null;
}

function completedLast(booking: BookingView): number {
  return booking.status === BookingStatuses.COMPLETED ? 1 : 0;
}
