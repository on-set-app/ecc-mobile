// =============================================================================
// MultiDateField — separate shoot days (production round 1, decision 3).
// -----------------------------------------------------------------------------
// The DAYS half of the logistics "Continuous / Separate days" toggle. Same
// trigger + bottom sheet + calendar as DateField / DateRangeField (it borrows
// their exported parts), but every tap toggles one day. Picked days are ink
// discs (ON-SET 2: ink does the selecting). Values are
// `YYYY-MM-DD` strings in and out — the shape `shootDays` travels in.
// =============================================================================
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Calendar, type DateData } from 'react-native-calendars';

import { formatDayRange } from '@/src/lib/calendar-days';
import { groupConsecutiveDays, toggleShootDay } from '@/src/lib/shoot-days';
import { SHOOT_DAYS_MAX } from '@/src/shared/dto/project';

import { useTheme } from '../theme';
import { space } from '../tokens';
import {
  JumpHeaderTitle,
  MonthYearOverlay,
  renderCalendarArrow,
  Sheet,
  Trigger,
  dateToYmd,
  useCalendarTheme,
} from './DateField';
import { Text } from './Text';

/** Runs shown before the summary collapses into "+N more". */
const SUMMARY_RUNS = 3;

/** "1–3 Mar, 9 Mar +2 more" — consecutive days collapse into one run. */
export function useShootDaysSummary(days: readonly string[]): string {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  return useMemo(() => {
    if (days.length === 0) return '';
    const runs = groupConsecutiveDays(days);
    const shown = runs
      .slice(0, SUMMARY_RUNS)
      .map((r) => formatDayRange(r.start, r.end, lang))
      .join(lang === 'ar' ? '، ' : ', ');
    const rest = runs.length - SUMMARY_RUNS;
    const count = t('dates.daysCount', { count: days.length });
    const more = rest > 0 ? ` ${t('dates.moreRuns', { count: rest })}` : '';
    return `${count} · ${shown}${more}`;
  }, [days, lang, t]);
}

export interface MultiDateFieldProps {
  label?: string;
  /** Spoken name (and sheet title) when the visible label is a section heading. */
  accessibilityLabel?: string;
  helper?: string;
  error?: string;
  placeholder?: string;
  /** Sorted, unique `YYYY-MM-DD`. */
  days: readonly string[];
  onChange: (days: string[]) => void;
  minDate?: Date;
  maxDate?: Date;
  /** Defaults to the contract cap (SHOOT_DAYS_MAX). */
  max?: number;
  disabled?: boolean;
  testID?: string;
}

export function MultiDateField({
  label,
  accessibilityLabel,
  helper,
  error,
  placeholder,
  days,
  onChange,
  minDate,
  maxDate,
  max = SHOOT_DAYS_MAX,
  disabled,
  testID,
}: MultiDateFieldProps) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const calendarTheme = useCalendarTheme();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string[]>([...days]);
  const [capped, setCapped] = useState(false);
  const [current, setCurrent] = useState<string>(() => days[0] ?? dateToYmd(new Date()));
  const [jumperOpen, setJumperOpen] = useState(false);

  const display = useShootDaysSummary(days);
  const draftSummary = useShootDaysSummary(draft);

  const markedDates = useMemo(
    () =>
      Object.fromEntries(
        draft.map((d) => [
          d,
          {
            selected: true,
            selectedColor: theme.text.primary,
            selectedTextColor: theme.bg,
          },
        ]),
      ),
    [draft, theme.text.primary, theme.bg],
  );

  const onDayPress = (d: DateData) => {
    const result = toggleShootDay(draft, d.dateString, max);
    setDraft(result.days);
    setCapped(result.capped);
    setCurrent(d.dateString);
  };

  const status = capped
    ? t('dates.maxReached', { max })
    : draft.length === 0
      ? t('dates.tapToToggle')
      : draftSummary;

  return (
    <>
      <Trigger
        label={label}
        accessibilityLabel={accessibilityLabel}
        helper={helper}
        error={error}
        placeholder={placeholder ?? t('dates.pickDays')}
        value={display}
        disabled={disabled}
        testID={testID}
        onPress={() => {
          setDraft([...days]);
          setCapped(false);
          setCurrent(days[0] ?? (minDate ? dateToYmd(minDate) : dateToYmd(new Date())));
          setJumperOpen(false);
          setOpen(true);
        }}
      />
      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title={label ?? accessibilityLabel ?? t('dates.pickDays')}
        canConfirm={draft.length > 0}
        onConfirm={() => {
          onChange(draft);
          setOpen(false);
        }}
      >
        <View>
          {jumperOpen ? (
            <MonthYearOverlay
              currentYmd={current}
              minDate={minDate}
              maxDate={maxDate}
              onSelect={(ymd) => {
                setCurrent(ymd);
                setJumperOpen(false);
              }}
              onCancel={() => setJumperOpen(false)}
            />
          ) : (
            <Calendar
              current={current}
              onDayPress={onDayPress}
              onMonthChange={(d: DateData) => setCurrent(d.dateString)}
              markedDates={markedDates}
              minDate={minDate ? dateToYmd(minDate) : undefined}
              maxDate={maxDate ? dateToYmd(maxDate) : undefined}
              theme={calendarTheme}
              firstDay={6 /* Saturday — Egyptian week start */}
              renderArrow={renderCalendarArrow}
              customHeaderTitle={
                <JumpHeaderTitle ymd={current} lang={lang} onPress={() => setJumperOpen(true)} />
              }
            />
          )}
          <Text
            variant="footnote"
            tone={capped ? 'danger' : 'secondary'}
            align="center"
            style={{ marginTop: space[2] }}
          >
            {status}
          </Text>
        </View>
      </Sheet>
    </>
  );
}
