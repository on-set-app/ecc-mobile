import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RoundButton } from '@/src/design/components';
import { BackChevronGlyph } from '@/src/design/icons/glyphs';
import { MoreIcon } from '@/src/design/icons/MoreIcon';
import { size, space } from '@/src/design/tokens';
import { floatingTopBarFrame, type FloatingTopBarFrame } from '@/src/lib/floating-chrome';

// =============================================================================
// DetailTopBar — the round buttons floating at the top of a detail screen
// (RoleDetail board): Back on the leading edge, then share / more on the
// trailing edge when the screen has them. They float over the scroll view
// (the page beneath stays solid), so the screen hides the navigation bar
// and pads its content with useDetailTopInset(). The edge swipe still goes
// back: the stack keeps its gesture.
//
// Built from the chrome kit's RoundButton only; glass stays in the kit.
// =============================================================================

function useDetailTopFrame(): FloatingTopBarFrame {
  const { top, left, right } = useSafeAreaInsets();
  return useMemo(
    () => floatingTopBarFrame({ safeAreaTop: top, safeAreaLeft: left, safeAreaRight: right }),
    [top, left, right],
  );
}

/** Top padding for the scroll content under the floating round buttons. */
export function useDetailTopInset(): number {
  return useDetailTopFrame().contentPaddingTop;
}

export interface DetailTopBarProps {
  onBack: () => void;
  /** Trailing round buttons (DetailMoreButton, share), in reading order. */
  trailing?: ReactNode;
}

/** Render as the last children of the screen's root view, after the scroll view. */
export function DetailTopBar({ onBack, trailing }: DetailTopBarProps) {
  const { t } = useTranslation();
  const frame = useDetailTopFrame();
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        top: frame.top,
        start: frame.sideInset,
        end: frame.sideInset,
        height: frame.height,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      <RoundButton accessibilityLabel={t('common.back')} mirrored onPress={onBack}>
        {({ color }) => <BackChevronGlyph size={size.iconLg} color={color} />}
      </RoundButton>
      {trailing ? (
        <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
          {trailing}
        </View>
      ) : null}
    </View>
  );
}

/** The round "…" opening a screen's overflow actions. */
export function DetailMoreButton({ onPress, disabled }: { onPress: () => void; disabled?: boolean }) {
  const { t } = useTranslation();
  return (
    <RoundButton accessibilityLabel={t('block.moreA11y')} onPress={onPress} disabled={disabled}>
      {({ color }) => <MoreIcon size={size.iconLg} color={color} />}
    </RoundButton>
  );
}
