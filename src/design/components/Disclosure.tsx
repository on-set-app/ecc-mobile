import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { mirrorForDirection } from '../../i18n/direction';
import { useLayoutDirection } from '../../i18n/layout-direction-context';
import { MIN_TOUCH_TARGET, space } from '../tokens';
import { useTheme } from '../theme';
import { ListGroup } from './ListGroup';
import { Text } from './Text';

// =============================================================================
// Disclosure — a card that opens in place (DESIGN.md, Shared parts): its
// title row with a small triangle, closed by default; open, its rows
// (usually fact rows) follow inside the same card. The whole title row is
// one button that says whether it is expanded. It opens at once, with no
// animation, so it reads the same with Reduce Motion on or off.
//
//   <Disclosure title="Appearance">
//     <ListRow kind="fact" title={eyes} value={brown} />
//   </Disclosure>
// =============================================================================

const TRIANGLE = 10;

export interface DisclosureProps {
  title: string;
  /** Open on first render. */
  initiallyOpen?: boolean;
  children: ReactNode;
}

export function Disclosure({ title, initiallyOpen = false, children }: DisclosureProps) {
  const theme = useTheme();
  const direction = useLayoutDirection();
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <ListGroup>
      <Pressable
        key="disclosure-head"
        onPress={() => setOpen((value) => !value)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={title}
        style={({ pressed }) => ({
          minHeight: MIN_TOUCH_TARGET + space[2],
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[2],
          paddingHorizontal: space[3] + 2,
          paddingVertical: space[2],
          backgroundColor: pressed ? theme.pressedFill : undefined,
        })}
      >
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={open ? undefined : mirrorForDirection(direction)}
        >
          <Svg width={TRIANGLE} height={TRIANGLE} viewBox="0 0 10 10">
            <Path d={open ? 'M0 2h10L5 9z' : 'M2 0v10l7-5z'} fill={theme.text.primary} />
          </Svg>
        </View>
        <Text variant="rowTitle" style={{ flex: 1 }}>
          {title}
        </Text>
      </Pressable>
      {open ? children : null}
    </ListGroup>
  );
}
