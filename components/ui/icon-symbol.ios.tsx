import { type AnimationSpec, SymbolView, SymbolViewProps, SymbolWeight } from 'expo-symbols';
import { ColorValue, StyleProp, ViewStyle } from 'react-native';

export function IconSymbol({
  name,
  size = 24,
  color,
  style,
  weight = 'regular',
  animationSpec,
}: {
  name: SymbolViewProps['name'];
  size?: number;
  color: ColorValue;
  style?: StyleProp<ViewStyle>;
  weight?: SymbolWeight;
  /**
   * SF Symbol effect. expo-symbols replays it on every prop update while it
   * is set, so pass it only for the moment the effect should play.
   */
  animationSpec?: AnimationSpec;
}) {
  return (
    <SymbolView
      weight={weight}
      tintColor={color}
      resizeMode="scaleAspectFit"
      name={name}
      animationSpec={animationSpec}
      style={[
        {
          width: size,
          height: size,
        },
        style,
      ]}
    />
  );
}
