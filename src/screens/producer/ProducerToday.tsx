import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { Avatar, ListGroup, ListRow, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import type { ApplicantFace } from '@/src/lib/producer-today';

// =============================================================================
// Producer home "Today" rows (round 4, design canvas "Producer Home B").
// -----------------------------------------------------------------------------
// One inset group, a row per thing waiting on the producer, the count at the
// row's end (DESIGN.md: counts sit trailing on a row, never as big tiles).
// New applicants lead with up to three faces (talent photos, or initials) in
// a box as wide as the faces need; the other rows lead with a small icon
// tile. A row with nothing (or whose read failed) is omitted, and with
// nothing at all the group is not drawn.
// =============================================================================

const FACE_SIZE = 28;
const FACE_RING = 2;
const FACE_OVERLAP = -10;
/** One face disc with its ring. */
const FACE_OUTER = FACE_SIZE + FACE_RING * 2;
const ICON_TILE = 32;
const ICON_SIZE = 20;
const ICON_STROKE = 1.75;

/** The faces stack's width, from how many faces it holds (overlap included). */
function facesWidth(count: number): number {
  return count <= 0 ? 0 : FACE_OUTER + (count - 1) * (FACE_OUTER + FACE_OVERLAP);
}

export interface NewApplicantsInfo {
  count: number;
  /** The project the row opens: its title is the row's second line. */
  projectTitle: string;
  faces: readonly ApplicantFace[];
  /** False when the faces are only the latest applicants (no seen signal). */
  facesUnseen: boolean;
}

export interface ProducerTodayProps {
  /** Each row is null when its read failed or nothing waits; rows stand alone. */
  newApplicants: NewApplicantsInfo | null;
  /** Self-tapes in To review; `complete` false shows "N+". */
  tapes: { count: number; complete: boolean } | null;
  offers: number | null;
  onOpenApplicants: () => void;
  onOpenTapes: () => void;
  onOpenOffers: () => void;
}

export function ProducerToday({
  newApplicants,
  tapes,
  offers,
  onOpenApplicants,
  onOpenTapes,
  onOpenOffers,
}: ProducerTodayProps) {
  const { t } = useTranslation();
  const showNew = newApplicants !== null && newApplicants.count > 0;
  const showTapes = tapes !== null && tapes.count > 0;
  const showOffers = offers !== null && offers > 0;
  if (!showNew && !showTapes && !showOffers) return null;

  return (
    <ListGroup header={t('home.title')}>
      {showNew && newApplicants ? (
        <ListRow
          title={t('projects.today.newApplicants')}
          subtitle={newApplicants.projectTitle}
          // The stack is sized from its face count, so it never runs under
          // the title; the title column takes what is left and wraps.
          leading={
            newApplicants.faces.length > 0 ? (
              <View style={{ width: facesWidth(newApplicants.faces.length) }}>
                <Faces faces={newApplicants.faces} />
              </View>
            ) : (
              <IconTile kind="person" />
            )
          }
          trailing={<CountBadge count={newApplicants.count} />}
          chevron
          accessibilityLabel={[
            t('projects.today.newApplicantsA11y', { count: newApplicants.count }),
            newApplicants.projectTitle,
            newApplicants.faces.length > 0 && !newApplicants.facesUnseen
              ? t('projects.today.latestFacesA11y')
              : null,
          ]
            .filter(Boolean)
            .join(', ')}
          onPress={onOpenApplicants}
        />
      ) : null}
      {showTapes && tapes ? (
        <ListRow
          title={t('projects.today.tapesToReview')}
          leading={<IconTile kind="tape" />}
          value={tapes.complete ? String(tapes.count) : `${tapes.count}+`}
          accessibilityLabel={t('projects.today.tapesA11y', { count: tapes.count })}
          onPress={onOpenTapes}
        />
      ) : null}
      {showOffers ? (
        <ListRow
          title={t('projects.today.offersPending')}
          subtitle={t('projects.today.offersPendingSub')}
          leading={<IconTile kind="clock" />}
          value={String(offers)}
          accessibilityLabel={t('projects.today.offersA11y', { count: offers ?? 0 })}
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
            borderRadius: FACE_OUTER / 2,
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
