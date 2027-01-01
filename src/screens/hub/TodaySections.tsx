import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { IconSymbolName } from '@/components/ui/icon-symbol';
import { Button, CountBadge, ListGroup, ListRow, Section, Surface, Tag, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, size, space } from '@/src/design/tokens';
import { spokenCount } from '@/src/lib/badges';
import { inPairs } from '@/src/lib/role-tile';
import type { OfferCardModel, UpNextRow } from '@/src/lib/talent-home';
import { RoleTile, TileGridRow } from '@/src/screens/search/RoleTile';
import type { DiscoverRoleView } from '@/src/shared/dto/discovery';

// =============================================================================
// Talent Today's sections. What they say and in which order is decided in
// src/lib/talent-home.ts; these only draw it, with the shared parts:
//   the offer — a lone card with the gold status tag, the
//     role, its terms and the screen's one primary, "View offer";
//   Up next — a Section of icon rows, ending with My applications;
//   Roles for you — a Section of role tiles in two columns, "See all".
// =============================================================================

const SKELETON_HEADER_WIDTH = '30%';
const SKELETON_HEADER_HEIGHT = 24;
const SKELETON_ROWS = 2;

const UP_NEXT_ICONS: Record<UpNextRow['kind'], IconSymbolName> = {
  shoot: 'calendar',
  invitations: 'paperplane.fill',
  deadline: 'clock',
  profile: 'camera',
};

// ---------------------------------------------------------------------------
// Offer card
// ---------------------------------------------------------------------------

/**
 * The offer waiting longest for the talent's answer, with the screen's one
 * primary button. Other offers sit behind "N more offers", which lists them
 * in place: talent have no Bookings tab to send them to.
 */
export function OfferCard({
  offer,
  onOpen,
}: {
  offer: OfferCardModel;
  onOpen: (bookingId: string) => void;
}) {
  const { t } = useTranslation();
  const [showOthers, setShowOthers] = useState(false);

  return (
    <View style={{ gap: space[3] }}>
      <Surface padding={4}>
        <View
          accessible
          accessibilityLabel={[offer.label, offer.title, offer.terms].filter(Boolean).join(', ')}
          style={{ gap: space[2], marginBottom: space[4] }}
        >
          <Tag label={offer.label} tone="accent" alignSelf="flex-start" />
          <Text variant="title2" numberOfLines={2} style={{ marginTop: space[1] }}>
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
          <View style={{ alignItems: 'center', marginTop: space[1] }}>
            <Button
              label={
                showOthers
                  ? t('home.offers.less')
                  : t('home.offers.more', { count: offer.others.length })
              }
              variant="ghost"
              size="sm"
              accessibilityState={{ expanded: showOthers }}
              accessibilityHint={showOthers ? undefined : t('home.offers.moreHint')}
              onPress={() => setShowOthers((open) => !open)}
            />
          </View>
        ) : null}
      </Surface>
      {showOthers && offer.others.length > 0 ? (
        <ListGroup>
          {offer.others.map((other) => (
            <ListRow
              key={other.bookingId}
              icon="calendar"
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

/**
 * "Up next": one icon row per thing coming, then My applications, which is
 * always there (the talent's way to everything they applied to). The
 * invitations row carries the Roles tab's number, the invitations new since
 * the list was last opened, as the gold count before its chevron.
 */
export function UpNextCard({
  rows,
  onPress,
  onOpenApplications,
  newInvitations,
}: {
  rows: readonly UpNextRow[];
  onPress: (row: UpNextRow) => void;
  onOpenApplications: () => void;
  newInvitations?: number | null;
}) {
  const { t } = useTranslation();
  const newCount = spokenCount(newInvitations);
  return (
    <Section title={t('home.upNext.title')}>
      <ListGroup>
        {rows.map((row) => {
          const count = row.kind === 'invitations' ? newCount : null;
          return (
            <ListRow
              key={row.kind}
              icon={UP_NEXT_ICONS[row.kind]}
              title={row.title}
              subtitle={row.subtitle}
              trailing={count !== null ? <CountBadge count={count} testID="invitations-new-count" /> : undefined}
              chevron
              accessibilityLabel={
                count !== null
                  ? t('badges.newA11y', { label: [row.title, row.subtitle].filter(Boolean).join(', '), count })
                  : undefined
              }
              accessibilityHint={row.kind === 'invitations' ? t('home.upNext.invitesHint') : undefined}
              onPress={() => onPress(row)}
            />
          );
        })}
        <ListRow
          key="applications"
          icon="folder"
          title={t('applications.myTitle')}
          subtitle={t('home.upNext.applicationsSubtitle')}
          onPress={onOpenApplications}
        />
      </ListGroup>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Roles for you
// ---------------------------------------------------------------------------

export function RolesForYou({
  roles,
  lang,
  onOpen,
  onSeeAll,
}: {
  roles: readonly DiscoverRoleView[];
  lang: 'en' | 'ar';
  onOpen: (roleId: string) => void;
  onSeeAll: () => void;
}) {
  const { t } = useTranslation();
  if (roles.length === 0) return null;
  return (
    <Section
      title={t('home.roles.title')}
      action={
        <Button
          label={t('home.roles.seeAll')}
          variant="ghost"
          size="sm"
          accessibilityLabel={t('home.roles.seeAllA11y')}
          onPress={onSeeAll}
        />
      }
    >
      <View style={{ gap: space[3] }}>
        {inPairs(roles).map((pair) => (
          <TileGridRow key={pair[0].id}>
            {pair.map((role) => (
              <RoleTile key={role.id} role={role} lang={lang} onPress={() => onOpen(role.id)} />
            ))}
          </TileGridRow>
        ))}
      </View>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// A read that failed while the rest of Today loaded
// ---------------------------------------------------------------------------

/** One line saying what didn't load, and Retry. Plain content, no box. */
export function RetryLine({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ gap: space[3], alignItems: 'center', paddingVertical: space[2] }}
    >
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

/** Placeholders in the shape of Today's offer card and the Up next rows. */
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
