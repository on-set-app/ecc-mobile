import { View, useWindowDimensions } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { useTheme } from '../theme';
import { pageArtwork } from './page-artwork.generated';
import { PAGE_ILLUSTRATION_SIZE, resolvePageIllustrationSize } from './page-illustration-size';

export type PageIllustrationKind = keyof typeof pageArtwork;
export type PageIllustrationAlign = 'start' | 'center';

interface Props {
  kind: PageIllustrationKind;
  /** Edge in points; 88 by default, scaled down on small screens. */
  size?: number;
  /** 'start' above start-aligned titles (the right edge in Arabic), 'center' on centred status pages. */
  align?: PageIllustrationAlign;
}

const ALIGN_SELF = { start: 'flex-start', center: 'center' } as const;

/**
 * A small Between takes scene above a page title (decision 11; placement per
 * docs/illustrations/page-inventory.json). The page title carries the meaning:
 * this view is decorative, hidden from assistive tech, ignores touches and is
 * never mirrored in RTL (only its position follows the layout direction).
 * Returns null at accessibility text sizes and in short / landscape windows.
 */
export function PageIllustration({ kind, size = PAGE_ILLUSTRATION_SIZE, align = 'start' }: Props) {
  const { scheme } = useTheme();
  const { width, height, fontScale } = useWindowDimensions();

  const dimension = resolvePageIllustrationSize({ width, height, fontScale }, size);
  if (dimension === null) return null;

  return (
    <View
      accessible={false}
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={{ width: dimension, height: dimension, alignSelf: ALIGN_SELF[align], flexShrink: 0 }}
    >
      <SvgXml xml={pageArtwork[kind][scheme]} width={dimension} height={dimension} />
    </View>
  );
}
