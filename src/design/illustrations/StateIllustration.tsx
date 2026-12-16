import { View, useWindowDimensions } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { IconEffects } from '@/src/lib/icon-motion';

import { AnimatedIcon, useFirstEntrance } from '../components/AnimatedIcon';
import { useTheme } from '../theme';
import { stateArtwork } from './state-artwork.generated';

type StateIllustrationKind = keyof typeof stateArtwork;

interface Props {
  kind: StateIllustrationKind;
  size?: number;
  /**
   * Play the one gentle entrance (fade + slight settle) when the art mounts.
   * On by default: an empty state appearing is a state change worth
   * noticing (docs/design/motion-guideline.md). A screen whose art is not
   * new to the person (a booking that was already accepted) passes false.
   * Reduce Motion always shows it at once.
   */
  entrance?: boolean;
  /** Called once the art has been shown (a host that remounts this latches with it). */
  onShown?: () => void;
}

/**
 * Approved Between takes artwork. The existing state copy carries its meaning;
 * this view is decorative, doesn't capture touches, and never mirrors in RTL.
 * Still frames; the only motion is one entrance as the state appears (none
 * under Reduce Motion), never a loop.
 */
export function StateIllustration({ kind, size = 144, entrance = true, onShown }: Props) {
  const { scheme } = useTheme();
  const { width, height, fontScale } = useWindowDimensions();
  // Hiding the art (below) and showing it again on rotate must not replay.
  const firstEntrance = useFirstEntrance(entrance, onShown);

  // Spend available space on the existing copy/actions at accessibility sizes
  // and in landscape. Returning null also removes the parent's flex gap.
  if (fontScale >= 1.6 || height < 500) return null;
  const dimension = Math.min(size, width < 360 || height < 700 || fontScale > 1.2 ? 96 : size);

  return (
    <View
      accessible={false}
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={{ width: dimension, height: dimension, alignSelf: 'center', flexShrink: 0 }}
    >
      <AnimatedIcon effect={IconEffects.Appear} {...firstEntrance}>
        <SvgXml xml={stateArtwork[kind][scheme]} width={dimension} height={dimension} />
      </AnimatedIcon>
    </View>
  );
}
