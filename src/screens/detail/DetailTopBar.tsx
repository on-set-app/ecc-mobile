import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  ActionMenu,
  FLOATING_CHROME_LAYER,
  GlassGroup,
  RoundButton,
  StatusBarBackdrop,
  type ConfirmSheetAction,
} from '@/src/design/components';
import { BackChevronGlyph } from '@/src/design/icons/glyphs';
import { MoreIcon } from '@/src/design/icons/MoreIcon';
import { size, space } from '@/src/design/tokens';
import { floatingTopBarFrame, type FloatingTopBarFrame } from '@/src/lib/floating-chrome';

// =============================================================================
// DetailTopBar — the round buttons floating at the top of a detail screen
// (RoleDetail board): Back on the leading edge, then share / more on the
// trailing edge when the screen has them. They float over the scroll view
// (the page beneath stays solid), so the screen hides the navigation bar
// and pads its content with useDetailTopInset().
//
// Render it as the FIRST child of the screen's root view, before the scroll
// view: VoiceOver and TalkBack then reach Back first, as they would the
// native header's. It stays drawn above the content by zIndex (iOS, web) and
// elevation (Android) on the kit's FLOATING_CHROME_LAYER. It brings the
// kit's solid StatusBarBackdrop behind the status bar, so scrolled content
// never runs under the clock, and the Android hardware back with the same no-history fallback as the round Back
// (useDetailHardwareBack). The edge swipe still goes back: the stack keeps
// its gesture.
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

/**
 * Android hardware back on a screen with the round Back: with history the
 * stack pops as usual; without it (cold start from a notification or a
 * link) it runs `onBack`, the same safeBack fallback the round Back uses,
 * instead of leaving the app.
 */
export function useDetailHardwareBack(onBack: () => void): void {
  const router = useRouter();
  const onBackRef = useRef(onBack);
  useEffect(() => {
    onBackRef.current = onBack;
  }, [onBack]);
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (router.canGoBack()) return false;
        onBackRef.current();
        return true;
      });
      return () => sub.remove();
    }, [router]),
  );
}

export interface DetailTopBarProps {
  onBack: () => void;
  /** Trailing round buttons (DetailMoreButton, share), in reading order. */
  trailing?: ReactNode;
}

/** Render as the first child of the screen's root view, before the scroll view. */
export function DetailTopBar({ onBack, trailing }: DetailTopBarProps) {
  const { t } = useTranslation();
  const frame = useDetailTopFrame();
  useDetailHardwareBack(onBack);
  return (
    <>
      <StatusBarBackdrop />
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
          // Above the scroll content on both platforms (Android orders
          // siblings by elevation first); no fill, so no shadow shows.
          zIndex: FLOATING_CHROME_LAYER,
          elevation: FLOATING_CHROME_LAYER,
        }}
      >
        <RoundButton accessibilityLabel={t('common.back')} mirrored onPress={onBack}>
          {({ color }) => <BackChevronGlyph size={size.iconLg} color={color} />}
        </RoundButton>
        {trailing ? (
          <GlassGroup pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
            {trailing}
          </GlassGroup>
        ) : null}
      </View>
    </>
  );
}

/** The round "…" opening a screen's overflow actions. */
export function DetailMoreButton({
  title,
  actions,
  disabled,
}: {
  title: string;
  actions: readonly ConfirmSheetAction[];
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const button = (
    <RoundButton accessibilityLabel={t('block.moreA11y')} disabled={disabled}>
      {({ color }) => <MoreIcon size={size.iconLg} color={color} />}
    </RoundButton>
  );
  // The "…" menu grows from the button; a disabled button opens nothing.
  if (disabled) return button;
  return (
    <ActionMenu title={title} actions={actions}>
      {button}
    </ActionMenu>
  );
}
