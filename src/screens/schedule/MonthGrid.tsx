import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { formatCalendarDay, monthGrid } from '@/src/lib/calendar-days';
import { dotKinds, type ScheduleEvent, type ScheduleEventKind } from '@/src/lib/schedule-events';

// =============================================================================
// The month grid (ON-SET Phase 8).
// -----------------------------------------------------------------------------
// A rectangle of days with at most one dot each. Rendered as plain nested
// Views rather than a FlatList: it is at most 42 fixed-size cells, and a
// virtualized list inside the screen's ScrollView is the classic nested-
// scroll bug for no gain.
//
// The week starts on Saturday. Egypt's working week runs Sunday–Thursday and
// every printed Egyptian calendar starts on Saturday; a Monday-first grid
// (the react-native default in most locales) puts the weekend in the middle
// of the row for the users this app is for.
// =============================================================================

/** Saturday. See the note above — this is a product decision, not a locale one. */
export const WEEK_STARTS_ON = 6;

const CELL_MIN_HEIGHT = 48;
const DOT_SIZE = 5;

export interface MonthGridProps {
  /** Any day in the month to render. */
  anchor: string;
  index: Map<string, ScheduleEvent[]>;
  today: string;
  selected: string | null;
  /** Days inside the multi-select range being built in block mode. */
  pending?: ReadonlySet<string>;
  onPressDay: (day: string) => void;
  /** Days outside this range render dimmed and do not respond. */
  isEnabled: (day: string) => boolean;
}

export function MonthGrid({
  anchor,
  index,
  today,
  selected,
  pending,
  onPressDay,
  isEnabled,
}: MonthGridProps) {
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language.startsWith('ar') ? 'ar' : 'en';
  const cells = monthGrid(anchor, WEEK_STARTS_ON);

  // One dot per day, never a legend (HIG re-audit N6): amber for a shoot
  // (the Booked moment is the accent's job), ink for anything else on the
  // day. A blocked day is a struck-through numeral, not a fourth colour.
  const dotFor = (kinds: readonly ScheduleEventKind[]): string | null => {
    if (kinds.includes('shoot')) return theme.accent;
    if (kinds.some((kind) => kind !== 'blocked')) return theme.text.primary;
    return null;
  };

  return (
    <View>
      <View style={{ flexDirection: 'row' }}>
        {Array.from({ length: 7 }, (_, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center', paddingBottom: space[2] }}>
            <Text variant="caption" tone="secondary" compact>
              {t(`schedule.weekday.${(WEEK_STARTS_ON + i) % 7}`)}
            </Text>
          </View>
        ))}
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {cells.map((cell) => {
          const events = index.get(cell.day);
          const kinds = dotKinds(events);
          const dot = cell.inMonth ? dotFor(kinds) : null;
          const blocked = cell.inMonth && kinds.includes('blocked');
          const enabled = cell.inMonth && isEnabled(cell.day);
          const isSelected = selected === cell.day;
          const isPending = pending?.has(cell.day) ?? false;
          const isToday = cell.day === today;

          return (
            <Pressable
              key={cell.day}
              disabled={!enabled}
              onPress={() => onPressDay(cell.day)}
              // A cell is a touch target before it is a glyph: 1/7 of the
              // width is ~50px on the narrowest supported screen, and the
              // min height keeps it at the 48px floor.
              style={{
                width: `${100 / 7}%`,
                minHeight: CELL_MIN_HEIGHT,
                alignItems: 'center',
                justifyContent: 'center',
                paddingVertical: space[1],
              }}
              accessibilityRole="button"
              accessibilityState={{ disabled: !enabled, selected: isSelected }}
              accessibilityLabel={[
                formatCalendarDay(cell.day, lang, { weekday: 'long', day: 'numeric', month: 'long' }),
                isToday ? t('home.when.today') : null,
                blocked ? t('schedule.day.blocked') : null,
              ]
                .filter(Boolean)
                .join(', ')}
            >
              {/* Selection is ink, not amber. */}
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: radius.pill,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: isSelected
                    ? theme.text.primary
                    : isPending
                      ? theme.chip
                      : 'transparent',
                }}
              >
                <Text
                  variant="callout"
                  compact
                  tabular
                  weight={isToday || isSelected ? '600' : undefined}
                  tone={
                    isSelected
                      ? 'primary'
                      : !cell.inMonth || !enabled
                        ? 'tertiary'
                        : isToday
                          ? 'accent'
                          : blocked
                            ? 'secondary'
                            : 'primary'
                  }
                  style={[
                    isSelected ? { color: theme.bg } : null,
                    blocked ? { textDecorationLine: 'line-through' } : null,
                  ]}
                >
                  {String(Number(cell.day.slice(8, 10)))}
                </Text>
              </View>

              {/* The dot sits below the number so the selected fill never
                  hides it. */}
              <View style={{ height: DOT_SIZE + 2, justifyContent: 'center' }}>
                {dot ? (
                  <View
                    style={{
                      width: DOT_SIZE,
                      height: DOT_SIZE,
                      borderRadius: DOT_SIZE / 2,
                      backgroundColor: dot,
                    }}
                  />
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
