import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { Avatar, ListGroup, ListRow, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { isolate } from '@/src/lib/bidi';
import { todayCalendarDay } from '@/src/lib/calendar-days';
import { cityLabel } from '@/src/lib/location-labels';
import {
  facesStack,
  NeedsYouKinds,
  type ApplicantFace,
  type CompleteNeed,
  type NeedsYouRow,
  type OffersNeed,
  type ShootNeed,
} from '@/src/lib/producer-today';

import { formatSentDay, formatShootDay } from '@/src/screens/projects/sent-day';

import type { ApplicantsNeedWithFaces } from './load-producer-today';

// =============================================================================
// "Needs you" — the top of the producer's Projects tab (simplification step
// 4, design canvas "ProducerProjects").
// -----------------------------------------------------------------------------
// One white inset group, at most three rows: new applicants on a role (with
// up to three faces, the last a "+N" disc), offers waiting for a reply, and a
// shoot coming up or bookings to mark complete. Each row leads with the faces
// or a small icon tile, says what waits and where, and ends with a chevron.
// Rows whose read failed or that have nothing are left out (src/lib/
// producer-today.ts), and with no rows the group is not drawn.
// =============================================================================

const FACE_SIZE = 32;
const FACE_RING = 2;
const FACE_OVERLAP = -12;
/** One face disc with its ring. */
const FACE_OUTER = FACE_SIZE + FACE_RING * 2;
const ICON_TILE = 32;
const ICON_SIZE = 20;
const ICON_STROKE = 1.75;
const SEP = ' · ';

type Lang = 'en' | 'ar';

/** The faces stack's width, from how many discs it holds (overlap included). */
function facesWidth(count: number): number {
  return count <= 0 ? 0 : FACE_OUTER + (count - 1) * (FACE_OUTER + FACE_OVERLAP);
}

export type NeedsYouTarget =
  | { kind: 'board'; projectId: string; roleId: string | null; segment: 'new' | 'offers' | 'booked' }
  | { kind: 'booking'; bookingId: string };

export interface NeedsYouProps {
  rows: readonly NeedsYouRow[];
  /** The bookings read hit its page cap: the offers and complete rows show no number. */
  capped?: boolean;
  onOpen: (target: NeedsYouTarget) => void;
}

export function NeedsYou({ rows, capped = false, onOpen }: NeedsYouProps) {
  const { t, i18n } = useTranslation();
  const lang: Lang = i18n.language === 'en' ? 'en' : 'ar';
  if (rows.length === 0) return null;
  return (
    <View style={{ gap: space[3] }}>
      <Text variant="title3" accessibilityRole="header" style={{ paddingHorizontal: space[1] }}>
        {t('projects.needsYou.title')}
      </Text>
      <ListGroup>
        {rows.map((row) => {
          switch (row.kind) {
            case NeedsYouKinds.Applicants:
              return (
                <ApplicantsRow
                  key={row.kind}
                  row={row as ApplicantsNeedWithFaces}
                  onPress={() =>
                    onOpen({ kind: 'board', projectId: row.projectId, roleId: row.roleId, segment: 'new' })
                  }
                />
              );
            case NeedsYouKinds.Offers:
              return (
                <OffersRow
                  key={row.kind}
                  row={row}
                  capped={capped}
                  lang={lang}
                  onPress={() =>
                    onOpen({ kind: 'board', projectId: row.projectId, roleId: row.roleId, segment: 'offers' })
                  }
                />
              );
            case NeedsYouKinds.Shoot:
              return (
                <ShootRow
                  key={row.kind}
                  row={row}
                  lang={lang}
                  onPress={() => onOpen({ kind: 'booking', bookingId: row.bookingId })}
                />
              );
            case NeedsYouKinds.Complete:
              return <CompleteRow key={row.kind} row={row} capped={capped} t={t} onOpen={onOpen} />;
            default:
              return null;
          }
        })}
      </ListGroup>
    </View>
  );
}

function ApplicantsRow({ row, onPress }: { row: ApplicantsNeedWithFaces; onPress: () => void }) {
  const { t } = useTranslation();
  const stack = facesStack(row.faces.faces, row.count);
  const discs = stack.faces.length + (stack.more > 0 ? 1 : 0);
  const title = t('projects.needsYou.newApplicants', { count: row.count });
  const subtitle = [isolate(row.roleTitle), isolate(row.projectTitle)].join(SEP);
  return (
    <ListRow
      title={title}
      subtitle={subtitle}
      // Sized from its disc count so it never runs under the title.
      leading={
        stack.faces.length > 0 ? (
          <View style={{ width: facesWidth(discs) }}>
            <Faces faces={stack.faces} more={stack.more} />
          </View>
        ) : (
          <IconTile kind="person" />
        )
      }
      accessibilityLabel={[
        title,
        subtitle,
        stack.faces.length > 0 && !row.faces.unseen ? t('projects.needsYou.latestFacesA11y') : null,
      ]
        .filter(Boolean)
        .join(', ')}
      onPress={onPress}
    />
  );
}

/** "Sent Tue", "Sent Tue and Wed", "Sent from 3 Jan": weekdays this week, dates before. */
function sentLine(days: readonly string[], lang: Lang, t: TFunction): string {
  const today = todayCalendarDay();
  const label = (day: string) => formatSentDay(day, today, lang);
  if (days.length === 0) return '';
  if (days.length === 1) return t('projects.needsYou.sentOne', { day: label(days[0]) });
  if (days.length === 2) {
    return t('projects.needsYou.sentTwo', { first: label(days[0]), second: label(days[1]) });
  }
  return t('projects.needsYou.sentFrom', { day: label(days[0]) });
}

function OffersRow({
  row,
  capped,
  lang,
  onPress,
}: {
  row: OffersNeed;
  capped: boolean;
  lang: Lang;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const title = capped ? t('projects.needsYou.offersCapped') : t('projects.needsYou.offers', { count: row.count });
  const subtitle = [sentLine(row.sentDays, lang, t), isolate(row.projectTitle)].filter(Boolean).join(SEP);
  return (
    <ListRow
      title={title}
      subtitle={subtitle}
      leading={<IconTile kind="clock" />}
      accessibilityLabel={`${title}, ${subtitle}`}
      onPress={onPress}
    />
  );
}

function ShootRow({ row, lang, onPress }: { row: ShootNeed; lang: Lang; onPress: () => void }) {
  const { t } = useTranslation();
  // The booking carries the shoot days but no call time, so the row names
  // the day only ("Shoot tomorrow"), never an invented hour.
  const title =
    row.daysAway === 0
      ? t('projects.needsYou.shootToday')
      : row.daysAway === 1
        ? t('projects.needsYou.shootTomorrow')
        : t('projects.needsYou.shootOn', { day: formatShootDay(row.day, lang) });
  const place = row.city ? cityLabel(row.city, lang) : null;
  const subtitle = [isolate(row.talentName), isolate(row.roleTitle), place ? isolate(place) : null]
    .filter(Boolean)
    .join(SEP);
  return (
    <ListRow
      title={title}
      subtitle={subtitle}
      leading={<IconTile kind="calendar" />}
      accessibilityLabel={`${title}, ${subtitle}`}
      onPress={onPress}
    />
  );
}

function CompleteRow({
  row,
  capped,
  t,
  onOpen,
}: {
  row: CompleteNeed;
  capped: boolean;
  t: TFunction;
  onOpen: (target: NeedsYouTarget) => void;
}) {
  const title = capped
    ? t('projects.needsYou.completeCapped')
    : t('projects.needsYou.complete', { count: row.count });
  const { first } = row;
  const subtitle =
    row.count === 1
      ? [isolate(first.talentName), isolate(first.roleTitle), isolate(first.projectTitle)].join(SEP)
      : row.projectId
        ? isolate(first.projectTitle)
        : t('projects.needsYou.completeSpread');
  // One booking opens itself; several on one project open its Booked
  // segment; several across projects open the first booking.
  const onPress = () =>
    row.count > 1 && row.projectId
      ? onOpen({ kind: 'board', projectId: row.projectId, roleId: row.roleId, segment: 'booked' })
      : onOpen({ kind: 'booking', bookingId: first.bookingId });
  return (
    <ListRow
      title={title}
      subtitle={subtitle}
      leading={<IconTile kind="check" />}
      accessibilityLabel={`${title}, ${subtitle}`}
      onPress={onPress}
    />
  );
}

function Faces({ faces, more }: { faces: readonly ApplicantFace[]; more: number }) {
  const theme = useTheme();
  const ring = {
    borderRadius: FACE_OUTER / 2,
    borderWidth: FACE_RING,
    borderColor: theme.surface,
  };
  return (
    <View
      style={{ flexDirection: 'row' }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {faces.map((face, i) => (
        <View key={face.id} style={[ring, { marginStart: i === 0 ? 0 : FACE_OVERLAP }]}>
          <Avatar name={face.name} photoUrl={face.photoUrl} size={FACE_SIZE} />
        </View>
      ))}
      {more > 0 ? (
        <View style={[ring, { marginStart: FACE_OVERLAP }]}>
          <View
            style={{
              width: FACE_SIZE,
              height: FACE_SIZE,
              borderRadius: FACE_SIZE / 2,
              backgroundColor: theme.chip,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text variant="caption" weight="600" tone="secondary" allowFontScaling={false} numberOfLines={1}>
              {`+${more}`}
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function IconTile({ kind }: { kind: 'person' | 'clock' | 'calendar' | 'check' }) {
  const theme = useTheme();
  const stroke = {
    stroke: theme.text.primary,
    strokeWidth: ICON_STROKE,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: ICON_TILE,
        height: ICON_TILE,
        borderRadius: radius.sm,
        backgroundColor: theme.chip,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none">
        {kind === 'clock' ? (
          <>
            <Circle cx={12} cy={12} r={9} {...stroke} />
            <Path d="M12 7v5l3 2" {...stroke} />
          </>
        ) : kind === 'calendar' ? (
          <>
            <Rect x={4} y={5} width={16} height={15} rx={2} {...stroke} />
            <Path d="M4 10h16M9 3v4M15 3v4" {...stroke} />
          </>
        ) : kind === 'check' ? (
          <>
            <Circle cx={12} cy={12} r={9} {...stroke} />
            <Path d="M8 12l3 3 5-6" {...stroke} />
          </>
        ) : (
          <>
            <Circle cx={12} cy={8} r={4} {...stroke} />
            <Path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" {...stroke} />
          </>
        )}
      </Svg>
    </View>
  );
}
