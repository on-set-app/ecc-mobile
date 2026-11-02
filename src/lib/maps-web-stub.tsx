// Web stand-in for react-native-maps, which ships no web build. Metro swaps it
// in on web only (metro.config.js), so the browser QA build can load every
// screen. The map area renders as an empty, sized box; iOS and Android always
// get the real module.
import { forwardRef, useImperativeHandle, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

export type Region = {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
};

export type MapStyleElement = Record<string, unknown>;

// Only what the stub reads; callers are typed against the real module.
type MapViewProps = {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

type MapViewHandle = { animateToRegion: (region: Region, durationMs?: number) => void };

const MapView = forwardRef<MapViewHandle, MapViewProps>(function MapView({ style, children }, ref) {
  useImperativeHandle(ref, () => ({ animateToRegion: () => {} }), []);
  return <View style={style}>{children}</View>;
});

export function Marker(): null {
  return null;
}

export default MapView;
