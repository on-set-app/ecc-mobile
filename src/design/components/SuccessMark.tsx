import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { MaterialSurface } from '@/components/ui/chrome-material';

import { useTheme } from '../theme';
import { AnimatedIcon } from './AnimatedIcon';

// =============================================================================
// SuccessMark — the glass circle with a tick that says "done" (the design's
// Account ready). A lone part on its screen, so it may own glass; its solid
// twin is the card tone's.
//
// The tick plays the success bounce once on arrival, through AnimatedIcon
// (docs/design/motion-guideline.md: never under Reduce Motion). Decorative:
// the screen's title says what happened, so it is hidden from screen
// readers.
// =============================================================================

const SIZE = 116;
const TICK_SIZE = 50;

export function SuccessMark() {
  const theme = useTheme();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <MaterialSurface tone="card" shadow="float" cornerRadius={SIZE / 2}>
        <View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}>
          <AnimatedIcon trigger playOnMount>
            <Svg width={TICK_SIZE} height={TICK_SIZE} viewBox="0 0 50 50" fill="none">
              <Path
                d="M12 25.5 21.5 35 38 16"
                stroke={theme.accentText}
                strokeWidth={3.4}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </AnimatedIcon>
        </View>
      </MaterialSurface>
    </View>
  );
}
