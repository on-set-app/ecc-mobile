// =============================================================================
// DateField + DateRangeField
// -----------------------------------------------------------------------------
// ON-SET-themed wrappers around react-native-calendars (pure JS,
// Expo-Go compatible). Exposes a field-style trigger that opens a bottom-
// anchored sheet containing the calendar.
//
// ON-SET 2: ink does the selecting. A picked day is an ink disc with a paper
// numeral (a range: ink ends, chip-grey days between); today is an ink ring,
// never amber text. The sheet follows the form-sheet grammar: Cancel leading,
// the title, Done trailing — no second Done button at the bottom.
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
import { useImperativeHandle, useMemo, useState, type RefObject } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Calendar, LocaleConfig, type DateData } from 'react-native-calendars';
import Svg, { Path, Rect } from 'react-native-svg';


import { useIsRtl } from '../../i18n/layout-direction-context';
import { useTheme } from '../theme';
import { MIN_TOUCH_TARGET, radius, size, space, typography } from '../tokens';
import { HeaderTextButton } from './HeaderTextButton';
import { Stack } from './Stack';
import { Text } from './Text';
import { formatDateRange } from '@/src/lib/date-format';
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
    'الأحد', 'الاتنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت',
  ],
  dayNamesShort: ['أحد', 'إثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'],
  today: 'النهارده',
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
  // The shared range format ("22–24 Dec", "16 Dec 2026 – 20 Jan 2027"),
  // bidi-isolated for RTL — no arrows.
  if (!start) return '';
  return formatDateRange(
    ymdToDate(start.slice(0, 10)),
    end ? ymdToDate(end.slice(0, 10)) : null,
    locale,
  );
}

// =============================================================================
// Trigger — the Pressable chip that shows the value and opens the sheet.
// Visually mirrors the Input component (label + framed control + helper)
// so a date field reads the same as a text field in a form.
// =============================================================================
interface TriggerProps {
  label?: string;
  /** Spoken name when the visible label lives in a section heading instead. */
  accessibilityLabel?: string;
  helper?: string;
  error?: string;
  placeholder?: string;
  value: string;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
  /** Trailing glyph. Defaults to the calendar; a picker that drills in passes a chevron. */
  glyph?: React.ReactNode;
  /** Spoken after the label: what tapping does. */
  accessibilityHint?: string;
}

const CALENDAR_GLYPH_SIZE = 20;

/** Outline calendar glyph — drawn, not the 📅 emoji (no emoji as icons). */
function CalendarGlyph({ color }: { color: string }) {
  return (
    <Svg width={CALENDAR_GLYPH_SIZE} height={CALENDAR_GLYPH_SIZE} viewBox="0 0 24 24" fill="none">
      <Rect x={3.5} y={5} width={17} height={15.5} rx={3} stroke={color} strokeWidth={1.8} />
      <Path d="M3.5 10h17M8 3v4M16 3v4" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

export function Trigger({
  label,
  accessibilityLabel,
  helper,
  error,
  placeholder,
  value,
  onPress,
  disabled,
  testID,
  glyph,
  accessibilityHint,
}: TriggerProps) {
  const { i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  // Same anatomy as Input: subhead label, a 50 pt field outlined in
  // borderControl (1.5 pt; 2 pt danger on error), footnote helper.
  const borderColor = error ? theme.danger : theme.borderControl;
  const spoken = accessibilityLabel ?? label;

  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <Text variant="subhead" tone="secondary">
          {label}
        </Text>
      ) : null}
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={value && spoken ? `${spoken}, ${value}` : spoken}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled }}
        testID={testID}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[2],
          borderRadius: radius.md,
          borderColor: disabled ? theme.border : borderColor,
          borderWidth: error ? 2 : 1.5,
          paddingHorizontal: space[4],
          minHeight: size.control,
          backgroundColor: disabled ? theme.chip : pressed ? theme.pressedFill : theme.surface,
        })}
      >
        <Text
          variant="callout"
          tone={disabled ? 'tertiary' : value ? 'primary' : 'tertiary'}
          numberOfLines={1}
          style={{ flex: 1 }}
        >
          {value || placeholder || ''}
        </Text>
        {glyph ?? <CalendarGlyph color={theme.text.secondary} />}
      </Pressable>
      {error ? (
        <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : helper ? (
        <Text variant="footnote" tone="secondary">
          {helper}
        </Text>
      ) : null}
    </View>
  );
}

// =============================================================================
// Sheet shell — the bottom-anchored Modal that contains the calendar. Reused
// by DateField, DateRangeField and MultiDateField so the chrome stays one.
//
// ON-SET 2 sheet: opaque surface, 24 pt top corners, a grabber, the sheet
// scrim. Form-sheet grammar in the header: Cancel leading (regular), title,
// Done trailing (semibold, tertiary until there is something to confirm).
// =============================================================================

const GRABBER_WIDTH = 36;
const GRABBER_HEIGHT = 5;
const SHEET_HEADER_HEIGHT = 52;
interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  /** Disables Done when the user hasn't selected enough. */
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
      {/* Tap-on-scrim closes. The scrim is a sibling behind the sheet, not
          its parent: a pressable wrapping the sheet grouped the whole
          calendar into one VoiceOver element. */}
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('common.cancel')}
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.scrimSheet }]}
        />
        <View>
          <View
            accessibilityViewIsModal
            style={{
              backgroundColor: theme.surface,
              borderTopLeftRadius: radius.xl,
              borderTopRightRadius: radius.xl,
              paddingBottom: Platform.OS === 'ios' ? space[8] : space[5],
            }}
          >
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
            <View
              style={{
                minHeight: SHEET_HEADER_HEIGHT,
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: space[3],
              }}
            >
              <View style={{ flex: 1, alignItems: 'flex-start' }}>
                <HeaderTextButton label={t('common.cancel')} onPress={onClose} />
              </View>
              <Text
                variant="headline"
                numberOfLines={1}
                accessibilityRole="header"
                style={{ flexShrink: 1, textAlign: 'center' }}
              >
                {title}
              </Text>
              <View style={{ flex: 1, alignItems: 'flex-end' }}>
                <HeaderTextButton
                  label={t('common.done')}
                  emphasized
                  disabled={!canConfirm}
                  onPress={onConfirm}
                />
              </View>
            </View>
            <View style={{ paddingHorizontal: space[4] }}>
              <Stack gap={3}>{children}</Stack>
            </View>
          </View>
        </View>
      </View>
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
  return useMemo(() => {
    const day = typography.scale.callout;
    const todayRing = {
      backgroundColor: 'transparent',
      borderWidth: 1.5,
      borderColor: theme.text.primary,
    };
    const todayText = { color: theme.text.primary, fontWeight: '600' as const };
    return {
      backgroundColor: 'transparent',
      calendarBackground: 'transparent',
      textSectionTitleColor: theme.text.secondary,
      // Ink does the selecting (ON-SET 2): an ink disc with a paper numeral.
      selectedDayBackgroundColor: theme.text.primary,
      selectedDayTextColor: theme.bg,
      // Today is an ink ring with an ink numeral, never amber text.
      todayTextColor: theme.text.primary,
      dayTextColor: theme.text.primary,
      textDisabledColor: theme.text.tertiary,
      dotColor: theme.text.primary,
      selectedDotColor: theme.bg,
      arrowColor: theme.text.primary,
      disabledArrowColor: theme.text.tertiary,
      monthTextColor: theme.text.primary,
      indicatorColor: theme.text.secondary,
      textDayFontFamily: theme.fontFamily,
      textMonthFontFamily: theme.fontFamily,
      textDayHeaderFontFamily: theme.fontFamily,
      textDayFontSize: day.size,
      textMonthFontSize: typography.scale.headline.size,
      textDayHeaderFontSize: typography.scale.footnote.size,
      textDayFontWeight: '500' as const,
      textMonthFontWeight: '600' as const,
      textDayHeaderFontWeight: '500' as const,
      // Style overrides — react-native-calendars' direct style escape hatches.
      // `lineHeight` snug to the glyph keeps the numeral centred in its disc.
      'stylesheet.day.basic': {
        base: {
          width: 36,
          height: 36,
          alignItems: 'center',
          justifyContent: 'center',
        },
        today: { ...todayRing, borderRadius: 18 },
        selected: { backgroundColor: theme.text.primary, borderRadius: 18 },
        todayText,
        text: {
          marginTop: 0,
          fontSize: day.size,
          lineHeight: day.lineHeight,
          fontFamily: theme.fontFamily,
          fontWeight: '500',
          color: theme.text.primary,
          backgroundColor: 'transparent',
          textAlign: 'center',
        },
      },
      'stylesheet.day.period': {
        today: { ...todayRing, borderRadius: 17 },
        todayText,
      },
    };
  }, [theme]);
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
// ON-SET 2: the picked year is an ink pill, the current month an ink outline
// (ink does the selecting; amber is for the one primary action).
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
  const { t, i18n } = useTranslation();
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
        borderWidth: StyleSheet.hairlineWidth,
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
                  minHeight: MIN_TOUCH_TARGET,
                  justifyContent: 'center',
                  paddingHorizontal: space[4],
                  borderRadius: radius.pill,
                  backgroundColor: selected ? theme.text.primary : theme.chip,
                }}
              >
                <Text
                  variant="label"
                  tabular
                  compact
                  style={{ color: selected ? theme.bg : theme.text.primary }}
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
                  minHeight: MIN_TOUCH_TARGET,
                  justifyContent: 'center',
                  alignItems: 'center',
                  borderRadius: radius.md,
                  borderWidth: isCurrent ? 1.5 : 0,
                  borderColor: theme.text.primary,
                  backgroundColor: isCurrent ? 'transparent' : theme.chip,
                }}
              >
                <Text
                  variant="label"
                  weight={isCurrent ? '600' : '500'}
                  tone={disabled ? 'tertiary' : 'primary'}
                  style={{ textAlign: 'center' }}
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
        <HeaderTextButton label={t('common.cancel')} onPress={onCancel} />
      </View>
    </View>
  );
}

// =============================================================================
// CalendarArrow — the month stepper arrows of react-native-calendars.
// -----------------------------------------------------------------------------
// The library mirrors its own arrow images only when I18nManager.isRTL, which
// now stays false (direction is driven from JS). Its header row follows the
// layout direction, so 'left' — previous month — sits on the start edge and
// points toward it: "<" in English, ">" in Arabic.
// =============================================================================
const CALENDAR_ARROW_WIDTH = 10;
const CALENDAR_ARROW_HEIGHT = 18;

export function CalendarArrow({ side }: { side: 'left' | 'right' }) {
  const theme = useTheme();
  const isRtl = useIsRtl();
  const pointsLeft = (side === 'left') !== isRtl;
  return (
    <Svg
      width={CALENDAR_ARROW_WIDTH}
      height={CALENDAR_ARROW_HEIGHT}
      viewBox={`0 0 ${CALENDAR_ARROW_WIDTH} ${CALENDAR_ARROW_HEIGHT}`}
    >
      <Path
        d={pointsLeft ? 'M9 1L1 9l8 8' : 'M1 1l8 8-8 8'}
        stroke={theme.text.primary}
        strokeWidth={2}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** `renderArrow` for every react-native-calendars Calendar in the app. */
export function renderCalendarArrow(side: 'left' | 'right') {
  return <CalendarArrow side={side} />;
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
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[1],
        minHeight: MIN_TOUCH_TARGET,
        paddingHorizontal: space[3],
        borderRadius: radius.pill,
        backgroundColor: pressed ? theme.pressedFill : 'transparent',
      })}
    >
      <Text variant="headline">{label}</Text>
      {/* Drawn chevron (not the ▾ character) in secondary ink. */}
      <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
        <Path
          d="M6 9l6 6 6-6"
          stroke={theme.text.secondary}
          strokeWidth={2.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </Pressable>
  );
}

// =============================================================================
// DateField — single date.
// =============================================================================
export interface DateFieldProps {
  label?: string;
  /** Spoken name (and sheet title) when the visible label is a section heading. */
  accessibilityLabel?: string;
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
  /**
   * Lets a sibling control open the picker — a "Pick a date" chip beside
   * quick picks. Filled in while the field is mounted.
   */
  pickerRef?: RefObject<DateFieldHandle | null>;
}

export interface DateFieldHandle {
  /** Opens the calendar sheet, exactly as tapping the field does. */
  open: () => void;
}

export function DateField({
  label,
  accessibilityLabel,
  helper,
  error,
  placeholder,
  value,
  onChange,
  maxDate,
  minDate,
  disabled,
  testID,
  pickerRef,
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
        selectedColor: theme.text.primary,
        selectedTextColor: theme.bg,
      },
    };
  }, [draft, theme.text.primary, theme.bg]);

  const onConfirm = () => {
    if (!draft) return;
    onChange(ymdToIso(draft));
    setOpen(false);
  };

  const openPicker = () => {
    if (disabled) return;
    setDraft(isoToYmd(value));
    setCurrent(initialVisibleYmd(value, minDate, maxDate));
    setJumperOpen(false);
    setOpen(true);
  };
  useImperativeHandle(pickerRef, () => ({ open: openPicker }));

  return (
    <>
      <Trigger
        label={label}
        accessibilityLabel={accessibilityLabel}
        helper={helper}
        error={error}
        placeholder={placeholder ?? t('common.pickDate', { defaultValue: 'Pick a date' })}
        value={display}
        disabled={disabled}
        testID={testID}
        onPress={openPicker}
      />
      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title={label ?? accessibilityLabel ?? t('common.pickDate', { defaultValue: 'Pick a date' })}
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
            renderArrow={renderCalendarArrow}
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
  /** Spoken name (and sheet title) when the visible label is a section heading. */
  accessibilityLabel?: string;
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
  accessibilityLabel,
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

  // Build the "period" markedDates object: ink ends, chip-grey days between
  // (ink does the selecting; the grey run reads as "and every day between").
  // RN-calendars draws connected pills when adjacent days share the `color`
  // value with startingDay/endingDay flags on the boundaries.
  const markedDates = useMemo(() => {
    if (!draftStart) return {};
    const end = { color: theme.text.primary, textColor: theme.bg };
    const between = { color: theme.chip, textColor: theme.text.primary };
    const out: Record<string, object> = {};
    const single = () => {
      out[draftStart] = { startingDay: true, endingDay: true, ...end };
      return out;
    };
    if (!draftEnd) return single();
    const startD = ymdToDate(draftStart);
    const endD = ymdToDate(draftEnd);
    // Reversed — paint just the new start.
    if (endD.getTime() < startD.getTime()) return single();
    const cursor = new Date(startD);
    while (cursor.getTime() <= endD.getTime()) {
      const ymd = dateToYmd(cursor);
      const isStart = ymd === draftStart;
      const isEnd = ymd === draftEnd;
      out[ymd] = {
        startingDay: isStart,
        endingDay: isEnd,
        ...(isStart || isEnd ? end : between),
      };
      cursor.setDate(cursor.getDate() + 1);
    }
    return out;
  }, [draftStart, draftEnd, theme.text.primary, theme.bg, theme.chip]);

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
        accessibilityLabel={accessibilityLabel}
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
        title={label ?? accessibilityLabel ?? t('common.pickRange', { defaultValue: 'Pick a date range' })}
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
              renderArrow={renderCalendarArrow}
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
              variant="footnote"
              tone="secondary"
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
