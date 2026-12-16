import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { Button, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import { isolate } from '@/src/lib/bidi';
import { formatDateRange, formatDay } from '@/src/lib/date-format';
import type { BookingView } from '@/src/shared/dto/booking';
import type { HubNextShoot } from '@/src/shared/dto/hub';
import type { TapeRequestView } from '@/src/shared/dto/tape-request';

import { useNearWhen } from './HubCards';

// =============================================================================
// Today's dashboard pieces, round 4 (design canvas "Talent Home B, picked,
// no media"): the offer banner, then two small cards side by side (next
// shoot, tape due), then text-first role cards (RoleCard). Each piece renders
// only when its data exists; nothing here invents a value the API does not
// send (no call time on the next shoot, for instance).
// =============================================================================

const SMALL_ICON = 16;
const SMALL_ICON_STROKE = 1.75;

// ---------------------------------------------------------------------------
// Offer banner
// ---------------------------------------------------------------------------

/**
 * Offers waiting for the talent's answer: one amber-tinted banner with the
 * one primary button. With several offers the title says how many and the
 * button opens the one that has waited longest (the first).
 */
export function OfferBanner({
  offers,
  onPress,
}: {
  offers: readonly BookingView[];
  onPress: (bookingId: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language.startsWith('ar') ? 'ar' : 'en';
  const theme = useTheme(lang);
  const first = offers[0];
  if (!first) return null;

  const role = first.role;
  const when = role?.shootStart ? formatDateRange(role.shootStart, role.shootEnd, lang) : null;
  const detail = [role ? isolate(role.projectTitle) : null, when].filter(Boolean).join(' · ');

  return (
    <View
      accessibilityRole="summary"
      style={{
        backgroundColor: theme.accentSoft,
        borderRadius: radius.lg,
        padding: space[4],
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
      }}
    >
      <View style={{ flex: 1, gap: space[1] }}>
        <Text variant="headline" accessibilityRole="header">
          {t('home.offers.title', { count: offers.length })}
        </Text>
        {detail ? (
          <Text variant="footnote" tone="accent" numberOfLines={2}>
            {detail}
          </Text>
        ) : null}
      </View>
      <Button
        label={t('home.offers.cta')}
        variant="primary"
        size="sm"
        accessibilityHint={t('home.offers.openHint')}
        onPress={() => onPress(first.id)}
      />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Small cards: next shoot, tape due
// ---------------------------------------------------------------------------

function SmallCard({
  label,
  icon,
  value,
  detail,
  onPress,
}: {
  label: string;
  icon: 'calendar' | 'tape';
  value: string;
  detail: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}, ${detail}`}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: MIN_TOUCH_TARGET,
        backgroundColor: pressed ? theme.pressedFill : theme.surface,
        borderRadius: radius.lg,
        padding: space[4],
        gap: space[1],
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] + 2 }}>
        <SmallGlyph kind={icon} color={theme.text.secondary} />
        <Text variant="footnote" tone="secondary" numberOfLines={1} style={{ flexShrink: 1 }}>
          {label}
        </Text>
      </View>
      <Text variant="title3" tabular numberOfLines={2}>
        {value}
      </Text>
      <Text variant="footnote" tone="secondary" numberOfLines={2}>
        {detail}
      </Text>
    </Pressable>
  );
}

function SmallGlyph({ kind, color }: { kind: 'calendar' | 'tape'; color: string }) {
  const stroke = {
    stroke: color,
    strokeWidth: SMALL_ICON_STROKE,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };
  return (
    <Svg width={SMALL_ICON} height={SMALL_ICON} viewBox="0 0 24 24" fill="none">
      {kind === 'calendar' ? (
        <>
          <Rect x={3} y={5} width={18} height={16} rx={3} {...stroke} />
          <Path d="M3 10h18M8 3v4M16 3v4" {...stroke} />
        </>
      ) : (
        <>
          <Rect x={3} y={6} width={13} height={12} rx={2} {...stroke} />
          <Path d="M16 10l5-3v10l-5-3z" {...stroke} />
        </>
      )}
    </Svg>
  );
}

/** The two small cards in a row. Either may be absent; one fills its half. */
export function HubSmallCards({
  shoot,
  tape,
  onOpenShoot,
  onOpenTape,
}: {
  shoot: HubNextShoot | null;
  tape: TapeRequestView | null;
  onOpenShoot: (bookingId: string) => void;
  onOpenTape: (tape: TapeRequestView) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language.startsWith('ar') ? 'ar' : 'en';
  const nearWhen = useNearWhen();
  if (!shoot && !tape) return null;

  return (
    <View style={{ flexDirection: 'row', gap: space[3] }}>
      {shoot ? (
        <SmallCard
          label={t('home.shoot.label')}
          icon="calendar"
          value={nearWhen(shoot.shootStart) ?? formatDay(shoot.shootStart, lang)}
          // The address shows only when the server sends it (an accepted
          // booking with the address filled in); otherwise the city.
          detail={[isolate(shoot.roleTitle), shoot.addressLine ?? shoot.city].join(' · ')}
          onPress={() => onOpenShoot(shoot.bookingId)}
        />
      ) : (
        <View style={{ flex: 1 }} />
      )}
      {tape && tape.dueAt ? (
        <SmallCard
          label={t('home.tapeDue.label')}
          icon="tape"
          value={nearWhen(tape.dueAt) ?? formatDay(tape.dueAt, lang)}
          detail={
            tape.role
              ? `${isolate(tape.role.title)} · ${isolate(tape.role.projectTitle)}`
              : t('home.counter.tapesRequested')
          }
          onPress={() => onOpenTape(tape)}
        />
      ) : (
        <View style={{ flex: 1 }} />
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Roles for you: the section header
// ---------------------------------------------------------------------------

export function RolesForYouHeader({ onSeeAll }: { onSeeAll: () => void }) {
  const { t } = useTranslation();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: space[3],
        paddingTop: space[2],
      }}
    >
      <Text variant="headline" accessibilityRole="header" style={{ flexShrink: 1 }}>
        {t('home.roles.title')}
      </Text>
      <Pressable
        onPress={onSeeAll}
        accessibilityRole="link"
        accessibilityLabel={t('home.roles.seeAllA11y')}
        hitSlop={{ top: space[2], bottom: space[2] }}
        style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', paddingStart: space[3] }}
      >
        <Text variant="subhead" weight="500" tone="accent">
          {t('home.roles.seeAll')}
        </Text>
      </Pressable>
    </View>
  );
}
