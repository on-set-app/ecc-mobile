import { useTranslation } from 'react-i18next';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { HeaderTextButton, ListGroup, ListRow, Tag, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, size, space } from '@/src/design/tokens';
import { formatCalendarDay } from '@/src/lib/calendar-days';
import type { ScheduleEvent } from '@/src/lib/schedule-events';

// =============================================================================
// Day sheet (ON-SET Phase 8) — what is on one day, and the one thing you can
// do about it.
// -----------------------------------------------------------------------------
// The block/unblock action lives here rather than on the grid cell because a
// tap on a cell has to mean one thing, and "show me this day" is the only
// meaning that is safe when the day already carries a commitment. Blocking is
// then an explicit second tap against a day the user can see the contents of.
//
// A day holding a confirmed shoot can still be blocked. It is the talent's
// calendar and the platform does not overrule them — but the sheet says what
// is on the day first, so the choice is an informed one.
// =============================================================================

export interface DaySheetProps {
  day: string | null;
  events: readonly ScheduleEvent[];
  blocked: boolean;
  /** False for a past day or one beyond the API's horizon. */
  canBlock: boolean;
  busy: boolean;
  onClose: () => void;
  onBlock: () => void;
  onUnblock: () => void;
  onOpenEvent: (event: ScheduleEvent) => void;
}

// Three status tones only: a confirmed shoot is green, the ball-in-your-court
// deadline is accent text, an application is neutral. Blocked is the switch.
const TONE_BY_KIND = {
  shoot: 'success',
  application: 'neutral',
  deadline: 'accent',
  blocked: 'neutral',
} as const;

export function DaySheet({
  day,
  events,
  blocked,
  canBlock,
  busy,
  onClose,
  onBlock,
  onUnblock,
  onOpenEvent,
}: DaySheetProps) {
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language.startsWith('ar') ? 'ar' : 'en';

  const subjects = events.filter((event) => event.kind !== 'blocked');

  return (
    <Modal
      visible={day !== null}
      animationType="slide"
      transparent
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.scrimSheet }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('schedule.day.closeA11y')}
        />
        <View
          style={{
            backgroundColor: theme.bg,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            maxHeight: '80%',
            paddingBottom: Platform.OS === 'ios' ? space[8] : space[5],
          }}
        >
          <View style={{ alignItems: 'center', paddingTop: space[2] }}>
            <View
              style={{
                width: 36,
                height: 5,
                borderRadius: radius.pill,
                backgroundColor: theme.borderControl,
              }}
            />
          </View>

          {/* Read-only sheet: the day as the title, Done trailing, nothing
              leading (modal grammar). */}
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[3] }}>
            <View style={{ flex: 1 }} />
            <Text variant="headline" align="center" accessibilityRole="header" style={{ flexShrink: 1 }}>
              {day
                ? formatCalendarDay(day, lang, {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                  })
                : ''}
            </Text>
            <View style={{ flex: 1, alignItems: 'flex-end' }}>
              <HeaderTextButton label={t('common.done')} emphasized onPress={onClose} />
            </View>
          </View>

          <ScrollView contentContainerStyle={{ padding: space[4], gap: space[6] }}>
            {subjects.length === 0 ? (
              <Text variant="callout" tone="secondary" align="center">
                {t('schedule.day.empty')}
              </Text>
            ) : (
              <ListGroup>
                {subjects.map((event) => (
                  <ListRow
                    key={event.id}
                    title={event.title}
                    subtitle={event.subtitle ?? undefined}
                    onPress={() => onOpenEvent(event)}
                    trailing={
                      <Tag label={t(`schedule.legend.${event.kind}`)} tone={TONE_BY_KIND[event.kind]} />
                    }
                  />
                ))}
              </ListGroup>
            )}

            {canBlock ? (
              <ListGroup footer={blocked && subjects.some((e) => e.kind === 'shoot') ? t('schedule.day.blockedWithShoot') : undefined}>
                {/* A plain switch row (not ListRow: its accessible wrapper
                    would hide the switch from VoiceOver). */}
                <View
                  style={{
                    minHeight: size.row,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: space[3],
                    paddingHorizontal: space[4],
                    paddingVertical: space[2],
                  }}
                >
                  <Text variant="rowTitle" style={{ flex: 1 }} importantForAccessibility="no" accessibilityElementsHidden>
                    {t('schedule.day.unavailable')}
                  </Text>
                  <Switch
                    value={blocked}
                    disabled={busy}
                    onValueChange={(next) => (next ? onBlock() : onUnblock())}
                    trackColor={{ false: theme.chip, true: theme.text.primary }}
                    thumbColor={theme.surface}
                    ios_backgroundColor={theme.chip}
                    accessibilityLabel={t('schedule.day.unavailable')}
                  />
                </View>
              </ListGroup>
            ) : (
              <Text variant="footnote" tone="secondary">
                {blocked ? `${t('schedule.day.blocked')}. ` : ''}
                {t('schedule.day.notBlockable')}
              </Text>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
