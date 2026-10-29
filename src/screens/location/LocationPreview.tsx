import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

import { Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { PIN_REGION_DELTA, regionAround, type LatLng } from '@/src/lib/geo-egypt';

import { DARK_MAP_STYLE } from './map-style';

// =============================================================================
// LocationPreview — the static map card once a pin is set. Every gesture is
// off (and Android renders a lite-mode bitmap) so it scrolls with the form
// instead of stealing the swipe; "Change" reopens the picker.
// =============================================================================

const PREVIEW_HEIGHT = 140;

interface Props {
  pin: LatLng;
  onChange: () => void;
  onRemove: () => void;
}

export function LocationPreview({ pin, onChange, onRemove }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');

  return (
    <View
      style={{
        borderRadius: radius.md,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: theme.border,
        backgroundColor: theme.surface,
        overflow: 'hidden',
      }}
    >
      <View pointerEvents="none" style={{ height: PREVIEW_HEIGHT }}>
        <MapView
          style={StyleSheet.absoluteFill}
          region={regionAround(pin, PIN_REGION_DELTA)}
          liteMode={Platform.OS === 'android'}
          scrollEnabled={false}
          zoomEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
          toolbarEnabled={false}
          userInterfaceStyle={theme.scheme}
          customMapStyle={
            Platform.OS === 'android' && theme.scheme === 'dark' ? DARK_MAP_STYLE : undefined
          }
        >
          <Marker coordinate={{ latitude: pin.lat, longitude: pin.lng }} pinColor={theme.accent} />
        </MapView>
      </View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: space[4],
          paddingVertical: space[3],
          gap: space[3],
        }}
      >
        <Text variant="caption" tone="secondary" style={{ flexShrink: 1 }}>
          {t('location.pinSet')}
        </Text>
        <View style={{ flexDirection: 'row', gap: space[4] }}>
          <Pressable onPress={onRemove} hitSlop={8} accessibilityRole="button">
            <Text variant="label" tone="danger" weight="600">
              {t('location.removePin')}
            </Text>
          </Pressable>
          <Pressable onPress={onChange} hitSlop={8} accessibilityRole="button">
            <Text variant="label" tone="accent" weight="600">
              {t('location.changePin')}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
