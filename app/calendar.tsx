import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import {
  Button,
  HeaderTextButton,
  ListGroup,
  ListRow,
  NativeHeader,
  Text,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { listOwnApplications } from '@/src/lib/application-client';
import {
  blockUnavailableDays,
  listUnavailableDays,
  unblockUnavailableDays,
} from '@/src/lib/availability-client';
import { listMyBookings } from '@/src/lib/booking-client';
import {
  addMonths,
  chunkDays,
  endOfMonth,
  expandRange,
  formatCalendarDay,
  horizonDay,
  isBlockable,
  orderRange,
  startOfMonth,
  todayCalendarDay,
} from '@/src/lib/calendar-days';
import { listSavedRoles } from '@/src/lib/discovery-client';
import {
  buildScheduleIndex,
  isBlocked as dayIsBlocked,
  undatedCount,
  type ScheduleEvent,
  type ScheduleSources,
} from '@/src/lib/schedule-events';
import { withTalentRoute } from '@/src/lib/route-guard';
import { DaySheet } from '@/src/screens/schedule/DaySheet';
import { MonthGrid } from '@/src/screens/schedule/MonthGrid';

// The chevron is small; its box is padded to the 48 pt minimum.
const MONTH_ARROW_STYLE = {
  minWidth: MIN_TOUCH_TARGET,
  minHeight: MIN_TOUCH_TARGET,
  alignItems: 'center',
  justifyContent: 'center',
} as const;

// =============================================================================
// Availability calendar (ON-SET Phase 8).
// -----------------------------------------------------------------------------
// Two jobs on one screen: see what is already on a day, and tell the platform
// which days you are not available.
//
// Loading: the three subject lists (bookings, applications, saved calls) are
// small per talent and are fetched once, then indexed by day in memory —
// paging them per month would be three requests per swipe for data that fits
// in a screenful. Blocked days ARE fetched per visible window, because that
// set is unbounded in principle and the API requires an explicit range.
//
// Writes are optimistic and idempotent. A failed block leaves the day
// unblocked and says so; a retry is safe because the API treats blocking an
// already-blocked day as a success rather than a conflict.
// =============================================================================

/** How many months of blocked days to fetch around the visible one. */
const PREFETCH_MONTHS = 1;

/** How far back the month stepper will go. Past months are read-only. */
const MONTHS_OF_HISTORY = 12;

// Q2.6 (P-05) / Q2.5 (T-11, V-08): this screen is entirely talent-shaped —
// own bookings, saved roles, applications, self-blocked days. There is no tab
// or Me-row that links a producer here (the Home tab itself is hidden for
// producers), but the route stays registered, so a direct /calendar visit used
// to render a broken shell that fired four talent-only 403s — and a
// signed-out one rendered "Missing access token".
//
// The shared guard now owns both cases. It stays an outer wrapper — never a
// conditional early return inside CalendarBody — so CalendarBody's own hooks
// are always called in the same order once it mounts.
export default withTalentRoute(CalendarBody, { wrongRoleHref: '/(tabs)/projects' });

/**
 * Blocked days for the window around `month`. A failure leaves the marks
 * already on screen: the block/unblock buttons still work; only an unseen
 * month's marks are missing.
 */
async function fetchBlockedAround(month: string): Promise<string[]> {
  const from = startOfMonth(addMonths(month, -PREFETCH_MONTHS));
  const to = endOfMonth(addMonths(month, PREFETCH_MONTHS));
  try {
    return (await listUnavailableDays({ from, to })).days;
  } catch {
    return [];
  }
}

function CalendarBody() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language.startsWith('ar') ? 'ar' : 'en';
  const theme = useTheme();
  const router = useRouter();
  const toast = useToast();

  const today = useMemo(() => todayCalendarDay(), []);
  const horizon = useMemo(() => horizonDay(today), [today]);
  // Blocking is future-only, but looking is not: finished shoots are on this
  // calendar and a year of history is worth being able to scroll back to.
  const earliestMonth = useMemo(
    () => addMonths(startOfMonth(today), -MONTHS_OF_HISTORY),
    [today],
  );

  const [anchor, setAnchor] = useState(() => startOfMonth(today));
  const [subjects, setSubjects] = useState<ScheduleSources>({
    bookings: [],
    applications: [],
    savedRoles: [],
    blockedDays: [],
  });
  const [blockedDays, setBlockedDays] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  // Block mode: a two-tap range. The first tap sets an end, the second
  // completes it. Deliberately not a drag — a drag over a 7×6 grid on a
  // phone is a coin toss, and the range is usually "these two weeks".
  const [rangeMode, setRangeMode] = useState(false);
  const [rangeStart, setRangeStart] = useState<string | null>(null);

  const loadSubjects = useCallback(async () => {
    // Each list is independently tolerant: one failing endpoint dims one dot
    // type rather than blanking the calendar — but it is no longer silent
    // (QA 2026-11-02: a failed load looked like an empty schedule).
    let failure: unknown = null;
    const tolerate = <T,>(empty: T) => (err: unknown): T => {
      failure = failure ?? err;
      return empty;
    };
    const [bookings, applications, savedRoles] = await Promise.all([
      listMyBookings({ folder: 'active', limit: 50 }).catch(
        tolerate({ items: [], nextCursor: null }),
      ),
      listOwnApplications({ limit: 50 }).catch(tolerate({ items: [], nextCursor: null })),
      listSavedRoles({ limit: 50 }).catch(
        tolerate({ items: [], nextCursor: null, total: null }),
      ),
    ]);
    setLoadError(
      failure === null ? null : apiErrorCopy(failure, t, { fallbackKey: 'schedule.errors.load' }),
    );
    setSubjects({
      bookings: bookings.items.map((booking) => ({
        id: booking.id,
        status: booking.status,
        role: booking.role
          ? {
              id: booking.role.id,
              title: booking.role.title,
              projectTitle: booking.role.projectTitle,
              shootStart: booking.role.shootStart,
              shootEnd: booking.role.shootEnd,
              shootMode: booking.role.shootMode,
              shootDays: booking.role.shootDays,
            }
          : null,
      })),
      applications: applications.items.map((application) => ({
        id: application.id,
        status: application.status,
        role: application.role
          ? {
              id: application.role.id,
              title: application.role.title,
              projectTitle: application.role.projectTitle,
              shootStart: application.role.shootStart,
              shootEnd: application.role.shootEnd,
              shootMode: application.role.shootMode,
              shootDays: application.role.shootDays,
            }
          : null,
      })),
      savedRoles: savedRoles.items.map((role) => ({
        id: role.id,
        title: role.title,
        project: {
          title: role.project.title,
          applyDeadline: role.project.applyDeadline,
        },
      })),
      blockedDays: [],
    });
  }, [t]);



  // The subject lists are small per talent and are fetched once. The blocked
  // days are fetched per visible window — that set is unbounded in principle
  // and the API requires an explicit range.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await loadSubjects();
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [loadSubjects]);

  useEffect(() => {
    let cancelled = false;
    void fetchBlockedAround(anchor).then((days) => {
      // Merge rather than replace: months already fetched stay marked when
      // the user swipes back, so a day does not un-block itself visually.
      if (!cancelled) setBlockedDays((prev) => [...new Set([...prev, ...days])]);
    });
    return () => {
      cancelled = true;
    };
  }, [anchor]);

  const sources: ScheduleSources = useMemo(
    () => ({ ...subjects, blockedDays }),
    [subjects, blockedDays],
  );
  const index = useMemo(() => buildScheduleIndex(sources), [sources]);
  const undated = useMemo(() => undatedCount(sources), [sources]);

  const pendingRange = useMemo(() => {
    if (!rangeMode || !rangeStart) return new Set<string>();
    return new Set([rangeStart]);
  }, [rangeMode, rangeStart]);

  const applyDays = useCallback(
    async (days: string[], block: boolean) => {
      if (days.length === 0) return;
      setBusy(true);
      // Optimistic: the grid updates now and rolls back on failure. Both
      // verbs are idempotent, so a retry after a partial failure is safe.
      setBlockedDays((prev) =>
        block
          ? [...new Set([...prev, ...days])]
          : prev.filter((day) => !days.includes(day)),
      );
      try {
        for (const chunk of chunkDays(days)) {
          if (block) await blockUnavailableDays(chunk);
          else await unblockUnavailableDays(chunk);
        }
      } catch (err) {
        setBlockedDays((prev) =>
          block
            ? prev.filter((day) => !days.includes(day))
            : [...new Set([...prev, ...days])],
        );
        toast.showError(
          apiErrorCopy(err, t, { fallbackKey: 'common.errorGeneric' }),
        );
      } finally {
        setBusy(false);
      }
    },
    [t, toast],
  );

  const onPressDay = useCallback(
    (day: string) => {
      if (!rangeMode) {
        setSelected(day);
        return;
      }
      if (!rangeStart) {
        setRangeStart(day);
        return;
      }
      const { from, to } = orderRange(rangeStart, day);
      const days = expandRange(from, to).filter((d) => isBlockable(d, today));
      setRangeStart(null);
      setRangeMode(false);
      void applyDays(days, true);
    },
    [applyDays, rangeMode, rangeStart, today],
  );

  const openEvent = useCallback(
    (event: ScheduleEvent) => {
      setSelected(null);
      if (event.bookingId) {
        router.push({ pathname: '/bookings/[id]', params: { id: event.bookingId } });
        return;
      }
      if (event.roleId) {
        router.push({ pathname: '/roles/[id]', params: { id: event.roleId } });
      }
    },
    [router],
  );

  const selectedEvents = selected ? (index.get(selected) ?? []) : [];

  const thisMonth = startOfMonth(today);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <NativeHeader
        title={t('schedule.title')}
        right={
          anchor === thisMonth
            ? undefined
            : () => (
                <HeaderTextButton
                  label={t('home.when.today')}
                  onPress={() => setAnchor(thisMonth)}
                />
              )
        }
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[4],
          paddingBottom: space[16],
          gap: space[6],
        }}
      >
        {loading ? (
          <View style={{ paddingVertical: space[10], alignItems: 'center' }}>
            <ActivityIndicator color={theme.text.secondary} />
          </View>
        ) : (
          <>
            {/* A failed list is said, with a way to act on it — the one box
                on this screen, because days may look free when they aren't. */}
            {loadError ? (
              <View
                style={{
                  backgroundColor: theme.surface,
                  borderRadius: radius.lg,
                  padding: space[4],
                  gap: space[3],
                }}
              >
                <Text variant="callout" tone="secondary">
                  {loadError}
                </Text>
                <Button
                  label={t('common.retry')}
                  variant="secondary"
                  size="sm"
                  onPress={() => void loadSubjects()}
                />
              </View>
            ) : null}

            <View
              style={{
                backgroundColor: theme.surface,
                borderRadius: radius.lg,
                paddingHorizontal: space[2],
                paddingBottom: space[3],
              }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: space[2],
                }}
              >
                <Pressable
                  onPress={() => setAnchor((prev) => addMonths(prev, -1))}
                  disabled={anchor <= earliestMonth}
                  accessibilityRole="button"
                  accessibilityLabel={t('schedule.prevMonth')}
                  style={[MONTH_ARROW_STYLE, anchor <= earliestMonth ? { opacity: 0.3 } : null]}
                >
                  <MonthChevron direction="back" lang={lang} color={theme.text.primary} />
                </Pressable>
                <Text variant="headline" accessibilityRole="header">
                  {formatCalendarDay(anchor, lang, {
                    month: 'long',
                    year: 'numeric',
                  })}
                </Text>
                <Pressable
                  onPress={() => setAnchor((prev) => addMonths(prev, 1))}
                  disabled={endOfMonth(anchor) >= horizon}
                  accessibilityRole="button"
                  accessibilityLabel={t('schedule.nextMonth')}
                  style={[MONTH_ARROW_STYLE, endOfMonth(anchor) >= horizon ? { opacity: 0.3 } : null]}
                >
                  <MonthChevron direction="forward" lang={lang} color={theme.text.primary} />
                </Pressable>
              </View>

              <MonthGrid
                anchor={anchor}
                index={index}
                today={today}
                selected={rangeMode ? null : selected}
                pending={pendingRange}
                onPressDay={onPressDay}
                // Past days and days past the API's horizon are inert in block
                // mode; outside it every day of the month opens its sheet.
                isEnabled={(day) => (rangeMode ? isBlockable(day, today) : true)}
              />
            </View>

            {/* Tapping a day opens it (and blocks it); a range is the one
                extra action, a plain text row rather than a boxed CTA. */}
            <ListGroup
              footer={
                rangeMode
                  ? rangeStart
                    ? t('schedule.range.pickEnd')
                    : t('schedule.range.pickStart')
                  : t('schedule.block.body')
              }
            >
              <ListRow
                title={rangeMode ? t('common.cancel') : t('schedule.block.cta')}
                chevron={false}
                disabled={busy}
                onPress={() => {
                  setRangeStart(null);
                  setRangeMode((prev) => !prev);
                }}
              />
            </ListGroup>

            <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }}>
              {t('schedule.tapHint')}
              {undated > 0 ? ` ${t('schedule.undated', { count: undated })}` : ''}
            </Text>
          </>
        )}
      </ScrollView>

      <DaySheet
        day={selected}
        events={selectedEvents}
        blocked={selected ? dayIsBlocked(index, selected) : false}
        canBlock={selected ? isBlockable(selected, today) : false}
        busy={busy}
        onClose={() => setSelected(null)}
        onBlock={() => {
          if (selected) void applyDays([selected], true);
        }}
        onUnblock={() => {
          if (selected) void applyDays([selected], false);
        }}
        onOpenEvent={openEvent}
      />
    </View>
  );
}

/** Month stepper chevron: one stroke, ink, mirrored for right-to-left. */
function MonthChevron({
  direction,
  lang,
  color,
}: {
  direction: 'back' | 'forward';
  lang: 'en' | 'ar';
  color: string;
}) {
  // "back" points left in English; RTL mirrors both.
  const pointsLeft = (direction === 'back') !== (lang === 'ar');
  return (
    <Svg width={10} height={18} viewBox="0 0 10 18">
      <Path
        d={pointsLeft ? 'M9 1L1 9l8 8' : 'M1 1l8 8-8 8'}
        stroke={color}
        strokeWidth={2}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
