import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { monthGrid } from '@/src/lib/calendar-days';
import { dotKinds, type ScheduleEvent, type ScheduleEventKind } from '@/src/lib/schedule-events';

// =============================================================================
// The month grid (ON-SET Phase 8).
// -----------------------------------------------------------------------------
// A rectangle of days with up to four dots each. Rendered as plain nested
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

const CELL_MIN_HEIGHT = 44;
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
  const { t } = useTranslation();
  const cells = monthGrid(anchor, WEEK_STARTS_ON);

  const dotColor: Record<ScheduleEventKind, string> = {
    shoot: theme.accent,
    application: theme.text.tertiary,
    deadline: theme.warningInk,
    blocked: theme.danger,
  };

  return (
    <View>
      <View style={{ flexDirection: 'row' }}>
        {Array.from({ length: 7 }, (_, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center', paddingBottom: space[2] }}>
            <Text variant="caption" tone="tertiary" compact>
              {t(`schedule.weekday.${(WEEK_STARTS_ON + i) % 7}`)}
            </Text>
          </View>
        ))}
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {cells.map((cell) => {
          const events = index.get(cell.day);
          const kinds = dotKinds(events);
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
              // min height keeps it above the 44px floor.
              style={{
                width: `${100 / 7}%`,
                minHeight: CELL_MIN_HEIGHT,
                alignItems: 'center',
                justifyContent: 'center',
                paddingVertical: space[1],
              }}
              accessibilityRole="button"
              accessibilityState={{ disabled: !enabled, selected: isSelected }}
            >
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: radius.pill,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: isSelected
                    ? theme.accent
                    : isPending
                      ? theme.accentSoft
                      : 'transparent',
                  borderWidth: isToday && !isSelected ? 1 : 0,
                  borderColor: theme.accent,
                }}
              >
                <Text
                  variant="bodySm"
                  compact
                  tone={
                    isSelected
                      ? 'onAccent'
                      : !cell.inMonth || !enabled
                        ? 'tertiary'
                        : 'primary'
                  }
                >
                  {String(Number(cell.day.slice(8, 10)))}
                </Text>
              </View>

              {/* Dots sit below the number rather than inside the circle so
                  the selected fill never hides them. */}
              <View
                style={{
                  flexDirection: 'row',
                  gap: 2,
                  height: DOT_SIZE + 2,
                  alignItems: 'center',
                }}
              >
                {cell.inMonth
                  ? kinds.map((kind) => (
                      <View
                        key={kind}
                        style={{
                          width: DOT_SIZE,
                          height: DOT_SIZE,
                          borderRadius: DOT_SIZE / 2,
                          backgroundColor: dotColor[kind],
                        }}
                      />
                    ))
                  : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** The colour key. Four dots mean nothing without it. */
export function MonthLegend() {
  const theme = useTheme();
  const { t } = useTranslation();
  const entries: { kind: ScheduleEventKind; color: string }[] = [
    { kind: 'shoot', color: theme.accent },
    { kind: 'application', color: theme.text.tertiary },
    { kind: 'deadline', color: theme.warningInk },
    { kind: 'blocked', color: theme.danger },
  ];

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3] }}>
      {entries.map((entry) => (
        <View
          key={entry.kind}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}
        >
          <View
            style={{
              width: DOT_SIZE,
              height: DOT_SIZE,
              borderRadius: DOT_SIZE / 2,
              backgroundColor: entry.color,
            }}
          />
          <Text variant="caption" tone="tertiary" compact>
            {t(`schedule.legend.${entry.kind}`)}
          </Text>
        </View>
      ))}
    </View>
  );
}
