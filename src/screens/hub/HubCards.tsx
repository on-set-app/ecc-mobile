import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { ListGroup, ListRow, Stack, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { daysBetween, toCalendarDay } from '@/src/lib/calendar-days';
import { formatDateRange, formatDay } from '@/src/lib/date-format';
import { hasConflict } from '@/src/lib/conflict';
import type {
  HubInvitation,
  HubNextDeadline,
  HubNextShoot,
} from '@/src/shared/dto/hub';

import { ConflictChip } from '../schedule/ConflictChip';

// =============================================================================
// The Today tab's sections (ON-SET Phase 8, restyled for ON-SET 2 / T-01).
// -----------------------------------------------------------------------------
// One file because they are variations on the same shape: a section header
// and the one place to go. The next shoot is a card (you tap it as a whole);
// everything else is an inset grouped list (DESIGN.md: no card around every
// section, no hero-metric blocks — counts sit trailing on a row).
//
// A section renders only when it has something in it (HIG audit #1): three
// "nothing yet" panels read as noise. When nothing needs the talent, the
// screen says so once (see hub.tsx).
// =============================================================================

/** Relative wording ("Tomorrow") only inside 48 hours; a date otherwise. */
const RELATIVE_DAYS = 1;

/**
 * Days from today to an instant, in platform time. Negative for the past.
 *
 * Both ends go through `toCalendarDay` first: a shoot at 22:00 UTC is the
 * next day in Cairo, and counting hours instead of days would call it
 * "today" for three hours of an evening it is not.
 */
function daysUntil(iso: string, now: Date): number {
  return daysBetween(toCalendarDay(now), toCalendarDay(new Date(iso)));
}

/**
 * "Today" / "Tomorrow" inside 48 hours, otherwise null so the caller shows
 * the real date. Say each thing once: a countdown next to the date is noise.
 */
function useNearWhen(): (iso: string, now?: Date) => string | null {
  const { t } = useTranslation();
  return (iso, now = new Date()) => {
    const days = daysUntil(iso, now);
    if (days === 0) return t('home.when.today');
    if (days === RELATIVE_DAYS) return t('home.when.tomorrow');
    return null;
  };
}

// ---------------------------------------------------------------------------
// Next shoot
// ---------------------------------------------------------------------------

export function NextShootCard({
  shoot,
  onPress,
}: {
  shoot: HubNextShoot;
  onPress: (bookingId: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language.startsWith('ar') ? 'ar' : 'en';
  const theme = useTheme();
  const nearWhen = useNearWhen();

  const when = nearWhen(shoot.shootStart) ?? formatDateRange(shoot.shootStart, shoot.shootEnd, lang);

  return (
    <Stack gap={2}>
      <Text variant="footnote" tone="secondary" accessibilityRole="header" style={{ paddingHorizontal: space[4] }}>
        {t('home.shoot.label')}
      </Text>
      <Pressable
        onPress={() => onPress(shoot.bookingId)}
        accessibilityRole="button"
        style={({ pressed }) => ({
          backgroundColor: pressed ? theme.pressedFill : theme.surface,
          borderRadius: radius.lg,
          padding: space[4],
          gap: space[1],
        })}
      >
        <Text variant="title3" uiDirection>
          {shoot.roleTitle}
        </Text>
        <Text variant="subhead" tone="secondary">
          {shoot.projectTitle} · {shoot.producerName}
        </Text>
        <Text variant="callout" weight="600" tabular>
          {when} · {shoot.city}
        </Text>

        {/* The address appears only once this booking is the talent's own
            accepted job — the server decides that, and a null here is
            deliberately ambiguous between "not yours yet" and "not filled
            in". The UI must not render the difference. */}
        {shoot.addressLine ? (
          <Text variant="subhead" tone="secondary">
            {shoot.addressLine}
          </Text>
        ) : null}
      </Pressable>
    </Stack>
  );
}

// ---------------------------------------------------------------------------
// Next deadline
// ---------------------------------------------------------------------------

export function DeadlineCard({
  deadline,
  onPress,
}: {
  deadline: HubNextDeadline;
  onPress: (roleId: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language.startsWith('ar') ? 'ar' : 'en';
  const nearWhen = useNearWhen();
  const closes = nearWhen(deadline.applyDeadline) ?? formatDay(deadline.applyDeadline, lang);

  return (
    <ListGroup header={t('home.deadline.label')}>
      <ListRow
        title={deadline.roleTitle}
        subtitle={deadline.projectTitle}
        value={closes}
        onPress={() => onPress(deadline.roleId)}
      />
    </ListGroup>
  );
}

// ---------------------------------------------------------------------------
// Invitations
// ---------------------------------------------------------------------------

export function InvitationList({
  invitations,
  onPress,
}: {
  invitations: readonly HubInvitation[];
  onPress: (invitation: HubInvitation) => void;
}) {
  const { t } = useTranslation();

  return (
    <ListGroup header={t('home.invites.title')}>
      {invitations.map((invitation) => (
        <ListRow
          key={invitation.id}
          title={invitation.roleTitle}
          subtitle={`${invitation.projectTitle} · ${invitation.producerName}`}
          onPress={() => onPress(invitation)}
          // The conflict rides along with the invitation rather than being
          // fetched per row: an invitation the talent cannot honour is
          // exactly what they should learn before tapping in. Clear = no tag.
          trailing={
            hasConflict(invitation.conflict) ? (
              <View style={{ maxWidth: '50%' }}>
                <ConflictChip conflict={invitation.conflict} />
              </View>
            ) : undefined
          }
        />
      ))}
    </ListGroup>
  );
}

// ---------------------------------------------------------------------------
// Shortcuts
// ---------------------------------------------------------------------------

/**
 * The calendar, plus requested tapes when there are any. The other counters
 * (applications, saved roles, completed) said again what their own tabs say,
 * so they are gone (say each thing once).
 */
export function HubShortcuts({
  tapesRequested,
  onOpenTapes,
  calendarLabel,
  onOpenCalendar,
}: {
  tapesRequested: number;
  onOpenTapes: () => void;
  calendarLabel: string;
  onOpenCalendar: () => void;
}) {
  const { t } = useTranslation();
  return (
    <ListGroup>
      {tapesRequested > 0 ? (
        <ListRow
          title={t('home.counter.tapesRequested')}
          value={String(tapesRequested)}
          onPress={onOpenTapes}
        />
      ) : null}
      <ListRow title={calendarLabel} onPress={onOpenCalendar} />
    </ListGroup>
  );
}
