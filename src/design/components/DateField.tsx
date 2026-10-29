// =============================================================================
// DateField + DateRangeField
// -----------------------------------------------------------------------------
// ON-SET-themed wrappers around react-native-calendars (pure JS,
// Expo-Go compatible). Exposes a chip-style trigger that opens a bottom-
// anchored sheet containing an accent-themed calendar.
//
// Why react-native-calendars (not @react-native-community/datetimepicker)?
//   - Pure JS — works in Expo Go without prebuild (the user is testing on
//     a physical device with Expo Go).
//   - Themable — we paint the calendar with our accent, flat surface
//     background, secondary text tones, and Egyptian Arabic locale
//     numerals/weekdays. The native iOS/Android pickers cannot match this.
//   - Range mode — needed for shoot date pairs; the native picker has no
//     range UX.
//
// Why a bottom sheet (Modal) instead of an inline calendar?
//   - Calendars are tall (~360-400pt). Inlining one inside a form pushes the
//     submit button below the fold and makes the form feel cramped on small
//     phones (iPhone SE, Galaxy A04).
//   - A sheet keeps the form's information density intact while giving the
//     calendar full-width + breathing room. Same pattern Airbnb / Booking use.
//
// Output contract:
//   - DateField.onChange(iso: string)               // "2027-04-15T00:00:00.000Z"
//   - DateRangeField.onChange({ start, end })       // both ISO datetime strings
//   ISO datetime (not date) so the existing Zod schemas (UpdateProjectInput
//   uses .datetime()) accept the value verbatim.
//
// Trigger, Sheet, useCalendarTheme, MonthYearOverlay and JumpHeaderTitle are
// exported for MultiDateField (separate shoot days) so all three pickers share
// one chrome. They are deliberately not re-exported from the components index.
// =============================================================================
import { useTranslation } from 'react-i18next';
import { useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Calendar, LocaleConfig, type DateData } from 'react-native-calendars';

import { rangeSeparator } from '@/src/i18n/glyphs';

import { useTheme } from '../theme';
import { color, radius, space } from '../tokens';
import { Button } from './Button';
import { Stack } from './Stack';
import { Text } from './Text';
import { AR_INTL_LOCALE } from '@/src/lib/intl-locale';

// -----------------------------------------------------------------------------
// Locale registration — Egyptian Arabic. We register once at module load so
// every Calendar render picks it up. RN-calendars expects month + day-name
// arrays in two granularities (full + short).
//
// This is react-native-calendars' own registry key, not an Intl locale tag —
// it must NOT carry the `-u-nu-latn` extension that AR_INTL_LOCALE does.
// -----------------------------------------------------------------------------
const CALENDAR_AR_LOCALE = 'ar-EG';
LocaleConfig.locales[CALENDAR_AR_LOCALE] = {
  monthNames: [
    'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
  ],
  monthNamesShort: [
    'ينا', 'فبر', 'مار', 'أبر', 'ماي', 'يون',
    'يول', 'أغس', 'سبت', 'أكت', 'نوف', 'ديس',
  ],
  dayNames: [
    'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت',
  ],
  dayNamesShort: ['أحد', 'إثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'],
  today: 'اليوم',
};
LocaleConfig.locales['en'] = LocaleConfig.locales[''];

// -----------------------------------------------------------------------------
// Date helpers — keep ISO datetime in/out so Zod .datetime() validates.
// -----------------------------------------------------------------------------
const PAD = (n: number): string => (n < 10 ? `0${n}` : String(n));

function ymdToIso(ymd: string): string {
  // "2027-04-15" → "2027-04-15T00:00:00.000Z"
  return `${ymd}T00:00:00.000Z`;
}

function isoToYmd(iso: string | null | undefined): string | undefined {
  if (!iso) return undefined;
  return iso.slice(0, 10);
}

function ymdToDate(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d);
}

export function dateToYmd(d: Date): string {
  return `${d.getFullYear()}-${PAD(d.getMonth() + 1)}-${PAD(d.getDate())}`;
}

function formatDisplay(iso: string | null | undefined, locale: 'en' | 'ar'): string {
  if (!iso) return '';
  const d = ymdToDate(iso.slice(0, 10));
  return d.toLocaleDateString(locale === 'ar' ? AR_INTL_LOCALE : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatRange(
  start: string | null | undefined,
  end: string | null | undefined,
  locale: 'en' | 'ar',
): string {
  const a = formatDisplay(start, locale);
  const b = formatDisplay(end, locale);
  // The arrow is RTL-aware so a Cairo producer reads "from … to" in the
  // correct direction. rangeSeparator returns '→' in EN and '←' in AR.
  const arrow = rangeSeparator(locale);
  if (!a && !b) return '';
  if (a && !b) return `${a} ${arrow}`;
  if (!a && b) return `${arrow} ${b}`;
  return `${a}  ${arrow}  ${b}`;
}

// =============================================================================
// Trigger — the Pressable chip that shows the value and opens the sheet.
// Visually mirrors the Input component (label + framed control + helper)
// so a date field reads the same as a text field in a form.
// =============================================================================
interface TriggerProps {
  label?: string;
  helper?: string;
  error?: string;
  placeholder?: string;
  value: string;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
}

export function Trigger({
  label,
  helper,
  error,
  placeholder,
  value,
  onPress,
  disabled,
  testID,
}: TriggerProps) {
  const { i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const borderColor = error ? theme.danger : theme.border;

  return (
    <View style={{ gap: space[2] }}>
      {label ? (
        <Text variant="label" tone="secondary">
          {label}
        </Text>
      ) : null}
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label}
        testID={testID}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          borderRadius: radius.md,
          borderColor,
          borderWidth: error ? 2 : StyleSheet.hairlineWidth,
          paddingHorizontal: space[4],
          height: 52,
          backgroundColor: theme.surface,
          opacity: disabled ? 0.5 : 1,
        }}
      >
        <Text
          variant="body"
          tone={value ? 'primary' : 'tertiary'}
          numberOfLines={1}
          style={{ flex: 1 }}
        >
          {value || placeholder || ''}
        </Text>
        {/* Calendar glyph — pure unicode, no icon dep needed. */}
        <Text variant="body" tone="secondary" style={{ marginStart: space[2] }}>
          {'\u{1F4C5}'}
        </Text>
      </Pressable>
      {error ? (
        <Text variant="caption" tone="danger">
          {error}
        </Text>
      ) : helper ? (
        <Text variant="caption" tone="tertiary">
          {helper}
        </Text>
      ) : null}
    </View>
  );
}

// =============================================================================
// Sheet shell — the bottom-anchored Modal that contains the calendar. Reused
// by both DateField and DateRangeField so the visual chrome (grabber, header,
// primary CTA, close affordance, scrim) stays identical.
//
// ON-SET bottom sheet: opaque theme.surface, top radius 20, a 36×4 grabber
// in theme.border, scrim = tokens color.scrim.strong. No blur.
// =============================================================================

const GRABBER_WIDTH = 36;
const GRABBER_HEIGHT = 4;
interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  /** Disables the primary "Done" CTA when the user hasn't selected enough. */
  canConfirm: boolean;
  onConfirm: () => void;
  children: React.ReactNode;
}

export function Sheet({ visible, onClose, title, canConfirm, onConfirm, children }: SheetProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable
        // Tap-on-scrim closes — standard iOS / Material pattern.
        onPress={onClose}
        style={{
          flex: 1,
          justifyContent: 'flex-end',
          backgroundColor: color.scrim.strong,
        }}
      >
        <Pressable
          // Inner pressable swallows the tap so it doesn't bubble up to the
          // scrim and dismiss the sheet when the user taps the calendar.
          onPress={(e) => e.stopPropagation()}
          style={{ backgroundColor: 'transparent' }}
        >
          <View
            style={{
              backgroundColor: theme.surface,
              borderTopLeftRadius: radius.lg,
              borderTopRightRadius: radius.lg,
              paddingBottom: Platform.OS === 'ios' ? space[8] : space[5],
            }}
          >
            {/* Grabber — the ON-SET sheet affordance. */}
            <View
              style={{
                alignSelf: 'center',
                width: GRABBER_WIDTH,
                height: GRABBER_HEIGHT,
                borderRadius: GRABBER_HEIGHT / 2,
                backgroundColor: theme.border,
                marginTop: space[2],
              }}
            />
            <View style={{ paddingHorizontal: space[5], paddingTop: space[3] }}>
              <Stack gap={4}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <Pressable
                    onPress={onClose}
                    hitSlop={12}
                    accessibilityRole="button"
                  >
                    <Text variant="label" tone="secondary">
                      {t('common.cancel')}
                    </Text>
                  </Pressable>
                  <Text variant="label" tone="primary" weight="600">
                    {title}
                  </Text>
                  {/* Symmetric spacer keeps title visually centered. */}
                  <View style={{ width: 56 }} />
                </View>
                {children}
                <Button
                  label={t('common.done')}
                  variant="primary"
                  size="md"
                  fullWidth
                  disabled={!canConfirm}
                  onPress={onConfirm}
                />
              </Stack>
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// =============================================================================
// Calendar theme — derived from our design tokens so every Calendar instance
// inherits the ON-SET palette automatically.
// =============================================================================
/**
 * Which month the calendar opens on (T-02).
 *
 * It used to open on today, always. On the talent wizard's date of birth
 * field — where maxDate is today minus eighteen years — that meant every
 * single day on the first screen was out of range: taps did nothing, the
 * sheet stayed open, and the only way forward was to discover the year
 * dropdown in the header. Opening on the nearest month the user is actually
 * allowed to pick puts a valid day under their thumb.
 */
function initialVisibleYmd(
  value: string | null | undefined,
  minDate?: Date,
  maxDate?: Date,
): string {
  const seeded = isoToYmd(value);
  if (seeded) return seeded;
  const today = new Date();
  if (maxDate && today.getTime() > maxDate.getTime()) return dateToYmd(maxDate);
  if (minDate && today.getTime() < minDate.getTime()) return dateToYmd(minDate);
  return dateToYmd(today);
}

export function useCalendarTheme() {
  const theme = useTheme();
  return useMemo(
    () => ({
      backgroundColor: 'transparent',
      calendarBackground: 'transparent',
      textSectionTitleColor: theme.text.secondary,
      selectedDayBackgroundColor: theme.accent,
      selectedDayTextColor: theme.accentContrast,
      todayTextColor: theme.accent,
      dayTextColor: theme.text.primary,
      textDisabledColor: theme.text.tertiary,
      dotColor: theme.accent,
      selectedDotColor: theme.accentContrast,
      arrowColor: theme.accent,
      disabledArrowColor: theme.text.tertiary,
      monthTextColor: theme.text.primary,
      indicatorColor: theme.accent,
      textDayFontFamily: theme.fontFamily,
      textMonthFontFamily: theme.fontFamily,
      textDayHeaderFontFamily: theme.fontFamily,
      textDayFontSize: 16,
      textMonthFontSize: 18,
      textDayHeaderFontSize: 13,
      textDayFontWeight: '500' as const,
      textMonthFontWeight: '600' as const,
      textDayHeaderFontWeight: '600' as const,
      // Style overrides — react-native-calendars supports these direct
      // style escape hatches. Setting `lineHeight: fontSize` keeps the
      // day number's bounding box snug to the glyph so the highlighted
      // day's accent pill centers around the digit instead of around
      // empty space above it (Cairo lineHeight problem).
      'stylesheet.day.basic': {
        base: {
          width: 32,
          height: 32,
          alignItems: 'center',
          justifyContent: 'center',
        },
        text: {
          marginTop: 0,
          fontSize: 16,
          // 22 = ceil(16 × 1.4) — Cairo-safe compact lineHeight, same
          // formula as <Text compact>. Anything tighter clips digit
          // descenders or cap tops on the highlighted day.
          lineHeight: 22,
          fontFamily: theme.fontFamily,
          fontWeight: '500',
          color: theme.text.primary,
          backgroundColor: 'transparent',
          textAlign: 'center',
        },
      },
    }),
    [theme],
  );
}

// =============================================================================
// MonthYearOverlay — quick year + month jump picker.
// -----------------------------------------------------------------------------
// Replaces the calendar grid with a 2-pane picker:
//   - Top: scrollable year list (10 years above + 50 below the focused year,
//          configurable via `yearWindow`)
//   - Bottom: 4×3 month grid for the selected year
//
// Tap a year to highlight it (visual feedback); tap a month to confirm and
// jump the calendar's `current` date to that year+month. min/maxDate are
// honored so months outside the allowed range are disabled.
//
// Visually mirrors the iOS UIDatePicker quick-jump pattern, translated to
// ON-SET: accent border + accentSoft fill on the focused year and the
// selected month.
// =============================================================================
interface MonthYearOverlayProps {
  /** The currently-displayed month (YYYY-MM-DD); only year+month used. */
  currentYmd: string;
  /** Minimum displayable date (inclusive) — disables earlier years/months. */
  minDate?: Date;
  /** Maximum displayable date (inclusive) — disables later years/months. */
  maxDate?: Date;
  onSelect: (ymd: string) => void;
  onCancel: () => void;
  yearWindow?: { back: number; forward: number };
}

export function MonthYearOverlay({
  currentYmd,
  minDate,
  maxDate,
  onSelect,
  onCancel,
  yearWindow = { back: 60, forward: 5 },
}: MonthYearOverlayProps) {
  const theme = useTheme();
  const { i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';

  const [parsedY, parsedM] = currentYmd.split('-').map(Number);
  const focusedYear = parsedY ?? new Date().getFullYear();
  const focusedMonth = (parsedM ?? 1) - 1; // 0-indexed for matching

  const [pickedYear, setPickedYear] = useState<number>(focusedYear);

  // Year list: from focusedYear-back to focusedYear+forward, then sliced
  // against minDate/maxDate so the user can only land on valid years.
  const years = useMemo(() => {
    const min = minDate?.getFullYear() ?? focusedYear - yearWindow.back;
    const max = maxDate?.getFullYear() ?? focusedYear + yearWindow.forward;
    const start = Math.max(min, focusedYear - yearWindow.back);
    const end = Math.min(max, focusedYear + yearWindow.forward);
    const out: number[] = [];
    for (let y = end; y >= start; y -= 1) out.push(y);
    return out;
  }, [focusedYear, minDate, maxDate, yearWindow.back, yearWindow.forward]);

  // Month labels respect locale — Arabic gets Cairo's Arabic month names
  // automatically because LocaleConfig is registered (see top of file).
  const monthLabels = useMemo(() => {
    const cfg = LocaleConfig.locales[lang === 'ar' ? CALENDAR_AR_LOCALE : 'en'];
    return cfg.monthNamesShort ?? cfg.monthNames ?? [];
  }, [lang]);

  const isMonthDisabled = (y: number, m: number) => {
    if (minDate) {
      const cmpMin = new Date(y, m, 31);
      if (cmpMin < minDate && (y < minDate.getFullYear() || (y === minDate.getFullYear() && m < minDate.getMonth()))) return true;
    }
    if (maxDate) {
      const firstOfMonth = new Date(y, m, 1);
      if (firstOfMonth > maxDate && (y > maxDate.getFullYear() || (y === maxDate.getFullYear() && m > maxDate.getMonth()))) return true;
    }
    return false;
  };

  const onConfirmMonth = (y: number, m: number) => {
    if (isMonthDisabled(y, m)) return;
    // Pick the 1st of the month so Calendar.current navigates cleanly.
    const ymd = `${y}-${PAD(m + 1)}-01`;
    onSelect(ymd);
  };

  return (
    <View
      style={{
        backgroundColor: theme.surface,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: theme.border,
        overflow: 'hidden',
      }}
    >
      {/* Years strip — horizontally scrolling so wide ranges still fit. */}
      <View style={{ paddingVertical: space[3] }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: space[3],
            gap: space[2],
          }}
        >
          {years.map((y) => {
            const selected = y === pickedYear;
            return (
              <Pressable
                key={y}
                onPress={() => setPickedYear(y)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={{
                  paddingHorizontal: space[3],
                  paddingVertical: space[2],
                  borderRadius: radius.pill,
                  backgroundColor: selected ? theme.accentSoft : 'transparent',
                  borderWidth: 1,
                  borderColor: selected ? theme.accent : theme.border,
                }}
              >
                <Text
                  variant="label"
                  weight={selected ? '700' : '500'}
                  style={{ color: selected ? theme.accent : theme.text.primary }}
                >
                  {y}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* 12-month grid for the picked year. */}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          paddingHorizontal: space[3],
          paddingBottom: space[3],
        }}
      >
        {monthLabels.map((monthLabel: string, m: number) => {
          const disabled = isMonthDisabled(pickedYear, m);
          const isCurrent = pickedYear === focusedYear && m === focusedMonth;
          return (
            <View key={m} style={{ width: '33.333%', padding: 4 }}>
              <Pressable
                onPress={() => onConfirmMonth(pickedYear, m)}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityState={{ selected: isCurrent, disabled }}
                style={{
                  paddingVertical: space[3],
                  alignItems: 'center',
                  borderRadius: radius.md,
                  backgroundColor: isCurrent ? theme.accentSoft : 'transparent',
                  borderWidth: 1,
                  borderColor: isCurrent ? theme.accent : theme.border,
                  opacity: disabled ? 0.35 : 1,
                }}
              >
                <Text
                  variant="label"
                  weight={isCurrent ? '700' : '500'}
                  style={{
                    color: isCurrent ? theme.accent : theme.text.primary,
                    textAlign: 'center',
                  }}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                >
                  {monthLabel}
                </Text>
              </Pressable>
            </View>
          );
        })}
      </View>

      {/* Cancel — bring the day grid back without picking. */}
      <View
        style={{
          paddingHorizontal: space[3],
          paddingBottom: space[3],
        }}
      >
        <Button label={'×'} variant="ghost" size="sm" onPress={onCancel} />
      </View>
    </View>
  );
}

// =============================================================================
// JumpHeaderTitle — tappable month title that opens the MonthYearOverlay.
// Used as `customHeaderTitle` on react-native-calendars' Calendar.
// =============================================================================
export function JumpHeaderTitle({
  ymd,
  lang,
  onPress,
}: {
  ymd: string;
  lang: 'en' | 'ar';
  onPress: () => void;
}) {
  const theme = useTheme();
  const date = new Date(ymd);
  const label = date.toLocaleDateString(lang === 'ar' ? AR_INTL_LOCALE : 'en-US', {
    month: 'long',
    year: 'numeric',
  });
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: space[2],
        paddingVertical: 4,
        borderRadius: radius.pill,
        // Neutral meta chip — theme.chip fill, borderless (ON-SET).
        backgroundColor: theme.chip,
      }}
    >
      <Text variant="label" tone="primary" weight="600">
        {label}
      </Text>
      <Text variant="caption" tone="accent" weight="700">
        ▾
      </Text>
    </Pressable>
  );
}

// =============================================================================
// DateField — single date.
// =============================================================================
export interface DateFieldProps {
  label?: string;
  helper?: string;
  error?: string;
  placeholder?: string;
  /** ISO datetime string ("2027-04-15T00:00:00.000Z") or empty/null. */
  value: string | null | undefined;
  onChange: (iso: string) => void;
  /** Latest selectable date (inclusive). Useful for DOB upper bound. */
  maxDate?: Date;
  /** Earliest selectable date (inclusive). */
  minDate?: Date;
  disabled?: boolean;
  testID?: string;
}

export function DateField({
  label,
  helper,
  error,
  placeholder,
  value,
  onChange,
  maxDate,
  minDate,
  disabled,
  testID,
}: DateFieldProps) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const calendarTheme = useCalendarTheme();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string | undefined>(isoToYmd(value));
  // Calendar's controlled "current" month (what's displayed). Distinct from
  // `draft` (the user's selected day) so the user can browse without losing
  // their selection.
  const [current, setCurrent] = useState<string>(() =>
    initialVisibleYmd(value, minDate, maxDate),
  );
  const [jumperOpen, setJumperOpen] = useState(false);

  const display = formatDisplay(value, lang);
  const markedDates = useMemo(() => {
    if (!draft) return {};
    return {
      [draft]: {
        selected: true,
        selectedColor: theme.accent,
        selectedTextColor: theme.accentContrast,
      },
    };
  }, [draft, theme.accent, theme.accentContrast]);

  const onConfirm = () => {
    if (!draft) return;
    onChange(ymdToIso(draft));
    setOpen(false);
  };

  return (
    <>
      <Trigger
        label={label}
        helper={helper}
        error={error}
        placeholder={placeholder ?? t('common.pickDate', { defaultValue: 'Pick a date' })}
        value={display}
        disabled={disabled}
        testID={testID}
        onPress={() => {
          const seed = isoToYmd(value);
          setDraft(seed);
          setCurrent(initialVisibleYmd(value, minDate, maxDate));
          setJumperOpen(false);
          setOpen(true);
        }}
      />
      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title={label ?? t('common.pickDate', { defaultValue: 'Pick a date' })}
        canConfirm={Boolean(draft)}
        onConfirm={onConfirm}
      >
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
            onDayPress={(d: DateData) => {
              setDraft(d.dateString);
              setCurrent(d.dateString);
            }}
            onMonthChange={(d: DateData) => setCurrent(d.dateString)}
            markedDates={markedDates}
            maxDate={maxDate ? dateToYmd(maxDate) : undefined}
            minDate={minDate ? dateToYmd(minDate) : undefined}
            theme={calendarTheme}
            firstDay={6 /* Saturday — Egyptian week start */}
            customHeaderTitle={
              <JumpHeaderTitle
                ymd={current}
                lang={lang}
                onPress={() => setJumperOpen(true)}
              />
            }
          />
        )}
      </Sheet>
    </>
  );
}

// =============================================================================
// DateRangeField — pair of start/end. Tapping a day in start mode sets start
// + flips to end mode; tapping a second day finalizes the range. Tapping
// before start while in end mode resets to a new start.
// =============================================================================
export interface DateRangeFieldProps {
  label?: string;
  helper?: string;
  error?: string;
  placeholder?: string;
  start: string | null | undefined;
  end: string | null | undefined;
  onChange: (range: { start: string; end: string }) => void;
  minDate?: Date;
  maxDate?: Date;
  disabled?: boolean;
  testID?: string;
}

export function DateRangeField({
  label,
  helper,
  error,
  placeholder,
  start,
  end,
  onChange,
  minDate,
  maxDate,
  disabled,
  testID,
}: DateRangeFieldProps) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const calendarTheme = useCalendarTheme();
  const [open, setOpen] = useState(false);
  const [draftStart, setDraftStart] = useState<string | undefined>(isoToYmd(start));
  const [draftEnd, setDraftEnd] = useState<string | undefined>(isoToYmd(end));
  const [current, setCurrent] = useState<string>(() =>
    initialVisibleYmd(start, minDate, maxDate),
  );
  const [jumperOpen, setJumperOpen] = useState(false);

  const display = formatRange(start, end, lang);

  // Build the "period" markedDates object: start + intermediate days + end,
  // each painted with the accent. RN-calendars draws connected pills
  // when adjacent days share the `color` value with startingDay/endingDay
  // flags on the boundaries.
  const markedDates = useMemo(() => {
    if (!draftStart) return {};
    const out: Record<string, object> = {};
    if (!draftEnd) {
      out[draftStart] = {
        startingDay: true,
        endingDay: true,
        color: theme.accent,
        textColor: theme.accentContrast,
      };
      return out;
    }
    const startD = ymdToDate(draftStart);
    const endD = ymdToDate(draftEnd);
    if (endD.getTime() < startD.getTime()) {
      // Reversed — paint just the new start.
      out[draftStart] = {
        startingDay: true,
        endingDay: true,
        color: theme.accent,
        textColor: theme.accentContrast,
      };
      return out;
    }
    const cursor = new Date(startD);
    while (cursor.getTime() <= endD.getTime()) {
      const ymd = dateToYmd(cursor);
      const isStart = ymd === draftStart;
      const isEnd = ymd === draftEnd;
      out[ymd] = {
        startingDay: isStart,
        endingDay: isEnd,
        color: theme.accent,
        textColor: theme.accentContrast,
      };
      cursor.setDate(cursor.getDate() + 1);
    }
    return out;
  }, [draftStart, draftEnd, theme.accent, theme.accentContrast]);

  const onDayPress = (d: DateData) => {
    const ymd = d.dateString;
    if (!draftStart || (draftStart && draftEnd)) {
      // Fresh selection.
      setDraftStart(ymd);
      setDraftEnd(undefined);
      return;
    }
    // Have start, no end yet.
    if (ymdToDate(ymd).getTime() < ymdToDate(draftStart).getTime()) {
      // Tapped earlier than start — reset start.
      setDraftStart(ymd);
      setDraftEnd(undefined);
      return;
    }
    setDraftEnd(ymd);
  };

  const onConfirm = () => {
    if (!draftStart || !draftEnd) return;
    onChange({ start: ymdToIso(draftStart), end: ymdToIso(draftEnd) });
    setOpen(false);
  };

  const helperText = !draftStart
    ? t('common.pickStart', { defaultValue: 'Pick a start date' })
    : !draftEnd
      ? t('common.pickEnd', { defaultValue: 'Now pick an end date' })
      : helper;

  return (
    <>
      <Trigger
        label={label}
        helper={helper}
        error={error}
        placeholder={placeholder ?? t('common.pickRange', { defaultValue: 'Pick a date range' })}
        value={display}
        disabled={disabled}
        testID={testID}
        onPress={() => {
          const seedStart = isoToYmd(start);
          const seedEnd = isoToYmd(end);
          setDraftStart(seedStart);
          setDraftEnd(seedEnd);
          setCurrent(seedStart ?? dateToYmd(new Date()));
          setJumperOpen(false);
          setOpen(true);
        }}
      />
      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title={label ?? t('common.pickRange', { defaultValue: 'Pick a date range' })}
        canConfirm={Boolean(draftStart && draftEnd)}
        onConfirm={onConfirm}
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
              onDayPress={(d) => {
                onDayPress(d);
                setCurrent(d.dateString);
              }}
              onMonthChange={(d: DateData) => setCurrent(d.dateString)}
              markedDates={markedDates}
              markingType="period"
              maxDate={maxDate ? dateToYmd(maxDate) : undefined}
              minDate={minDate ? dateToYmd(minDate) : undefined}
              theme={calendarTheme}
              firstDay={6 /* Saturday — Egyptian week start */}
              customHeaderTitle={
                <JumpHeaderTitle
                  ymd={current}
                  lang={lang}
                  onPress={() => setJumperOpen(true)}
                />
              }
            />
          )}
          {helperText ? (
            <Text
              variant="caption"
              tone="tertiary"
              align="center"
              style={{ marginTop: space[2] }}
            >
              {helperText}
            </Text>
          ) : null}
        </View>
      </Sheet>
    </>
  );
}
