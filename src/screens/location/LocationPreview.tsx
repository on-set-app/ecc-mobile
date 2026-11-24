import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

import { Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import { PIN_REGION_DELTA, regionAround, type LatLng } from '@/src/lib/geo-egypt';

import { DARK_MAP_STYLE } from './map-style';

// =============================================================================
// LocationPreview — the static map card once a pin is set. Every gesture is
// off (and Android renders a lite-mode bitmap) so it scrolls with the form
// instead of stealing the swipe; "Change" reopens the picker.
//
// Round 2 (decision 7): the pin's street line — read from its reverse geocode,
// never typed — is the caption, so the producer sees what booked talent get.
// =============================================================================

const PREVIEW_HEIGHT = 140;

interface Props {
  pin: LatLng;
  /** The pin's street line; null when the geocode named none. */
  address?: string | null;
  onChange: () => void;
  onRemove: () => void;
}

export function LocationPreview({ pin, address = null, onChange, onRemove }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');

  return (
    <View
      style={{
        borderRadius: radius.lg,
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
          {/* The system's own marker colour — never amber (amber is the one
              primary action on the screen). */}
          <Marker coordinate={{ latitude: pin.lat, longitude: pin.lng }} />
        </MapView>
      </View>
      {address ? (
        <Text variant="callout" style={{ paddingHorizontal: space[4], paddingTop: space[3] }}>
          {address}
        </Text>
      ) : null}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingStart: space[4],
          paddingEnd: space[2],
          gap: space[2],
        }}
      >
        <Text variant="footnote" tone="secondary" style={{ flex: 1 }}>
          {t('location.pinSet')}
        </Text>
        <TextAction label={t('location.removePin')} tone="danger" onPress={onRemove} />
        <TextAction label={t('location.changePin')} tone="accent" onPress={onChange} />
      </View>
    </View>
  );
}

/** A plain text action (never underlined) with a full 48 pt hit box. */
function TextAction({
  label,
  tone,
  onPress,
}: {
  label: string;
  tone: 'danger' | 'accent';
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', paddingHorizontal: space[2] }}
    >
      <Text variant="label" tone={tone}>
        {label}
      </Text>
    </Pressable>
  );
}
