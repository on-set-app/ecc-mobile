import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Chip, DateField, Stack, type DateFieldHandle } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import {
  DEADLINE_QUICK_PICKS,
  calendarDayToLocalDate,
  deadlineQuickPicks,
  platformDayOf,
  selectedQuickPick,
  type DeadlineQuickPick,
  type DeadlineQuickPickId,
} from '@/src/lib/apply-deadline';
import { formatCalendarDay, todayCalendarDay } from '@/src/lib/calendar-days';

// =============================================================================
// The application deadline on Dates & location (round 4, G): quick picks
// counted back from the first shoot day, then the date itself.
// -----------------------------------------------------------------------------
// Which picks exist is decided in apply-deadline.ts (a pick that would land
// in the past is not offered; with no shoot date only "Pick a date" is). The
// field under the chips always shows the chosen date and carries the hint or
// the error, so the chips are a shortcut and never the only way to see it.
// =============================================================================

const PICK_LABELS = {
  [DEADLINE_QUICK_PICKS.WEEK_BEFORE]: 'projects.logistics.deadlinePicks.weekBefore',
  [DEADLINE_QUICK_PICKS.THREE_DAYS_BEFORE]: 'projects.logistics.deadlinePicks.threeDaysBefore',
  [DEADLINE_QUICK_PICKS.CUSTOM]: 'common.pickDate',
} as const satisfies Record<DeadlineQuickPickId, string>;

interface Props {
  value: string | null;
  onChange: (iso: string) => void;
  /** The first shoot day's instant (earliestShootIso), or null. */
  shootStart: string | null;
  error?: string;
}

export function ApplyDeadlineField({ value, onChange, shootStart, error }: Props) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const pickerRef = useRef<DateFieldHandle | null>(null);

  const picks = deadlineQuickPicks({ shootStart });
  const selected = selectedQuickPick(value, picks);
  const shootDay = platformDayOf(shootStart);
  const label = t('projects.logistics.applyDeadlineLabel');

  const onPick = (pick: DeadlineQuickPick) => {
    if (pick.iso === null) pickerRef.current?.open();
    else onChange(pick.iso);
  };

  return (
    <Stack gap={3}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
        {picks.map((pick) => {
          const pickLabel = t(PICK_LABELS[pick.id]);
          const pickDay = platformDayOf(pick.iso);
          return (
            <Chip
              key={pick.id}
              label={pickLabel}
              // A computed pick says which date it sets.
              accessibilityLabel={
                pickDay ? `${pickLabel}, ${formatCalendarDay(pickDay, lang)}` : pickLabel
              }
              selected={selected === pick.id}
              onPress={() => onPick(pick)}
            />
          );
        })}
      </View>
      <DateField
        pickerRef={pickerRef}
        accessibilityLabel={label}
        helper={t('projects.logistics.applyDeadlineHint')}
        error={error}
        value={value}
        onChange={onChange}
        // Cairo days, not the phone's: the same bounds the server applies.
        minDate={calendarDayToLocalDate(todayCalendarDay())}
        maxDate={shootDay ? calendarDayToLocalDate(shootDay) : undefined}
        placeholder={t('common.pickDate')}
      />
    </Stack>
  );
}
