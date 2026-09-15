import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Button, DrillInIcon, Stack, Surface, Tag, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import {
  daysBetween,
  formatDayRange,
  toCalendarDay,
} from '@/src/lib/calendar-days';
import type {
  HubInvitation,
  HubNextDeadline,
  HubNextShoot,
} from '@/src/shared/dto/hub';

import { ConflictChip } from '../schedule/ConflictChip';

// =============================================================================
// The Hub's cards (ON-SET Phase 8).
// -----------------------------------------------------------------------------
// One file because they are four variations on the same card: a heading, two
// lines of context, and one place to go. Splitting them across four files
// would spread that shape thin enough to drift.
//
// Every card here has a designed empty state living beside it, not a blank
// panel — the Hub is the first screen a new talent sees, so "nothing yet" is
// a first-run experience, not an error path.
// =============================================================================

const DAYS_UNTIL_SOON = 3;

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
 * "Tomorrow" / "In 4 days" / "In 3 weeks". Relative, because the question a
 * talent asks their home screen is "how soon", not "what date" — the date is
 * on the card below it either way.
 */
function useCountdown(): (iso: string, now?: Date) => string {
  const { t } = useTranslation();
  return (iso, now = new Date()) => {
    const days = daysUntil(iso, now);
    if (days < 0) return t('home.when.past');
    if (days === 0) return t('home.when.today');
    if (days === 1) return t('home.when.tomorrow');
    return t('home.when.inDays', { count: days });
  };
}

// ---------------------------------------------------------------------------
// Next shoot
// ---------------------------------------------------------------------------

export function NextShootCard({
  shoot,
  onPress,
  onFindWork,
}: {
  shoot: HubNextShoot | null;
  onPress: (bookingId: string) => void;
  onFindWork: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language.startsWith('ar') ? 'ar' : 'en';
  const countdown = useCountdown();

  if (!shoot) {
    return (
      <Surface padding={5} radiusKey="lg">
        <Stack gap={2}>
          <Text variant="h3">{t('home.shoot.emptyTitle')}</Text>
          <Text variant="bodySm" tone="tertiary">
            {t('home.shoot.emptyBody')}
          </Text>
          <Button
            label={t('home.shoot.emptyCta')}
            variant="secondary"
            size="md"
            onPress={onFindWork}
          />
        </Stack>
      </Surface>
    );
  }

  const start = toCalendarDay(new Date(shoot.shootStart));
  const end = shoot.shootEnd ? toCalendarDay(new Date(shoot.shootEnd)) : start;
  const soon = daysUntil(shoot.shootStart, new Date()) <= DAYS_UNTIL_SOON;

  return (
    <Pressable onPress={() => onPress(shoot.bookingId)} hitSlop={4}>
      <Surface padding={5} radiusKey="lg">
        <Stack gap={2}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: space[2],
            }}
          >
            <Text variant="label" tone="tertiary">
              {t('home.shoot.label')}
            </Text>
            <Tag
              label={countdown(shoot.shootStart)}
              tone={soon ? 'accent' : 'neutral'}
              size="sm"
            />
          </View>

          <Text variant="h2">{shoot.roleTitle}</Text>
          <Text variant="bodySm" tone="secondary">
            {shoot.projectTitle} · {shoot.producerName}
          </Text>
          <Text variant="bodySm" tone="tertiary">
            {formatDayRange(start, end, lang)} · {shoot.city}
          </Text>

          {/* The address appears only once this booking is the talent's own
              accepted job — the server decides that, and a null here is
              deliberately ambiguous between "not yours yet" and "not filled
              in". The UI must not render the difference. */}
          {shoot.addressLine ? (
            <Text variant="bodySm" tone="secondary">
              {shoot.addressLine}
            </Text>
          ) : null}
        </Stack>
      </Surface>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Next deadline
// ---------------------------------------------------------------------------

export function DeadlineCard({
  deadline,
  savedCount,
  onPress,
  onBrowse,
  onViewSaved,
}: {
  deadline: HubNextDeadline | null;
  /** How many calls the talent has saved, from the same HubView. */
  savedCount: number;
  onPress: (roleId: string) => void;
  onBrowse: () => void;
  onViewSaved: () => void;
}) {
  const { t } = useTranslation();
  const countdown = useCountdown();

  if (!deadline) {
    // Q2.8 (T-24): "Nothing saved yet" directly above a tile reading "1 Saved
    // calls" was the app arguing with itself. There IS something saved — it
    // just has no deadline left to count down to (the call closed, or its
    // dates are already past). Say that, and point at the saved list rather
    // than at search.
    const hasSaved = savedCount > 0;
    return (
      <Surface padding={4} radiusKey="md" variant="outlined">
        <Stack gap={2}>
          <Text variant="h3">
            {hasSaved ? t('home.deadline.noneUpcomingTitle') : t('home.deadline.emptyTitle')}
          </Text>
          <Text variant="bodySm" tone="tertiary">
            {hasSaved ? t('home.deadline.noneUpcomingBody') : t('home.deadline.emptyBody')}
          </Text>
          <Button
            label={
              hasSaved ? t('home.deadline.noneUpcomingCta') : t('home.deadline.emptyCta')
            }
            variant="secondary"
            size="md"
            onPress={hasSaved ? onViewSaved : onBrowse}
          />
        </Stack>
      </Surface>
    );
  }

  const days = daysUntil(deadline.applyDeadline, new Date());

  return (
    <Pressable onPress={() => onPress(deadline.roleId)} hitSlop={4}>
      <Surface padding={4} radiusKey="md" variant="outlined">
        <Stack gap={2}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: space[2],
            }}
          >
            <Text variant="label" tone="tertiary">
              {t('home.deadline.label')}
            </Text>
            <Tag
              label={countdown(deadline.applyDeadline)}
              tone={days <= 1 ? 'warning' : 'neutral'}
              size="sm"
            />
          </View>
          <Text variant="h3">{deadline.roleTitle}</Text>
          <Text variant="bodySm" tone="tertiary">
            {deadline.projectTitle}
          </Text>
        </Stack>
      </Surface>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Invitations
// ---------------------------------------------------------------------------

export function InvitationCard({
  invitation,
  onPress,
}: {
  invitation: HubInvitation;
  onPress: (invitation: HubInvitation) => void;
}) {
  return (
    <Pressable onPress={() => onPress(invitation)} hitSlop={4}>
      <Surface padding={4} radiusKey="md" variant="outlined">
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space[3],
          }}
        >
          <Stack gap={1} style={{ flex: 1 }}>
            <Text variant="h3">{invitation.roleTitle}</Text>
            <Text variant="bodySm" tone="tertiary">
              {invitation.projectTitle} · {invitation.producerName}
            </Text>
            {/* The conflict rides along with the invitation rather than being
                fetched per card: an invitation the talent cannot honour is
                exactly what they should learn before tapping in. */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[1] }}>
              <ConflictChip conflict={invitation.conflict} />
            </View>
          </Stack>
          <DrillInIcon direction="forward" size={24} />
        </View>
      </Surface>
    </Pressable>
  );
}

export function InvitationsEmpty({ onBrowse }: { onBrowse: () => void }) {
  const { t } = useTranslation();
  return (
    <Surface padding={4} radiusKey="md" variant="outlined">
      <Stack gap={2}>
        <Text variant="h3">{t('home.invites.emptyTitle')}</Text>
        <Text variant="bodySm" tone="tertiary">
          {t('home.invites.emptyBody')}
        </Text>
        <Button
          label={t('home.invites.emptyCta')}
          variant="secondary"
          size="md"
          onPress={onBrowse}
        />
      </Stack>
    </Surface>
  );
}

// ---------------------------------------------------------------------------
// Counters
// ---------------------------------------------------------------------------

export interface CounterTile {
  key: string;
  label: string;
  value: number;
  /** Absent for a tile that is a statistic rather than a destination. */
  onPress?: () => void;
}

/**
 * Four tiles, two per row. Each one that can be opened is opened by tapping
 * it — a number with nowhere to go is decoration. `completedThisMonth` has
 * no surface of its own and is deliberately inert rather than linked to a
 * screen that does not answer the question the number asks.
 */
export function CounterGrid({ tiles }: { tiles: CounterTile[] }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: space[3],
      }}
    >
      {tiles.map((tile) => {
        const body = (
          <Surface padding={4} radiusKey="md" variant="outlined">
            <Stack gap={1}>
              <Text variant="displayLg">{String(tile.value)}</Text>
              <Text variant="bodySm" tone="tertiary">
                {tile.label}
              </Text>
            </Stack>
          </Surface>
        );
        // A grow-from-45% basis rather than a fixed width: Arabic labels
        // wrap differently, and a hard width clips them on small screens.
        return (
          <View key={tile.key} style={{ flexGrow: 1, flexBasis: '45%' }}>
            {tile.onPress ? (
              <Pressable onPress={tile.onPress} hitSlop={4}>
                {body}
              </Pressable>
            ) : (
              body
            )}
          </View>
        );
      })}
    </View>
  );
}
