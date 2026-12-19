import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Button, ListGroup, ListRow, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, size, space } from '@/src/design/tokens';
import type { OfferCardModel, RoleRow, UpNextRow } from '@/src/lib/talent-home';

// =============================================================================
// Talent Today's sections (simplification step 5, mockup "TalentToday").
// -----------------------------------------------------------------------------
// The offer card, the "Up next" card and "Roles for you". What they say and
// in which order is decided in src/lib/talent-home.ts; these only draw it.
// Everything is solid content on the paper ground: no glass on the card, the
// rows or the amber button (glass is for floating chrome only).
// =============================================================================

const SKELETON_HEADER_WIDTH = '30%';
const SKELETON_HEADER_HEIGHT = 24;
const SKELETON_ROWS = 2;

function SectionHeader({ title, trailing }: { title: string; trailing?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
      <Text variant="title3" accessibilityRole="header" style={{ flex: 1 }}>
        {title}
      </Text>
      {trailing}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Offer card
// ---------------------------------------------------------------------------

/**
 * The offer waiting longest for the talent's answer, with the screen's one
 * primary (amber) button. Other offers sit behind "N more offers", which
 * lists them in place: talent have no Bookings tab to send them to.
 */
export function OfferCard({
  offer,
  onOpen,
}: {
  offer: OfferCardModel;
  onOpen: (bookingId: string) => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [showOthers, setShowOthers] = useState(false);

  return (
    <View style={{ gap: space[3] }}>
      <View
        style={{
          backgroundColor: theme.surface,
          borderRadius: radius.lg,
          padding: space[4],
          gap: space[3],
        }}
      >
        <View
          accessible
          accessibilityLabel={[offer.label, offer.title, offer.terms].filter(Boolean).join(', ')}
          style={{ gap: space[1] }}
        >
          <Text variant="footnote" weight="600" tone="accent">
            {offer.label}
          </Text>
          <Text variant="headline" numberOfLines={2}>
            {offer.title}
          </Text>
          {offer.terms ? (
            <Text variant="subhead" tone="secondary" tabular numberOfLines={2}>
              {offer.terms}
            </Text>
          ) : null}
        </View>
        <Button
          label={t('home.offers.cta')}
          variant="primary"
          size="md"
          fullWidth
          accessibilityHint={t('home.offers.openHint')}
          onPress={() => onOpen(offer.bookingId)}
        />
        {offer.others.length > 0 ? (
          // One control that stays put ("2 more offers" / "Show less"), so
          // screen-reader focus is never lost when the list opens or closes.
          <Pressable
            onPress={() => setShowOthers((open) => !open)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showOthers }}
            accessibilityHint={showOthers ? undefined : t('home.offers.moreHint')}
            style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', alignSelf: 'center' }}
          >
            <Text variant="subhead" weight="500" tone="accent">
              {showOthers
                ? t('home.offers.less')
                : t('home.offers.more', { count: offer.others.length })}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {showOthers && offer.others.length > 0 ? (
        <ListGroup>
          {offer.others.map((other) => (
            <ListRow
              key={other.bookingId}
              title={other.title}
              subtitle={other.terms}
              accessibilityHint={t('home.offers.openHint')}
              onPress={() => onOpen(other.bookingId)}
            />
          ))}
        </ListGroup>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Up next
// ---------------------------------------------------------------------------

/** "Up next": one row per thing coming, each with a chevron. */
export function UpNextCard({
  rows,
  onPress,
}: {
  rows: readonly UpNextRow[];
  onPress: (row: UpNextRow) => void;
}) {
  const { t } = useTranslation();
  if (rows.length === 0) return null;
  return (
    <View style={{ gap: space[3] }}>
      <SectionHeader title={t('home.upNext.title')} />
      <ListGroup>
        {rows.map((row) => (
          <ListRow
            key={row.kind}
            title={row.title}
            subtitle={row.subtitle}
            accessibilityHint={row.kind === 'invitations' ? t('home.upNext.invitesHint') : undefined}
            onPress={() => onPress(row)}
          />
        ))}
      </ListGroup>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Roles for you
// ---------------------------------------------------------------------------

export function RolesForYou({
  roles,
  onOpen,
  onSeeAll,
}: {
  roles: readonly RoleRow[];
  onOpen: (roleId: string) => void;
  onSeeAll: () => void;
}) {
  const { t } = useTranslation();
  if (roles.length === 0) return null;
  return (
    <View style={{ gap: space[3] }}>
      <SectionHeader
        title={t('home.roles.title')}
        trailing={
          <Pressable
            onPress={onSeeAll}
            accessibilityRole="link"
            accessibilityLabel={t('home.roles.seeAllA11y')}
            style={{
              minHeight: MIN_TOUCH_TARGET,
              minWidth: MIN_TOUCH_TARGET,
              justifyContent: 'center',
              alignItems: 'flex-end',
            }}
          >
            <Text variant="subhead" weight="500" tone="accent">
              {t('home.roles.seeAll')}
            </Text>
          </Pressable>
        }
      />
      <ListGroup>
        {roles.map((role) => (
          <ListRow
            key={role.roleId}
            title={role.title}
            subtitle={role.subtitle || undefined}
            onPress={() => onOpen(role.roleId)}
          />
        ))}
      </ListGroup>
    </View>
  );
}

// ---------------------------------------------------------------------------
// A read that failed while the rest of Today loaded
// ---------------------------------------------------------------------------

/** One line saying what didn't load, and Retry. Plain content, no box. */
export function RetryLine({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={{ gap: space[3], alignItems: 'center', paddingVertical: space[2] }}>
      {message ? (
        <Text variant="callout" tone="secondary" align="center">
          {message}
        </Text>
      ) : null}
      <Button label={t('common.retry')} variant="secondary" size="md" onPress={onRetry} />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------

/** Placeholders in the shape of Today's first section and the Up next rows. */
export function TodaySkeleton() {
  const { t } = useTranslation();
  const theme = useTheme();
  const block = { backgroundColor: theme.chip, borderRadius: radius.lg } as const;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('common.loading')}
      style={{ gap: space[6] }}
    >
      {/* Row height: the first section may be a card or a row list, and a
          row-high block keeps the layout from jumping either way. */}
      <View style={[block, { height: size.row }]} />
      <View style={{ gap: space[3] }}>
        <View
          style={{
            backgroundColor: theme.chip,
            borderRadius: radius.sm,
            width: SKELETON_HEADER_WIDTH,
            height: SKELETON_HEADER_HEIGHT,
          }}
        />
        <View style={[block, { height: size.row * SKELETON_ROWS + space[6] }]} />
      </View>
    </View>
  );
}
