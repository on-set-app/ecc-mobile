import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Stack, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { formatSpan } from './day-date';
import { conflictDisplay, toConflictBadge } from '@/src/lib/conflict';
import type { ConflictInfo } from '@/src/shared/dto/availability';
import { isolate } from '@/src/lib/bidi';

// =============================================================================
// ConflictNotice — the full-size warning, for the moment of committing.
// -----------------------------------------------------------------------------
// The chip goes on cards; this goes in the apply sheet, the offer-accept
// screen and the invitation dialog — the three places a talent is about to
// take on a date. It lists every clash rather than just the first, because
// "you're already booked that week" is a different decision from "one day
// overlaps".
//
// It NEVER blocks. There is always a reason we cannot see — a half-day, an
// evening call, an arrangement with both producers — and the platform's job
// is to make sure the talent knows, not to decide for them. The action button
// beside this notice stays enabled, always.
//
// UNKNOWN gets its own paragraph rather than silence: "we could not check" is
// information, and a talent who reads nothing here would reasonably assume we
// did check. A null `conflict` is different — no check was asked for — and
// draws nothing.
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

  // A clean check and a check that could not run are footnotes under the
  // action, not boxes: there is nothing to act on (DESIGN.md noise budget).
  // `conflict: null` is no check at all (every talent read since the
  // Calendar went): nothing is drawn, with or without `showClear`.
  const display = conflictDisplay(conflict, { showClear });

  if (display === 'nothing') return null;
  if (display === 'clear') {
    return (
      <Text variant="footnote" tone="secondary">
        {t('schedule.notice.clearBody')}
      </Text>
    );
  }

  if (badge.tone !== 'clash') {
    return (
      <Text variant="footnote" tone="secondary">
        {`${t('schedule.notice.uncheckedTitle')}. ${t('schedule.notice.uncheckedBody')}`}
      </Text>
    );
  }

  // Self-blocked days are already dropped (src/lib/conflict.ts).
  const { items } = badge;

  return (
    <View
      style={{
        backgroundColor: theme.warningSoft,
        borderRadius: radius.md,
        padding: space[4],
      }}
    >
      <Stack gap={2}>
        <Text variant="headline" style={{ color: theme.warningInk }}>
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
              variant="subhead"
              style={{ color: theme.warningInk }}
            >
              {t('schedule.notice.itemBooked', {
                title: isolate(item.projectTitle ?? t('schedule.conflict.anotherJob')),
                when: formatSpan(item.start, item.end, lang),
              })}
            </Text>
          ))}
        </Stack>
        <Text variant="subhead" style={{ color: theme.warningInk }}>
          {t('schedule.notice.clashBody')}
        </Text>
      </Stack>
    </View>
  );
}
