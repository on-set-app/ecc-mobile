import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Button, Chip, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { color, radius, space } from '@/src/design/tokens';

// =============================================================================
// MonthField — small self-contained month+year picker bottom sheet.
// -----------------------------------------------------------------------------
// Used by the photo wizard to ask "when was this photo taken?" BEFORE the
// upload starts. Year stepper + 12 month chips; future months are not
// selectable (a photo can't be taken next month). Rises as a bottom sheet —
// the ON-SET language has no centered dialogs. Deliberately NOT built on
// the 936-line DateField — day precision is meaningless here and the modal
// flow (pick photo → ask month → upload) needs an imperative open/close.
//
// The chosen month becomes RegisterMediaInput.capturedAt as the first day
// of that month at 00:00 UTC (see yearMonthToCapturedAt).
// =============================================================================

export interface YearMonth {
  year: number;
  /** 1–12. */
  month: number;
}

const MONTHS_PER_YEAR = 12;
/** How far back the year stepper goes — old portfolio shots are fine. */
const MIN_YEAR_OFFSET = 30;

const MONTH_NAMES: Record<'ar' | 'en', readonly string[]> = {
  // Egyptian Gregorian month names.
  ar: [
    'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
  ],
  en: [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ],
};

/** Is `ym` after the month containing `now`? Future months are unpickable. */
export function isFutureMonth(ym: YearMonth, now: Date = new Date()): boolean {
  const nowYear = now.getUTCFullYear();
  const nowMonth = now.getUTCMonth() + 1;
  return ym.year > nowYear || (ym.year === nowYear && ym.month > nowMonth);
}

/** First day of the chosen month at 00:00 UTC, as an ISO datetime string. */
export function yearMonthToCapturedAt(ym: YearMonth): string {
  return new Date(Date.UTC(ym.year, ym.month - 1, 1)).toISOString();
}

/** Localized "March 2026" label for a chosen month. */
export function formatYearMonth(ym: YearMonth, lang: 'ar' | 'en'): string {
  return `${MONTH_NAMES[lang][ym.month - 1]} ${ym.year}`;
}

export interface MonthFieldProps {
  visible: boolean;
  /** Modal title — the wizard passes t('wizard.photos.capturedQ'). */
  title: string;
  /** Helper under the title — "not the upload date" clarification. */
  helper?: string;
  initial?: YearMonth | null;
  onCancel: () => void;
  onConfirm: (ym: YearMonth) => void;
}

export function MonthField({
  visible,
  title,
  helper,
  initial,
  onCancel,
  onConfirm,
}: MonthFieldProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);

  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const minYear = currentYear - MIN_YEAR_OFFSET;

  const [year, setYear] = useState(initial?.year ?? currentYear);
  const [month, setMonth] = useState<number | null>(initial?.month ?? null);

  const stepYear = (delta: -1 | 1) => {
    const nextYear = Math.min(currentYear, Math.max(minYear, year + delta));
    setYear(nextYear);
    // Keep the selection valid when stepping into the current year.
    if (month !== null && isFutureMonth({ year: nextYear, month }, now)) {
      setMonth(null);
    }
  };

  const confirm = () => {
    if (month === null) return;
    const ym = { year, month };
    if (isFutureMonth(ym, now)) return;
    onConfirm(ym);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        {/* Scrim — tapping outside the sheet dismisses. */}
        <Pressable
          onPress={onCancel}
          style={[StyleSheet.absoluteFill, { backgroundColor: color.scrim.strong }]}
          accessibilityRole="button"
          accessibilityLabel={t('common.cancel')}
        />
        <View
          style={{
            borderTopLeftRadius: radius.lg,
            borderTopRightRadius: radius.lg,
            backgroundColor: theme.surface,
            padding: space[5],
            paddingBottom: Platform.OS === 'ios' ? space[8] : space[5],
            gap: space[4],
          }}
        >
          {/* Grabber */}
          <View style={{ alignItems: 'center' }}>
            <View
              style={{
                width: 36,
                height: 4,
                borderRadius: 2,
                backgroundColor: theme.border,
              }}
            />
          </View>
          <View style={{ gap: space[1] }}>
            <Text variant="h2" tone="primary">
              {title}
            </Text>
            {helper ? (
              <Text variant="bodySm" tone="secondary">
                {helper}
              </Text>
            ) : null}
          </View>

          {/* Year stepper. */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: theme.chip,
              borderRadius: radius.pill,
              paddingHorizontal: space[2],
              paddingVertical: space[1],
            }}
          >
            <StepperArrow
              direction="down"
              disabled={year <= minYear}
              onPress={() => stepYear(-1)}
            />
            <Text variant="h3" tone="primary">
              {year}
            </Text>
            <StepperArrow
              direction="up"
              disabled={year >= currentYear}
              onPress={() => stepYear(1)}
            />
          </View>

          {/* 12 month chips; future months of the current year are disabled. */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
            {Array.from({ length: MONTHS_PER_YEAR }, (_, index) => {
              const m = index + 1;
              const future = isFutureMonth({ year, month: m }, now);
              return (
                <Chip
                  key={m}
                  label={MONTH_NAMES[lang][index]}
                  size="sm"
                  selected={month === m}
                  disabled={future}
                  onPress={() => setMonth(m)}
                />
              );
            })}
          </View>

          <View style={{ gap: space[2] }}>
            <Button
              label={t('common.done')}
              variant="primary"
              size="md"
              fullWidth
              disabled={month === null}
              onPress={confirm}
            />
            <Button
              label={t('common.cancel')}
              variant="ghost"
              size="sm"
              fullWidth
              onPress={onCancel}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

function StepperArrow({
  direction,
  disabled,
  onPress,
}: {
  direction: 'up' | 'down';
  disabled: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  // "up" steps the year forward, "down" backward — rendered as chevrons.
  const d = direction === 'up' ? 'M9 6 L15 12 L9 18' : 'M15 6 L9 12 L15 18';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="button"
      style={{
        width: 36,
        height: 36,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
        <Path
          d={d}
          stroke={disabled ? theme.text.tertiary : theme.text.primary}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </Pressable>
  );
}
