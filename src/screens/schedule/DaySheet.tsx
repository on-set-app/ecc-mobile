import { useTranslation } from 'react-i18next';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button, Stack, Tag, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { color, radius, space } from '@/src/design/tokens';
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

const TONE_BY_KIND = {
  shoot: 'accent',
  application: 'neutral',
  deadline: 'warning',
  blocked: 'danger',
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
          style={[StyleSheet.absoluteFill, { backgroundColor: color.scrim.strong }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('schedule.day.closeA11y')}
        />
        <View
          style={{
            backgroundColor: theme.surface,
            borderTopLeftRadius: radius.lg,
            borderTopRightRadius: radius.lg,
            maxHeight: '80%',
            paddingBottom: Platform.OS === 'ios' ? space[8] : space[5],
          }}
        >
          <View style={{ alignItems: 'center', paddingTop: space[2] }}>
            <View
              style={{
                width: 36,
                height: 4,
                borderRadius: 2,
                backgroundColor: theme.border,
              }}
            />
          </View>

          <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3] }}>
            <Text variant="h1">
              {day
                ? formatCalendarDay(day, lang, {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                  })
                : ''}
            </Text>

            {blocked ? (
              <Tag label={t('schedule.day.blocked')} tone="danger" size="md" />
            ) : null}

            {subjects.length === 0 ? (
              <Text variant="body" tone="tertiary">
                {t('schedule.day.empty')}
              </Text>
            ) : (
              <Stack gap={2}>
                {subjects.map((event) => (
                  <Pressable
                    key={event.id}
                    onPress={() => onOpenEvent(event)}
                    hitSlop={4}
                    style={{
                      borderWidth: 1,
                      borderColor: theme.border,
                      borderRadius: radius.md,
                      padding: space[3],
                      gap: space[1],
                    }}
                  >
                    <Tag
                      label={t(`schedule.legend.${event.kind}`)}
                      tone={TONE_BY_KIND[event.kind]}
                      size="sm"
                      alignSelf="flex-start"
                    />
                    <Text variant="h3">{event.title}</Text>
                    {event.subtitle ? (
                      <Text variant="bodySm" tone="tertiary">
                        {event.subtitle}
                      </Text>
                    ) : null}
                  </Pressable>
                ))}
              </Stack>
            )}

            {canBlock ? (
              <Button
                label={
                  blocked ? t('schedule.day.unblock') : t('schedule.day.block')
                }
                variant={blocked ? 'secondary' : 'primary'}
                size="md"
                disabled={busy}
                onPress={blocked ? onUnblock : onBlock}
              />
            ) : (
              <Text variant="bodySm" tone="tertiary">
                {t('schedule.day.notBlockable')}
              </Text>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
