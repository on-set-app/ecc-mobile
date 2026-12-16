import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { Avatar, ListGroup, ListRow, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import type { ApplicantFace, ProducerTodayCounts } from '@/src/lib/producer-today';

// =============================================================================
// Producer home "Today" rows (round 4, design canvas "Producer Home B").
// -----------------------------------------------------------------------------
// One inset group, a row per thing waiting on the producer, the count at the
// row's end (DESIGN.md: counts sit trailing on a row, never as big tiles).
// New applicants lead with up to three faces (talent photos, or initials);
// the other rows lead with a small icon tile. A row with nothing is omitted,
// and with nothing at all the group is not drawn.
// =============================================================================

const FACE_SIZE = 28;
const FACE_RING = 2;
const FACE_OVERLAP = -10;
const ICON_TILE = 32;
const ICON_SIZE = 20;
const ICON_STROKE = 1.75;
/** Leading column width, so the three rows' titles line up. */
const LEADING_WIDTH = 46;

export interface ProducerTodayProps {
  counts: ProducerTodayCounts;
  offers: number;
  faces: readonly ApplicantFace[];
  onOpenApplicants: () => void;
  onOpenTapes: () => void;
  onOpenOffers: () => void;
}

export function ProducerToday({
  counts,
  offers,
  faces,
  onOpenApplicants,
  onOpenTapes,
  onOpenOffers,
}: ProducerTodayProps) {
  const { t } = useTranslation();
  if (counts.newApplicants === 0 && counts.tapesToReview === 0 && offers === 0) return null;

  return (
    <ListGroup header={t('home.title')}>
      {counts.newApplicants > 0 ? (
        <ListRow
          title={t('projects.today.newApplicants')}
          leading={
            <View style={{ width: LEADING_WIDTH }}>
              {faces.length > 0 ? <Faces faces={faces} /> : <IconTile kind="person" />}
            </View>
          }
          trailing={<CountBadge count={counts.newApplicants} />}
          chevron
          accessibilityLabel={t('projects.today.newApplicantsA11y', { count: counts.newApplicants })}
          onPress={onOpenApplicants}
        />
      ) : null}
      {counts.tapesToReview > 0 ? (
        <ListRow
          title={t('projects.today.tapesToReview')}
          leading={
            <View style={{ width: LEADING_WIDTH }}>
              <IconTile kind="tape" />
            </View>
          }
          value={String(counts.tapesToReview)}
          accessibilityLabel={t('projects.today.tapesA11y', { count: counts.tapesToReview })}
          onPress={onOpenTapes}
        />
      ) : null}
      {offers > 0 ? (
        <ListRow
          title={t('projects.today.offersPending')}
          subtitle={t('projects.today.offersPendingSub')}
          leading={
            <View style={{ width: LEADING_WIDTH }}>
              <IconTile kind="clock" />
            </View>
          }
          value={String(offers)}
          accessibilityLabel={t('projects.today.offersA11y', { count: offers })}
          onPress={onOpenOffers}
        />
      ) : null}
    </ListGroup>
  );
}

/** New: an amber-tinted count (accentText on accentSoft passes AA). */
function CountBadge({ count }: { count: number }) {
  const theme = useTheme();
  return (
    <View
      style={{
        minWidth: FACE_SIZE,
        paddingHorizontal: space[2],
        borderRadius: radius.lg,
        backgroundColor: theme.accentSoft,
        alignItems: 'center',
      }}
    >
      <Text variant="footnote" weight="600" tone="accent" tabular>
        {String(count)}
      </Text>
    </View>
  );
}

function Faces({ faces }: { faces: readonly ApplicantFace[] }) {
  const theme = useTheme();
  return (
    <View
      style={{ flexDirection: 'row' }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {faces.map((face, i) => (
        <View
          key={face.id}
          style={{
            marginStart: i === 0 ? 0 : FACE_OVERLAP,
            borderRadius: (FACE_SIZE + FACE_RING * 2) / 2,
            borderWidth: FACE_RING,
            borderColor: theme.surface,
          }}
        >
          <Avatar name={face.name} photoUrl={face.photoUrl} size={FACE_SIZE} />
        </View>
      ))}
    </View>
  );
}

function IconTile({ kind }: { kind: 'person' | 'tape' | 'clock' }) {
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
        {kind === 'tape' ? (
          <>
            <Rect x={3} y={6} width={13} height={12} rx={2} {...stroke} />
            <Path d="M16 10l5-3v10l-5-3z" {...stroke} />
          </>
        ) : kind === 'clock' ? (
          <>
            <Circle cx={12} cy={12} r={9} {...stroke} />
            <Path d="M12 7v5l3 2" {...stroke} />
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
