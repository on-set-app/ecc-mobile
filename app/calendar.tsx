import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  BackLink,
  Button,
  DrillInIcon,
  Stack,
  Surface,
  Text,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, space } from '@/src/design/tokens';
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
import { safeBack } from '@/src/lib/safe-back';
import { DaySheet } from '@/src/screens/schedule/DaySheet';
import { MonthGrid, MonthLegend } from '@/src/screens/schedule/MonthGrid';

// The arrow glyph is 24 pt; its box is padded to the 44 pt minimum.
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

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4] }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space[3],
          }}
        >
          <BackLink onPress={() => safeBack(router, '/(tabs)/hub')} />
          <Text variant="h1" style={{ flex: 1 }}>
            {t('schedule.title')}
          </Text>
        </View>

        {loading ? (
          <View style={{ paddingVertical: space[10], alignItems: 'center' }}>
            <ActivityIndicator color={theme.accent} />
          </View>
        ) : (
          <>
            {loadError ? (
              <Surface style={{ padding: space[4], gap: space[3] }}>
                <Text variant="body" tone="secondary">
                  {loadError}
                </Text>
                <Button
                  label={t('common.retry')}
                  variant="secondary"
                  onPress={() => void loadSubjects()}
                />
              </Surface>
            ) : null}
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
                style={MONTH_ARROW_STYLE}
              >
                <DrillInIcon direction="back" size={24} />
              </Pressable>
              <Text variant="h2">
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
                style={MONTH_ARROW_STYLE}
              >
                <DrillInIcon direction="forward" size={24} />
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

            <MonthLegend />

            <Surface padding={4} radiusKey="md" variant="outlined">
              <Stack gap={2}>
                <Text variant="h3">
                  {rangeMode
                    ? rangeStart
                      ? t('schedule.range.pickEnd')
                      : t('schedule.range.pickStart')
                    : t('schedule.block.title')}
                </Text>
                <Text variant="bodySm" tone="tertiary">
                  {t('schedule.block.body')}
                </Text>
                <Button
                  label={
                    rangeMode ? t('common.cancel') : t('schedule.block.cta')
                  }
                  variant={rangeMode ? 'secondary' : 'primary'}
                  size="md"
                  disabled={busy}
                  onPress={() => {
                    setRangeStart(null);
                    setRangeMode((prev) => !prev);
                  }}
                />
              </Stack>
            </Surface>

            {undated > 0 ? (
              // Said out loud rather than silently omitted: a calendar
              // missing four undated jobs looks like an empty calendar.
              <Text variant="bodySm" tone="tertiary">
                {t('schedule.undated', { count: undated })}
              </Text>
            ) : null}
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
    </SafeAreaView>
  );
}
