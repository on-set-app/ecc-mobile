import type { ReactElement } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { IconEffects } from '@/src/lib/icon-motion';

import { AnimatedIcon, useFirstEntrance } from '../components/AnimatedIcon';
import { useTheme } from '../theme';
import { pageArtwork } from './page-artwork.generated';
import {
  PAGE_ILLUSTRATION_SIZE,
  PAGE_ILLUSTRATION_TITLE_GAP,
  resolvePageIllustrationSize,
} from './page-illustration-size';

type PageIllustrationKind = keyof typeof pageArtwork;
type PageIllustrationAlign = 'start' | 'center';

interface Props {
  kind: PageIllustrationKind;
  /** 'start' above start-aligned titles (the right edge in Arabic), 'center' on centred status pages. */
  align?: PageIllustrationAlign;
  /**
   * Play one gentle entrance when the art mounts. Off by default: page art
   * is decoration. Only a success screen, which the person reaches by
   * finishing something (a project sent for review), turns it on
   * (docs/design/motion-guideline.md). Never moves under Reduce Motion.
   */
  entrance?: boolean;
}

const ALIGN_SELF = { start: 'flex-start', center: 'center' } as const;

/**
 * The edge the art is drawn at in the current window (88, or 72 when compact),
 * or null when it is hidden (accessibility text sizes, short / landscape windows).
 */
function usePageIllustrationSize(): number | null {
  const { width, height, fontScale } = useWindowDimensions();
  return resolvePageIllustrationSize({ width, height, fontScale }, PAGE_ILLUSTRATION_SIZE);
}

/**
 * A small Between takes scene above a page title (decision 11). The design
 * has no illustrations, so this is on its way out: only the screens awaiting
 * their own rewrite still draw it (page-illustration-usage.test.ts holds the
 * list). The page title carries the meaning:
 * this view is decorative, hidden from assistive tech, ignores touches and is
 * never mirrored in RTL (only its position follows the layout direction).
 * Returns null at accessibility text sizes and in short / landscape windows.
 */
function PageIllustration({
  kind,
  align = 'start',
  entrance = false,
}: Props) {
  const { scheme } = useTheme();
  const dimension = usePageIllustrationSize();
  // Hiding the art (null size) and showing it again on rotate must not replay.
  const firstEntrance = useFirstEntrance(entrance);
  if (dimension === null) return null;
  const art = <SvgXml xml={pageArtwork[kind][scheme]} width={dimension} height={dimension} />;

  return (
    <View
      accessible={false}
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={{ width: dimension, height: dimension, alignSelf: ALIGN_SELF[align], flexShrink: 0 }}
    >
      {entrance ? (
        <AnimatedIcon effect={IconEffects.Appear} {...firstEntrance}>
          {art}
        </AnimatedIcon>
      ) : (
        art
      )}
    </View>
  );
}

interface WithPageIllustrationProps extends Props {
  /**
   * The page title, or the title group (title + sub in their own Stack), or on
   * pages whose title lives in the native / sheet header, the first content
   * element. One element: the gap only belongs between the art and it.
   */
  children: ReactElement;
}

/**
 * The page art directly above the page's title with the shared
 * PAGE_ILLUSTRATION_TITLE_GAP, so every page spaces it the same way whatever
 * gap its own container uses. When the art is hidden the gap goes with it.
 */
export function WithPageIllustration({ children, ...art }: WithPageIllustrationProps) {
  return (
    <View style={{ gap: PAGE_ILLUSTRATION_TITLE_GAP }}>
      <PageIllustration {...art} />
      {children}
    </View>
  );
}
