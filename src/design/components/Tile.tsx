import { Image, type ImageSource } from 'expo-image';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { MaterialSurface } from '@/components/ui/chrome-material';

import { radius, space } from '../tokens';
import { useTheme } from '../theme';
import { usePressFeedback } from './Ripple';
import { Text } from './Text';

// =============================================================================
// Tile — a card in a two-column grid (DESIGN.md, Shared parts): the `card`
// glass tone at radius 20, a photo (radius 14, 105 high) and up to three
// short lines under it. Tapped as a whole: one button, one spoken label.
// Pressed: the pressed fill, a ripple and a slight scale (motion allowed).
// =============================================================================

const PHOTO_HEIGHT = 105;

export interface TileProps {
  title: string;
  /** The second line (category · city). */
  subtitle?: string;
  /** The third line (a status). */
  meta?: string;
  image?: ImageSource | number;
  onPress: () => void;
  /** Spoken instead of the joined lines. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** A single tile standing alone may own glass. Never in a grid or list. */
  glass?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Tile({
  title,
  subtitle,
  meta,
  image,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  glass = false,
  style,
}: TileProps) {
  const theme = useTheme();
  const press = usePressFeedback(radius.tile);
  return (
    <Animated.View style={[press.style, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? [title, subtitle, meta].filter(Boolean).join(', ')}
        accessibilityHint={accessibilityHint}
        onPress={onPress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
      >
        {({ pressed }) => (
          <MaterialSurface
            tone="card"
            shadow="card"
            pressed={pressed}
            ownGlass={glass}
            cornerRadius={radius.tile}
            style={{ padding: space[2], gap: space[1] }}
          >
            {image !== undefined ? (
              <Image
                source={image}
                contentFit="cover"
                accessible={false}
                style={{ height: PHOTO_HEIGHT, borderRadius: radius.media, backgroundColor: theme.chip }}
              />
            ) : null}
            <View style={{ paddingHorizontal: 3, paddingBottom: 3, gap: 2 }}>
              <Text variant="rowTitle" numberOfLines={2}>
                {title}
              </Text>
              {subtitle ? (
                <Text variant="footnote" tone="secondary" numberOfLines={1}>
                  {subtitle}
                </Text>
              ) : null}
              {meta ? (
                <Text variant="footnote" tone="secondary" numberOfLines={1}>
                  {meta}
                </Text>
              ) : null}
            </View>
            {press.layer}
          </MaterialSurface>
        )}
      </Pressable>
    </Animated.View>
  );
}
