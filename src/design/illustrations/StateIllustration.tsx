import { View, useWindowDimensions } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { useTheme } from '../theme';
import { stateArtwork } from './state-artwork.generated';

type StateIllustrationKind = keyof typeof stateArtwork;

interface Props {
  kind: StateIllustrationKind;
  size?: number;
}

/**
 * Approved Between takes artwork. The existing state copy carries its meaning;
 * this view is decorative, doesn't capture touches, and never mirrors in RTL.
 * Still frames preserve the current flows and respect Reduce Motion by default.
 */
export function StateIllustration({ kind, size = 144 }: Props) {
  const { scheme } = useTheme();
  const { width, height, fontScale } = useWindowDimensions();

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
      <SvgXml xml={stateArtwork[kind][scheme]} width={dimension} height={dimension} />
    </View>
  );
}
