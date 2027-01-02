import { ActivityIndicator, Pressable, type PressableProps, View } from 'react-native';
import Animated from 'react-native-reanimated';

import {
  AccentSurface,
  MaterialSurface,
  useCapsuleRadius,
  useSystemPressResponse,
} from '@/components/ui/chrome-material';

import {
  MIN_TOUCH_TARGET,
  color,
  size as controlSize,
  space,
  type MaterialTone,
} from '../tokens';
import { useTheme } from '../theme';
import { usePressFeedback } from './Ripple';
import { Text } from './Text';

// =============================================================================
// Button (DESIGN.md, Shared parts).
// -----------------------------------------------------------------------------
//   primary     — gold-tinted glass (AccentSurface) with a dark ink label;
//                 the gold gradient where glass is not drawn. One per
//                 screen, and glass wherever it sits.
//   secondary   — the `pageButton` tone: clear glass with an ink label on
//                 the page, its opaque twin inside a card or a sheet.
//   outline     — the same button: the action beside the primary
//                 ("Preview profile" beside "Edit profile").
//   tinted      — the plain amber `chipAccent` tone with the amber ink label.
//   ghost       — a text button: amber ink, no fill, never underlined.
//   destructive — the soft danger fill with the danger label.
//   danger      — the solid red fill with its light label: the one button
//                 that ends something at the foot of a sheet (Block,
//                 Decline offer, Cancel booking; DESIGN.md, Sheets).
//   success     — the success morph ("Saved"): green soft fill and ink.
//   media       — on a photo, inside the media panel (Welcome's Sign in):
//                 clear glass, a light rim and a white label, in every theme.
//   mediaPill   — on the photo itself (Welcome's Skip): smoked glass and a
//                 white label that holds on any photo, in every theme.
//
// What you tap on the page is glass (DESIGN.md, Materials): the primary
// always, secondary and outline on the page itself (solid in a card or a
// sheet, src/lib/material.ts). Tinted stays the plain amber tone. The media
// variants are glass over a photo: `mediaPill` on its own glass, `media` as
// its veil on the media panel's glass.
//
// A capsule: the corner radius is half the laid-out height (the chips'
// and the search field's `useCapsuleRadius`), so the ends stay round at
// every height and Dynamic Type size, and the glass draws its edge from the
// same radius. Heights sm 40, md 50, lg 53. Pressed: the pressed fill
// (or the darker amber), a ripple and a slight scale; the last two only with
// motion allowed. On its own glass the system's touch response replaces all
// three. Disabled is a state swap (chip fill, muted label), never an
// opacity fade.
// =============================================================================

type Variant =
  | 'primary'
  | 'secondary'
  | 'tinted'
  | 'outline'
  | 'ghost'
  | 'destructive'
  | 'danger'
  | 'success'
  | 'media'
  | 'mediaPill';
type Size = 'sm' | 'md' | 'lg';

interface Props extends Omit<PressableProps, 'style' | 'children'> {
  label: string;
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  fullWidth?: boolean;
  leadingIcon?: React.ReactNode;
}

const HEIGHTS: Record<Size, number> = {
  sm: controlSize.controlSm,
  md: controlSize.control,
  lg: controlSize.controlLg,
};
const PADDING: Record<Size, number> = { sm: space[3] + 2, md: space[4], lg: space[5] };

/** Variants drawn by the material, and their tone. */
const MATERIAL_VARIANTS: Partial<Record<Variant, MaterialTone>> = {
  secondary: 'pageButton',
  outline: 'pageButton',
  tinted: 'chipAccent',
  media: 'mediaButton',
  mediaPill: 'mediaPill',
};

export function Button({
  label,
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  leadingIcon,
  disabled,
  onPressIn,
  onPressOut,
  ...rest
}: Props) {
  const theme = useTheme();
  const h = HEIGHTS[size];
  const capsule = useCapsuleRadius(h);
  const corner = capsule.cornerRadius;
  const press = usePressFeedback(corner);
  const inactive = Boolean(disabled);
  // On its own glass the system answers the touch: no ripple, no scale.
  const systemPress = useSystemPressResponse(
    inactive ? undefined : variant === 'primary' ? 'goldButton' : MATERIAL_VARIANTS[variant],
    variant !== 'media',
  );

  const ink = inactive
    ? theme.text.tertiary
    : variant === 'primary'
      ? theme.accentContrast
      : variant === 'tinted' || variant === 'ghost'
        ? theme.accentText
        : variant === 'danger'
          ? theme.dangerContrast
          : variant === 'destructive'
          ? theme.danger
          : variant === 'success'
            ? theme.successInk
            : variant === 'media' || variant === 'mediaPill'
              ? color.onMedia.primary
              : theme.text.primary;

  const box = {
    minHeight: h,
    paddingHorizontal: PADDING[size],
    paddingVertical: space[2],
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: space[2],
  } as const;

  const content = loading ? (
    <ActivityIndicator size="small" color={ink} />
  ) : (
    <>
      {leadingIcon ? <View>{leadingIcon}</View> : null}
      {/* One line; long translations shrink slightly instead of clipping
          when the button is constrained (half width). */}
      <Text
        variant={size === 'sm' ? 'subhead' : 'label'}
        weight="700"
        compact
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.85}
        style={{ flexShrink: 1, textAlign: 'center', color: ink }}
      >
        {label}
      </Text>
    </>
  );

  const surface = (pressed: boolean) => {
    const tone = MATERIAL_VARIANTS[variant];
    if (variant === 'primary') {
      return (
        <AccentSurface
          pressed={pressed}
          disabled={inactive}
          interactive
          shadow="float"
          cornerRadius={corner}
          onLayout={capsule.onLayout}
          style={box}
        >
          {content}
          {systemPress ? null : press.layer}
        </AccentSurface>
      );
    }
    if (tone && !inactive) {
      return (
        <MaterialSurface
          tone={tone}
          pressed={pressed}
          interactive
          // `media` always sits on the media panel's glass: it draws its veil there.
          ownGlass={variant !== 'media'}
          cornerRadius={corner}
          onLayout={capsule.onLayout}
          style={box}
        >
          {content}
          {systemPress ? null : press.layer}
        </MaterialSurface>
      );
    }
    const fill = inactive
      ? variant === 'ghost'
        ? 'transparent'
        : theme.chip
      : variant === 'danger'
        ? theme.danger
        : variant === 'destructive'
        ? theme.dangerSoft
        : variant === 'success'
          ? theme.successSoft
          : pressed
            ? theme.pressedFill
            : 'transparent';
    return (
      <View onLayout={capsule.onLayout} style={[box, { borderRadius: corner, backgroundColor: fill }]}>
        {content}
        {press.layer}
      </View>
    );
  };

  return (
    <Animated.View style={[press.style, fullWidth && { alignSelf: 'stretch' }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: Boolean(disabled || loading), busy: loading }}
        disabled={disabled || loading}
        onPressIn={(e) => {
          if (!systemPress) press.onPressIn(e);
          onPressIn?.(e);
        }}
        onPressOut={(e) => {
          press.onPressOut();
          onPressOut?.(e);
        }}
        hitSlop={h < MIN_TOUCH_TARGET ? (MIN_TOUCH_TARGET - h) / 2 : undefined}
        {...rest}
      >
        {({ pressed }) => surface(pressed)}
      </Pressable>
    </Animated.View>
  );
}
