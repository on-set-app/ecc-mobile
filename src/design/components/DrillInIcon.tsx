import { useTranslation } from 'react-i18next';
import { View, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '../theme';

// =============================================================================
// DrillInIcon — Sprint 6 polish.
// -----------------------------------------------------------------------------
// Directional control icon for FUNCTIONAL arrows only (calendar month
// prev/next, applicant pager). Decorative uses — row chevrons, back-link
// arrows — were removed in production round 1. ON-SET 2: one plain chevron
// stroke in secondary ink (the iOS disclosure weight); amber text tone only
// when it sits inside an amber text action.
//
// Auto-flips for RTL when `direction="forward"` so the arrow always points
// "into" the destination from the reader's perspective. Back variant is
// the natural mirror.
// =============================================================================

export interface DrillInIconProps {
  /** Logical direction. `forward` flips automatically in RTL. */
  direction?: 'forward' | 'back';
  /** Visual size in pt. Default 22 — substantially bigger than the old 16pt glyph. */
  size?: number;
  /** Stroke colour. Defaults to secondary ink. `accent` = accentText. */
  tone?: 'accent' | 'secondary' | 'onAccent';
  /** Optional opacity override for hover/disabled states. */
  opacity?: number;
  style?: ViewStyle;
}

export function DrillInIcon({
  direction = 'forward',
  size = 22,
  tone = 'secondary',
  opacity = 1,
  style,
}: DrillInIconProps) {
  const { i18n } = useTranslation();
  const theme = useTheme();
  const isRtl = i18n.language === 'ar';

  // RTL flip is needed when direction is "forward" because forward in
  // Arabic is leftward, while our SVG paths point rightward natively.
  // Back variant always points "the other way" so it inverts the rule.
  const shouldFlip =
    direction === 'forward' ? isRtl : !isRtl;

  const strokeColor =
    tone === 'accent'
      ? theme.accentText
      : tone === 'onAccent'
      ? theme.accentContrast
      : theme.text.secondary;

  // Two parallel chevron strokes, 4pt apart. The viewBox is 24×24 so
  // the strokes are crisp at any size when scaled.
  // Path semantics:
  //   Stroke 1 (front): from (8,5) → (16,12) → (8,19)
  //   Stroke 2 (back, offset -4 on x): from (4,5) → (12,12) → (4,19)
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          alignItems: 'center',
          justifyContent: 'center',
          opacity,
          transform: [{ scaleX: shouldFlip ? -1 : 1 }],
        },
        style,
      ]}
    >
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path
          d="M9 5 L16 12 L9 19"
          stroke={strokeColor}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}
