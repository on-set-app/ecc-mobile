import { ActivityIndicator, Pressable, type PressableProps, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { AccentSurface, MaterialSurface } from '@/components/ui/chrome-material';

import {
  MIN_TOUCH_TARGET,
  color,
  radius,
  size as controlSize,
  space,
  type GlassTone,
} from '../tokens';
import { useTheme } from '../theme';
import { usePressFeedback } from './Ripple';
import { Text } from './Text';

// =============================================================================
// Button (DESIGN.md, Shared parts).
// -----------------------------------------------------------------------------
//   primary     — the amber gradient (AccentSurface) with a dark ink label.
//                 One per screen.
//   secondary   — the `button` glass tone, ink label.
//   outline     — the same glass button: the action beside the primary
//                 ("Preview profile" beside "Edit profile").
//   tinted      — the amber `chipAccent` tone with the amber ink label.
//   ghost       — a text button: amber ink, no fill, never underlined.
//   destructive — the soft danger fill with the danger label.
//   success     — the success morph ("Saved"): green soft fill and ink.
//   media       — on a photo, inside the media panel (Welcome's Sign in):
//                 clear glass, a light rim and a white label, in every theme.
//   mediaPill   — on the photo itself (Welcome's Skip): smoked glass and a
//                 white label that holds on any photo, in every theme.
//
// Buttons sit in rows and cards (an Apply in every role row), so a button
// never mounts its own glass view: it draws the tone's veil where glass is
// allowed. `glass` opts one in, for a lone button standing on a screen.
//
// Pill radius (25), heights sm 40, md 50, lg 53. Pressed: the pressed fill
// (or the darker amber), a ripple and a slight scale; the last two only with
// motion allowed. Disabled is a state swap (chip fill, muted label), never an
// opacity fade.
// =============================================================================

type Variant =
  | 'primary'
  | 'secondary'
  | 'tinted'
  | 'outline'
  | 'ghost'
  | 'destructive'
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
  /** A lone button standing on a screen may own glass. Never in a row or list. */
  glass?: boolean;
}

const HEIGHTS: Record<Size, number> = {
  sm: controlSize.controlSm,
  md: controlSize.control,
  lg: controlSize.controlLg,
};
const PADDING: Record<Size, number> = { sm: space[3] + 2, md: space[4], lg: space[5] };

/** Variants drawn on a glass tone. */
const GLASS_VARIANTS: Partial<Record<Variant, GlassTone>> = {
  secondary: 'button',
  outline: 'button',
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
  glass = false,
  disabled,
  onPressIn,
  onPressOut,
  ...rest
}: Props) {
  const theme = useTheme();
  const corner = radius.button;
  const press = usePressFeedback(corner);
  const h = HEIGHTS[size];
  const inactive = Boolean(disabled);

  const ink = inactive
    ? theme.text.tertiary
    : variant === 'primary'
      ? theme.accentContrast
      : variant === 'tinted' || variant === 'ghost'
        ? theme.accentText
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
    const tone = GLASS_VARIANTS[variant];
    if (variant === 'primary') {
      return (
        <AccentSurface pressed={pressed} disabled={inactive} shadow="float" cornerRadius={corner} style={box}>
          {content}
          {press.layer}
        </AccentSurface>
      );
    }
    if (tone && !inactive) {
      return (
        <MaterialSurface tone={tone} pressed={pressed} ownGlass={glass} cornerRadius={corner} style={box}>
          {content}
          {press.layer}
        </MaterialSurface>
      );
    }
    const fill = inactive
      ? variant === 'ghost'
        ? 'transparent'
        : theme.chip
      : variant === 'destructive'
        ? theme.dangerSoft
        : variant === 'success'
          ? theme.successSoft
          : pressed
            ? theme.pressedFill
            : 'transparent';
    return (
      <View style={[box, { borderRadius: corner, backgroundColor: fill }]}>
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
          press.onPressIn(e);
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
