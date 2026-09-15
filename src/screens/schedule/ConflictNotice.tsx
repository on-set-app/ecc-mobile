import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Stack, Surface, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { formatDayRange } from '@/src/lib/calendar-days';
import { isSelfBlocked, toConflictBadge } from '@/src/lib/conflict';
import type { ConflictInfo } from '@/src/shared/dto/availability';
import { isolate } from '@/src/lib/bidi';

// =============================================================================
// ConflictNotice — the full-size warning, for the moment of committing.
// -----------------------------------------------------------------------------
// The chip goes on cards; this goes in the apply sheet, the offer-accept
// screen and the invitation dialog — the three places a talent is about to
// take on a date. It lists every clash rather than just the first, because
// "you're already booked that week" is a different decision from "one of
// those days is one you blocked yourself".
//
// It NEVER blocks. There is always a reason we cannot see — a half-day, an
// evening call, an arrangement with both producers — and the platform's job
// is to make sure the talent knows, not to decide for them. The action button
// beside this notice stays enabled, always.
//
// UNKNOWN gets its own paragraph rather than silence: "we could not check" is
// information, and a talent who reads nothing here would reasonably assume we
// did check.
// =============================================================================

export interface ConflictNoticeProps {
  conflict: ConflictInfo | null | undefined;
  /** Say so when the check came back clean. Off by default. */
  showClear?: boolean;
}

export function ConflictNotice({ conflict, showClear = false }: ConflictNoticeProps) {
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language.startsWith('ar') ? 'ar' : 'en';
  const badge = toConflictBadge(conflict);

  if (badge.tone === 'clear') {
    if (!showClear) return null;
    return (
      <Surface padding={4} radiusKey="md" variant="outlined">
        <Text variant="bodySm" tone="secondary">
          {t('schedule.notice.clearBody')}
        </Text>
      </Surface>
    );
  }

  if (badge.tone === 'unchecked') {
    return (
      <Surface padding={4} radiusKey="md" variant="outlined">
        <Stack gap={1}>
          <Text variant="h3">{t('schedule.notice.uncheckedTitle')}</Text>
          <Text variant="bodySm" tone="tertiary">
            {t('schedule.notice.uncheckedBody')}
          </Text>
        </Stack>
      </Surface>
    );
  }

  const items = conflict?.items ?? [];

  return (
    <View
      style={{
        backgroundColor: theme.warningSoft,
        borderRadius: radius.md,
        padding: space[4],
      }}
    >
      <Stack gap={2}>
        <Text variant="h3" style={{ color: theme.warningInk }}>
          {/* An empty list violates the contract (CONFLICT implies at least
              one item), but "clashes with 0 things" is a worse way to say so
              than the unnumbered phrasing. */}
          {items.length === 0
            ? t('schedule.conflict.generic')
            : t('schedule.notice.clashTitle', { count: items.length })}
        </Text>
        <Stack gap={1}>
          {items.map((item, i) => (
            <Text
              key={`${item.bookingId ?? item.kind}-${item.start}-${i}`}
              variant="bodySm"
              style={{ color: theme.warningInk }}
            >
              {isSelfBlocked(item)
                ? t('schedule.notice.itemBlocked', {
                    when: formatDayRange(item.start, item.end, lang),
                  })
                : t('schedule.notice.itemBooked', {
                    title: isolate(item.projectTitle ?? t('schedule.conflict.anotherJob')),
                    when: formatDayRange(item.start, item.end, lang),
                  })}
            </Text>
          ))}
        </Stack>
        <Text variant="bodySm" style={{ color: theme.warningInk }}>
          {t('schedule.notice.clashBody')}
        </Text>
      </Stack>
    </View>
  );
}
