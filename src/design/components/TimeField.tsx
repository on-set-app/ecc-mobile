import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { IconSymbol } from '@/components/ui/icon-symbol';
import {
  formatClockTime,
  fromTwelveHour,
  minuteOptions,
  toTwelveHour,
  type ClockTime,
  type DayHalf,
} from '@/src/lib/shoot-plan';

import { useTheme } from '../theme';
import { space } from '../tokens';
import { Chip } from './Chip';
import { Sheet, Trigger } from './DateField';
import { Segment } from './Segment';
import { Text } from './Text';

// =============================================================================
// TimeField — a time of day, DateField's sibling (bookings and messages
// phase: the shoot plan's call time).
// -----------------------------------------------------------------------------
// The same trigger as DateField (label, 50 pt framed control, footnote) with
// a clock glyph, opening the same bottom sheet (Cancel, the title, Done).
// In the sheet: AM / PM, the hours 1–12 and the quarter hours as chips, the
// 12-hour face the app writes times in. An existing odd minute stays
// offered. The value is a plain { hour, minute } (24-hour); which day and
// time zone it belongs to is the caller's.
// =============================================================================

const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const CLOCK_GLYPH = 20;

export interface TimeFieldProps {
  label: string;
  value: ClockTime | null;
  onChange: (time: ClockTime) => void;
  error?: string;
  helper?: string;
  placeholder?: string;
  disabled?: boolean;
  testID?: string;
}

/** Where the sheet opens: the value, else 9:00 AM (a usual call). */
const DEFAULT_TIME: ClockTime = { hour: 9, minute: 0 };

export function TimeField({
  label,
  value,
  onChange,
  error,
  helper,
  placeholder,
  disabled,
  testID,
}: TimeFieldProps) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ClockTime>(value ?? DEFAULT_TIME);

  const face = toTwelveHour(draft.hour);
  const setHalf = (half: DayHalf) => setDraft((d) => ({ ...d, hour: fromTwelveHour(toTwelveHour(d.hour).hour12, half) }));
  const setHour12 = (hour12: number) => setDraft((d) => ({ ...d, hour: fromTwelveHour(hour12, toTwelveHour(d.hour).half) }));

  const openPicker = () => {
    if (disabled) return;
    setDraft(value ?? DEFAULT_TIME);
    setOpen(true);
  };

  return (
    <>
      <Trigger
        label={label}
        helper={helper}
        error={error}
        placeholder={placeholder ?? t('common.timePicker.pick')}
        value={value ? formatClockTime(value, lang) : ''}
        disabled={disabled}
        testID={testID}
        onPress={openPicker}
        glyph={<IconSymbol name="clock" size={CLOCK_GLYPH} color={theme.text.secondary} />}
      />
      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title={label}
        canConfirm
        onConfirm={() => {
          onChange(draft);
          setOpen(false);
        }}
      >
        <Text variant="title3" align="center" tabular accessibilityLiveRegion="polite">
          {formatClockTime(draft, lang)}
        </Text>
        <Segment<DayHalf>
          value={face.half}
          onChange={setHalf}
          widths="equal"
          options={[
            { value: 'am', label: t('common.timePicker.am') },
            { value: 'pm', label: t('common.timePicker.pm') },
          ]}
        />
        <Text variant="subhead" tone="secondary">
          {t('common.timePicker.hour')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {HOURS_12.map((hour12) => (
            <Chip
              key={hour12}
              label={String(hour12)}
              selected={face.hour12 === hour12}
              onPress={() => setHour12(hour12)}
            />
          ))}
        </View>
        <Text variant="subhead" tone="secondary">
          {t('common.timePicker.minute')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2], paddingBottom: space[2] }}>
          {minuteOptions(value?.minute).map((minute) => (
            <Chip
              key={minute}
              label={`:${String(minute).padStart(2, '0')}`}
              selected={draft.minute === minute}
              onPress={() => setDraft((d) => ({ ...d, minute }))}
            />
          ))}
        </View>
      </Sheet>
    </>
  );
}
