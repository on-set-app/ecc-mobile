import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { Avatar, DrillInIcon, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { motion, space } from '@/src/design/tokens';
import { useIsRtl } from '@/src/i18n/layout-direction-context';
import { unsaveSwipeCommits, unsaveSwipeOffset } from '@/src/lib/saved-talent';
import { claimsSwipe } from '@/src/lib/swipe';
import { placeLine, searchRowReel, talentCardA11yLabel, typeLine } from '@/src/lib/talent-card';
import { VerifiedCheck } from '@/src/screens/casting/CastingBits';
import type { SavedTalentRow } from '@/src/shared/dto/talent';

// =============================================================================
// One saved talent (M4, app/saved-talent.tsx): the project board's person row
// (round headshot, name with the verified check) carrying the Talent card's
// two lines, "Actor · 25–34" and "Cairo · Active today", from
// src/lib/talent-card.ts, so the words match the Talent grid.
//
// Remove from saved: swipe toward the row's start edge (mirrored in Arabic,
// src/lib/saved-talent.ts), the "Remove from saved" VoiceOver / TalkBack
// action, or a long press. The row and what shows behind it are content:
// solid surfaces, never glass.
//
// Memoised; the callbacks take the talent id, so the list hands every row
// the same functions.
// =============================================================================

const AVATAR_SIZE = 52;
const ROW_MIN_HEIGHT = 72;
const VERIFIED_SIZE = 15;
/** Between the name and the two lines: half the smallest spacing step. */
const LINE_GAP = space[1] / 2;
/** How far a committed swipe travels past the row before it leaves. */
const SWIPE_OUT_EXTRA = space[6];
const SETTLE_EASING = Easing.bezier(...motion.easing.standard);
const REMOVE_ACTION = 'remove';

/** Where the hairline between rows starts: under the name, past the headshot. */
export const SAVED_TALENT_ROW_SEPARATOR_INSET = space[4] + AVATAR_SIZE + space[3];

interface Props {
  readonly row: SavedTalentRow;
  readonly onOpen: (id: string) => void;
  /** False when the row was not removed (already on its way out). */
  readonly onRemove: (id: string) => boolean;
  readonly onLongPress: (row: SavedTalentRow) => void;
  /** Told while the row holds a swipe, so the list stops scrolling meanwhile. */
  readonly onSwipeActive: (active: boolean) => void;
}

export const SavedTalentListRow = memo(function SavedTalentListRow({
  row,
  onOpen,
  onRemove,
  onLongPress,
  onSwipeActive,
}: Props) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const input = { row, reel: searchRowReel(row) };
  const type = typeLine(input, t);
  const place = placeLine(input, t, lang);
  const removeLabel = t('talentSaved.list.remove');

  return (
    <SwipeToRemove label={removeLabel} onCommit={() => onRemove(row.id)} onActive={onSwipeActive}>
      <Pressable
        onPress={() => onOpen(row.id)}
        onLongPress={() => onLongPress(row)}
        accessibilityRole="button"
        accessibilityLabel={talentCardA11yLabel(input, t, lang)}
        accessibilityActions={[{ name: REMOVE_ACTION, label: removeLabel }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === REMOVE_ACTION) onRemove(row.id);
        }}
        style={({ pressed }) => [
          styles.row,
          { backgroundColor: pressed ? theme.pressedFill : theme.surface },
        ]}
      >
        <Avatar photoUrl={row.primaryPhotoUrl} name={row.displayName} size={AVATAR_SIZE} />
        <View style={styles.lines}>
          <View style={styles.nameLine}>
            <Text variant="rowTitle" uiDirection numberOfLines={2} style={{ flexShrink: 1 }}>
              {row.displayName}
            </Text>
            {row.verified ? <VerifiedCheck size={VERIFIED_SIZE} /> : null}
          </View>
          {type ? (
            <Text variant="subhead" tone="secondary">
              {type}
            </Text>
          ) : null}
          {place ? (
            <Text variant="footnote" tone="tertiary">
              {place}
            </Text>
          ) : null}
        </View>
        <DrillInIcon />
      </Pressable>
    </SwipeToRemove>
  );
});

// -----------------------------------------------------------------------------
// Swipe
// -----------------------------------------------------------------------------
// The board's swipe row (src/screens/projects/board/BoardRows.tsx) with one
// action: plain responder props, the move claimed only when clearly sideways
// (claimsSwipe, src/lib/swipe.ts), in the capture phase so it can take the
// touch from the row's Pressable. pageX deltas are physical;
// unsaveSwipeOffset applies the reading direction, so the row only moves
// toward its start edge. Behind it, at the end edge it uncovers, "Remove from
// saved". A committed swipe slides the row out and then removes it, like the
// board: the hidden row leaves the list (it unmounts), so it is never reset
// on screen; if it comes back (Undo, a failed DELETE) it mounts fresh at
// rest. A remove that was refused (already on its way out) slides it back.
// Reduce Motion: no slide, the row just goes.
// -----------------------------------------------------------------------------

function SwipeToRemove({
  children,
  label,
  onCommit,
  onActive,
}: {
  children: ReactNode;
  label: string;
  /** False when nothing was removed: the row slides back. */
  onCommit: () => boolean;
  onActive: (active: boolean) => void;
}) {
  const theme = useTheme();
  const isRtl = useIsRtl();
  const reduceMotion = useReducedMotion();
  const [translateX] = useState(() => new Animated.Value(0));
  const start = useRef<{ x: number; y: number } | null>(null);
  const width = useRef(0);
  const active = useRef(false);

  const setActive = (next: boolean) => {
    active.current = next;
    onActive(next);
  };

  // A row that unmounts mid-swipe must not leave the list unscrollable.
  useEffect(
    () => () => {
      if (active.current) onActive(false);
    },
    [onActive],
  );

  const deltaOf = (e: GestureResponderEvent) => {
    const origin = start.current;
    if (!origin) return { dx: 0, dy: 0 };
    return { dx: e.nativeEvent.pageX - origin.x, dy: e.nativeEvent.pageY - origin.y };
  };

  const settle = () => {
    if (reduceMotion) {
      translateX.setValue(0);
      return;
    }
    Animated.timing(translateX, {
      toValue: 0,
      duration: motion.duration.fast,
      easing: SETTLE_EASING,
      useNativeDriver: true,
    }).start();
  };

  const release = (e: GestureResponderEvent) => {
    const { dx } = deltaOf(e);
    start.current = null;
    setActive(false);
    if (!unsaveSwipeCommits(dx, isRtl)) {
      settle();
      return;
    }
    if (reduceMotion) {
      if (!onCommit()) settle();
      return;
    }
    Animated.timing(translateX, {
      toValue: Math.sign(dx) * (width.current + SWIPE_OUT_EXTRA),
      duration: motion.duration.fast,
      easing: SETTLE_EASING,
      useNativeDriver: true,
    }).start(() => {
      if (!onCommit()) settle();
    });
  };

  return (
    <View
      onLayout={(e: LayoutChangeEvent) => {
        width.current = e.nativeEvent.layout.width;
      }}
    >
      <View
        style={[StyleSheet.absoluteFill, styles.behind, { backgroundColor: theme.chip }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Text variant="subhead" weight="600" tone="secondary" numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Animated.View
        style={{ transform: [{ translateX }] }}
        onStartShouldSetResponderCapture={(e) => {
          start.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
          return false;
        }}
        onMoveShouldSetResponderCapture={(e) => {
          const { dx, dy } = deltaOf(e);
          return claimsSwipe(dx, dy) && unsaveSwipeOffset(dx, isRtl) !== 0;
        }}
        onResponderGrant={() => setActive(true)}
        onResponderMove={(e) => translateX.setValue(unsaveSwipeOffset(deltaOf(e).dx, isRtl))}
        onResponderRelease={release}
        onResponderTerminationRequest={() => false}
        onResponderTerminate={() => {
          start.current = null;
          setActive(false);
          settle();
        }}
      >
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: ROW_MIN_HEIGHT,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
  },
  lines: { flex: 1, gap: LINE_GAP },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  behind: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: space[4],
  },
});
