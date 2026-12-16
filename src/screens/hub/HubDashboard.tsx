import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { Button, ListGroup, ListRow, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import { isolate } from '@/src/lib/bidi';
import { formatDateRange, formatDay } from '@/src/lib/date-format';
import { tapeIsOverdue } from '@/src/lib/talent-home';
import { bookingDates, bookingFee, bookingPlace } from '@/src/screens/booking/booking-facts';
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
// Offer banner, and the other offers under it
// ---------------------------------------------------------------------------

/** "Role", "Project · Producer", "dates · fee · place": what the old ticket said. */
function useOfferFacts() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language.startsWith('ar') ? 'ar' : 'en';
  return (offer: BookingView) => ({
    title: offer.role?.title ?? t('home.offers.fallbackTitle'),
    context: [offer.role?.projectTitle, offer.producer?.companyName]
      .filter((part): part is string => Boolean(part))
      .map(isolate)
      .join(' · '),
    terms: [bookingDates(offer, lang, t), bookingFee(offer, lang, t), bookingPlace(offer, lang)]
      .filter((part): part is string => Boolean(part))
      .map(isolate)
      .join(' · '),
  });
}

/**
 * Offers waiting for the talent's answer. The one that has waited longest
 * gets the amber-tinted banner with its role, project, producer, dates, fee
 * and place, and the screen's one primary button. Talent have no Bookings
 * tab, so every other offer is listed under it, each opening its own offer.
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
  const factsOf = useOfferFacts();
  const [first, ...others] = offers;
  if (!first) return null;
  const facts = factsOf(first);

  return (
    <View style={{ gap: space[3] }}>
      <View
        accessibilityRole="summary"
        style={{
          backgroundColor: theme.accentSoft,
          borderRadius: radius.lg,
          padding: space[4],
          gap: space[3],
        }}
      >
        <View style={{ gap: space[1] }}>
          <Text variant="footnote" weight="600" tone="accent" accessibilityRole="header">
            {t('home.offers.title', { count: offers.length })}
          </Text>
          <Text variant="headline" uiDirection numberOfLines={2}>
            {facts.title}
          </Text>
          {facts.context ? (
            <Text variant="subhead" tone="secondary" numberOfLines={2}>
              {facts.context}
            </Text>
          ) : null}
          {facts.terms ? (
            <Text variant="subhead" weight="600" tabular numberOfLines={3}>
              {facts.terms}
            </Text>
          ) : null}
        </View>
        <Button
          label={t('home.offers.cta')}
          variant="primary"
          size="md"
          fullWidth
          accessibilityHint={t('home.offers.openHint')}
          onPress={() => onPress(first.id)}
        />
      </View>
      {others.length > 0 ? (
        <ListGroup header={t('home.offers.othersTitle')}>
          {others.map((offer) => {
            const f = factsOf(offer);
            return (
              <ListRow
                key={offer.id}
                title={f.title}
                subtitle={[f.context, f.terms].filter(Boolean).join('\n')}
                accessibilityHint={t('home.offers.openHint')}
                onPress={() => onPress(offer.id)}
              />
            );
          })}
        </ListGroup>
      ) : null}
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
          // As the old Next shoot card: "Today"/"Tomorrow" when it starts
          // within 48 hours, else the shoot's whole range, so a multi-day
          // shoot already under way still shows its dates.
          value={
            nearWhen(shoot.shootStart) ?? formatDateRange(shoot.shootStart, shoot.shootEnd, lang)
          }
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
          // Overdue says so (the Tapes list's own word), with the date.
          value={
            tapeIsOverdue(tape)
              ? `${t('tape.overdue')} · ${formatDay(tape.dueAt, lang)}`
              : (nearWhen(tape.dueAt) ?? formatDay(tape.dueAt, lang))
          }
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
