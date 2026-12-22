import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Avatar, HeaderTextButton, Text } from '@/src/design/components';
import { CheckGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, motion, space } from '@/src/design/tokens';
import { useIsRtl } from '@/src/i18n/layout-direction-context';
import {
  claimsSwipe,
  swipeAction,
  swipeTravel,
  SwipeActions,
  type SwipeAction,
} from '@/src/lib/project-board';
import { VerifiedCheck } from '@/src/screens/casting/CastingBits';

// =============================================================================
// The project board's rows (simplification step 4, design canvas
// "ProjectBoard"): a round headshot (initials until there is a photo), the
// name with the verified check, one meta line, and the status as text at the
// row's end in one of the three tones (neutral, accent, green).
//
// New rows can be swiped: toward the row's end edge to shortlist, toward its
// start for Not this time (src/lib/project-board.ts mirrors it in Arabic).
// The same two actions are VoiceOver / TalkBack actions and a long press, so
// the swipe is never the only way. Rows and their swipe backgrounds are
// content: plain surfaces, never glass.
// =============================================================================

export const BOARD_AVATAR_SIZE = 52;
export const BOARD_ROW_MIN_HEIGHT = 72;
const CHECK_SIZE = 24;
const CHECK_GLYPH = 15;
const VERIFIED_SIZE = 15;
const CHECK_RING = 1.5;
const ROLE_CHEVRON = 20;
const ROLE_CHEVRON_STROKE = 2.2;
/** How far a committed shortlist swipe travels past the row before it leaves. */
const SWIPE_OUT_EXTRA = 24;
const SETTLE_EASING = Easing.bezier(...motion.easing.standard);

export type StatusTone = 'neutral' | 'accent' | 'success';

export interface RowStatus {
  label: string;
  tone: StatusTone;
}

const TEXT_TONE: Record<StatusTone, 'secondary' | 'accent' | 'success'> = {
  neutral: 'secondary',
  accent: 'accent',
  success: 'success',
};

// -----------------------------------------------------------------------------
// One person row
// -----------------------------------------------------------------------------

export interface PersonRowProps {
  name: string;
  photoUrl: string | null;
  verified: boolean;
  /** Leading warnings in the danger tone (a minor in an adult role). */
  warnings?: readonly string[];
  meta: string;
  status: RowStatus | null;
  busy?: boolean;
  /** Present in Select mode: the row toggles instead of opening. */
  selection?: { selected: boolean; onToggle: () => void; hint: string };
  onPress: () => void;
  onLongPress?: () => void;
  /**
   * The swipe's actions, also offered to screen readers. Without onReject
   * (a reviewer) the row only shortlists.
   */
  triage?: { onShortlist: () => void; onReject?: () => void };
  /** Swipe on: New rows while casting is open. */
  swipe?: (action: SwipeAction) => void;
  /**
   * Told when the row takes a swipe and when it lets go, so the list can
   * stop scrolling meanwhile (iOS would otherwise scroll and swipe at once).
   */
  onSwipeActive?: (active: boolean) => void;
}

export function PersonRow({
  name,
  photoUrl,
  verified,
  warnings = [],
  meta,
  status,
  busy = false,
  selection,
  onPress,
  onLongPress,
  triage,
  swipe,
  onSwipeActive,
}: PersonRowProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const label = [
    name,
    verified ? t('applications.trust.verified') : null,
    ...warnings,
    meta,
    status?.label,
  ]
    .filter(Boolean)
    .join(', ');

  const body = (
    <>
      {selection ? <SelectMark selected={selection.selected} /> : null}
      <Avatar photoUrl={photoUrl} name={name} size={BOARD_AVATAR_SIZE} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
          <Text variant="rowTitle" numberOfLines={1} uiDirection style={{ flexShrink: 1 }}>
            {name}
          </Text>
          {verified ? <VerifiedCheck size={VERIFIED_SIZE} /> : null}
        </View>
        <Text variant="subhead" tone="secondary" numberOfLines={1}>
          {warnings.length > 0 ? (
            <Text variant="subhead" tone="danger">
              {warnings.join(' · ')}
              {meta ? ' · ' : ''}
            </Text>
          ) : null}
          {meta}
        </Text>
      </View>
      {busy ? (
        <ActivityIndicator color={theme.text.secondary} />
      ) : status ? (
        <Text variant="footnote" weight="600" tone={TEXT_TONE[status.tone]} numberOfLines={1}>
          {status.label}
        </Text>
      ) : null}
    </>
  );

  const rowStyle = {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: space[3],
    minHeight: BOARD_ROW_MIN_HEIGHT,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
  };

  if (selection) {
    return (
      <Pressable
        onPress={selection.onToggle}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: selection.selected }}
        accessibilityLabel={label}
        accessibilityHint={selection.hint}
        style={({ pressed }) => [rowStyle, { backgroundColor: pressed ? theme.pressedFill : theme.surface }]}
      >
        {body}
      </Pressable>
    );
  }

  const row = (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityActions={
        triage
          ? [
              { name: SwipeActions.Shortlist, label: t('applications.shortlistCta') },
              ...(triage.onReject ? [{ name: SwipeActions.Reject, label: t('applications.rejectCta') }] : []),
            ]
          : undefined
      }
      onAccessibilityAction={(e) => {
        if (!triage) return;
        if (e.nativeEvent.actionName === SwipeActions.Shortlist) triage.onShortlist();
        if (e.nativeEvent.actionName === SwipeActions.Reject) triage.onReject?.();
      }}
      style={({ pressed }) => [rowStyle, { backgroundColor: pressed ? theme.pressedFill : theme.surface }]}
    >
      {body}
    </Pressable>
  );

  return swipe ? (
    <SwipeRow onCommit={swipe} onActive={onSwipeActive} rejects={Boolean(triage?.onReject)}>
      {row}
    </SwipeRow>
  ) : (
    row
  );
}

function SelectMark({ selected }: { selected: boolean }) {
  const theme = useTheme();
  return (
    <View
      style={{
        width: CHECK_SIZE,
        height: CHECK_SIZE,
        borderRadius: CHECK_SIZE / 2,
        alignItems: 'center',
        justifyContent: 'center',
        // Ink does the selecting (DESIGN.md), never amber.
        backgroundColor: selected ? theme.text.primary : 'transparent',
        borderWidth: selected ? 0 : CHECK_RING,
        borderColor: theme.borderControl,
      }}
    >
      {selected ? <CheckGlyph size={CHECK_GLYPH} color={theme.bg} /> : null}
    </View>
  );
}

// -----------------------------------------------------------------------------
// Swipe
// -----------------------------------------------------------------------------
// Plain responder props (as useReelGestures): the handlers stay event
// handlers in the React Compiler's eyes. The row claims a move only when it
// is clearly sideways, in the capture phase so it can take the touch from the
// row's own Pressable, and keeps it until release. The native surface stays
// left to right, so pageX deltas are physical; the reading direction is
// applied by swipeAction. While the row holds the swipe it tells the list
// (onActive), which turns its scrolling off: the JS responder alone cannot
// stop iOS's native scroll from moving at the same time.
//
// Behind the row: the start half says Shortlist (revealed when the row moves
// toward its end), the end half Not this time. A shortlist slides the row
// away before it leaves the list; Not this time springs back and asks first.
// Reduce Motion: no slide out or spring, the row just settles. A row that
// cannot decide (rejects false) leaves the end half blank; a drag that way
// rubber-bands to a fifth of the row (swipeTravel) and springs back.
// -----------------------------------------------------------------------------

function SwipeRow({
  children,
  onCommit,
  onActive,
  rejects,
}: {
  children: ReactNode;
  onCommit: (action: SwipeAction) => void;
  onActive?: (active: boolean) => void;
  rejects: boolean;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const isRtl = useIsRtl();
  const reduceMotion = useReducedMotion();
  const [translateX] = useState(() => new Animated.Value(0));
  const start = useRef<{ x: number; y: number } | null>(null);
  const width = useRef(0);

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
    onActive?.(false);
    const action = swipeAction(dx, isRtl);
    if (action === SwipeActions.Shortlist && !reduceMotion) {
      Animated.timing(translateX, {
        toValue: Math.sign(dx) * (width.current + SWIPE_OUT_EXTRA),
        duration: motion.duration.fast,
        easing: SETTLE_EASING,
        useNativeDriver: true,
      }).start(() => onCommit(action));
      return;
    }
    settle();
    if (action && (rejects || action === SwipeActions.Shortlist)) onCommit(action);
  };

  return (
    <View
      onLayout={(e: LayoutChangeEvent) => {
        width.current = e.nativeEvent.layout.width;
      }}
    >
      <View
        style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <View
          style={{
            flex: 1,
            justifyContent: 'center',
            alignItems: 'flex-start',
            paddingHorizontal: space[4],
            backgroundColor: theme.accentSoft,
          }}
        >
          <Text variant="subhead" weight="600" tone="accent" numberOfLines={1}>
            {t('applications.shortlistCta')}
          </Text>
        </View>
        <View
          style={{
            flex: 1,
            justifyContent: 'center',
            alignItems: 'flex-end',
            paddingHorizontal: space[4],
            backgroundColor: theme.chip,
          }}
        >
          {rejects ? (
            <Text variant="subhead" weight="600" tone="secondary" numberOfLines={1}>
              {t('applications.rejectCta')}
            </Text>
          ) : null}
        </View>
      </View>
      <Animated.View
        style={{ transform: [{ translateX }] }}
        onStartShouldSetResponderCapture={(e) => {
          start.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
          return false;
        }}
        onMoveShouldSetResponderCapture={(e) => {
          const { dx, dy } = deltaOf(e);
          return claimsSwipe(dx, dy);
        }}
        onResponderGrant={() => onActive?.(true)}
        onResponderMove={(e) => translateX.setValue(swipeTravel(deltaOf(e).dx, isRtl, width.current, rejects))}
        onResponderRelease={release}
        onResponderTerminationRequest={() => false}
        onResponderTerminate={() => {
          start.current = null;
          onActive?.(false);
          settle();
        }}
      >
        {children}
      </Animated.View>
    </View>
  );
}

// -----------------------------------------------------------------------------
// The role title: a pull-down to switch role
// -----------------------------------------------------------------------------

export function RoleTitle({ title, onPress }: { title: string; onPress?: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  if (!onPress) {
    return (
      <Text variant="title1" accessibilityRole="header" uiDirection numberOfLines={2}>
        {title}
      </Text>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={t('applications.producer.switchRoleHint')}
      style={{
        minHeight: MIN_TOUCH_TARGET,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[2],
        alignSelf: 'flex-start',
        maxWidth: '100%',
      }}
    >
      <Text variant="title1" uiDirection numberOfLines={2} style={{ flexShrink: 1 }}>
        {title}
      </Text>
      <Svg width={ROLE_CHEVRON} height={ROLE_CHEVRON} viewBox="0 0 24 24" fill="none">
        <Path
          d="M6 9l6 6 6-6"
          stroke={theme.text.primary}
          strokeWidth={ROLE_CHEVRON_STROKE}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </Pressable>
  );
}

// -----------------------------------------------------------------------------
// Select mode toolbar (HIG edit-mode toolbar): plain text actions, no amber.
// Compare leads; the destructive Not this time sits at the trailing end,
// only for those who may decide (no onReject: Compare alone).
// -----------------------------------------------------------------------------

export function SelectToolbar({
  bottomInset,
  busy,
  compareEnabled,
  rejectEnabled,
  onCompare,
  onReject,
}: {
  bottomInset: number;
  busy: boolean;
  compareEnabled: boolean;
  rejectEnabled: boolean;
  onCompare: () => void;
  onReject?: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View
      style={{
        position: 'absolute',
        start: 0,
        end: 0,
        bottom: 0,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: space[3],
        paddingTop: space[2],
        paddingBottom: bottomInset + space[2],
        backgroundColor: theme.bg,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: theme.border,
      }}
    >
      <HeaderTextButton
        label={t('applications.producer.select.compareCta')}
        onPress={onCompare}
        disabled={!compareEnabled || busy}
      />
      {busy ? (
        <ActivityIndicator color={theme.text.secondary} />
      ) : onReject ? (
        <HeaderTextButton
          label={t('applications.rejectCta')}
          onPress={onReject}
          disabled={!rejectEnabled}
          tone="danger"
        />
      ) : null}
    </View>
  );
}

/** Join meta parts with the board's separator, isolating user-typed text. */
export function metaLine(parts: readonly (string | null | undefined | false)[]): string {
  return parts.filter((p): p is string => Boolean(p)).join(' · ');
}

