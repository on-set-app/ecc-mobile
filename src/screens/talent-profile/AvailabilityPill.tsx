import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { DateField, FormSheet, Text, useConfirmSheet } from '@/src/design/components';
import { ChevronDownGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import { toLocaleChoice } from '@/src/i18n/direction';
import {
  availabilityTone,
  type AvailabilityChoice,
  type AvailabilityTone,
  type ProfileAvailability,
} from '@/src/lib/profile-view-model';
import { CALENDAR_DAY_LENGTH } from '@/src/shared/constants/schedule';
import { busyUntilWindow, isBusyUntilDay } from '@/src/shared/dto/talent';
import { AvailabilityStatuses } from '@/src/shared/enums';

import { availabilityLabel } from './profile-words';

// =============================================================================
// AvailabilityPill — the work status under the name (ProfileOverview and
// ProducerHero boards): "Open to work" (green, the one confirmed state),
// "Busy until 15 Jan" (amber-soft), "Not looking" (neutral). A solid pill
// inside the page, never glass.
//   owner     tappable: the menu sheet (Open to work / Busy until… / Not
//             looking); "Busy until…" asks for the day first (today to a
//             year from now). The screen writes the choice (optimistic).
//   producer  read-only (and the preview).
// =============================================================================

const DOT_SIZE = 8;
const PILL_MIN_HEIGHT = 36;
// Vertical room so large text grows the pill instead of clipping.
const PILL_PADDING_VERTICAL = space[1] + 2;
const CHEVRON_SIZE = 16;

function toneColors(
  theme: ReturnType<typeof useTheme>,
  tone: AvailabilityTone,
): { bg: string; ink: string; dot: string } {
  switch (tone) {
    case 'success':
      return { bg: theme.successSoft, ink: theme.successInk, dot: theme.success };
    case 'warning':
      return { bg: theme.warningSoft, ink: theme.warningInk, dot: theme.warning };
    default:
      return { bg: theme.chip, ink: theme.text.primary, dot: theme.text.secondary };
  }
}

/** A calendar day as the local-midnight Date the calendar compares with. */
function dayToDate(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
}

interface Props {
  readonly availability: ProfileAvailability;
  /** Owner: writes the choice. Absent: read-only. */
  readonly onChange?: (choice: AvailabilityChoice) => void;
}

export function AvailabilityPill({ availability, onChange }: Props) {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const theme = useTheme(lang);
  const confirmSheet = useConfirmSheet();
  const [busyOpen, setBusyOpen] = useState(false);
  const [busyDraft, setBusyDraft] = useState<string | null>(null);
  const label = availabilityLabel(t, availability, lang);
  const colors = toneColors(theme, availabilityTone(availability.status));

  const content = (
    <>
      <View style={{ width: DOT_SIZE, height: DOT_SIZE, borderRadius: DOT_SIZE / 2, backgroundColor: colors.dot }} />
      <Text variant="subhead" weight="600" style={{ color: colors.ink }}>
        {label}
      </Text>
      {onChange ? <ChevronDownGlyph size={CHEVRON_SIZE} color={colors.ink} /> : null}
    </>
  );
  const pillStyle = {
    minHeight: PILL_MIN_HEIGHT,
    paddingVertical: PILL_PADDING_VERTICAL,
    paddingHorizontal: space[3],
    borderRadius: radius.pill,
    backgroundColor: colors.bg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1] + 2,
  } as const;

  if (!onChange) {
    return (
      <View accessible accessibilityLabel={t('profile.availability.a11y', { status: label })} style={pillStyle}>
        {content}
      </View>
    );
  }

  const openBusy = () => {
    setBusyDraft(availability.busyUntil);
    setBusyOpen(true);
  };
  const openMenu = () =>
    confirmSheet.show({
      presentation: 'menu',
      title: t('profile.availability.menuTitle'),
      actions: [
        {
          label: t('profile.availability.status.OPEN'),
          selected: availability.status === AvailabilityStatuses.OPEN,
          onPress: () => onChange({ status: AvailabilityStatuses.OPEN }),
        },
        {
          label: t('profile.availability.busyChoice'),
          selected: availability.status === AvailabilityStatuses.BUSY,
          onPress: openBusy,
        },
        {
          label: t('profile.availability.status.NOT_LOOKING'),
          selected: availability.status === AvailabilityStatuses.NOT_LOOKING,
          onPress: () => onChange({ status: AvailabilityStatuses.NOT_LOOKING }),
        },
      ],
      cancelLabel: t('common.cancel'),
    });

  const window = busyUntilWindow();
  const busyDraftValid = busyDraft !== null && isBusyUntilDay(busyDraft);
  const saveBusy = () => {
    if (busyDraft === null || !isBusyUntilDay(busyDraft)) return;
    setBusyOpen(false);
    onChange({ status: AvailabilityStatuses.BUSY, busyUntil: busyDraft });
  };

  return (
    <>
      <Pressable
        onPress={openMenu}
        accessibilityRole="button"
        accessibilityLabel={t('profile.availability.a11y', { status: label })}
        accessibilityHint={t('profile.availability.changeHint')}
        hitSlop={(MIN_TOUCH_TARGET - PILL_MIN_HEIGHT) / 2}
        style={({ pressed }) => [pillStyle, { opacity: pressed ? 0.7 : 1 }]}
      >
        {content}
      </Pressable>
      <FormSheet
        visible={busyOpen}
        title={t('profile.availability.busyTitle')}
        onCancel={() => setBusyOpen(false)}
        verb={{ label: t('profile.saveShort'), onPress: saveBusy, disabled: !busyDraftValid }}
      >
        <DateField
          label={t('profile.availability.busyUntilLabel')}
          helper={t('profile.availability.busyUntilHelper')}
          value={busyDraft ? `${busyDraft}T00:00:00.000Z` : null}
          onChange={(iso) => setBusyDraft(iso.slice(0, CALENDAR_DAY_LENGTH))}
          minDate={dayToDate(window.min)}
          maxDate={dayToDate(window.max)}
        />
      </FormSheet>
    </>
  );
}
