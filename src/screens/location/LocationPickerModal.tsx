import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import MapView, { type Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Stack, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { PIN_REGION_DELTA, initialMapRegion, regionAround, type LatLng } from '@/src/lib/geo-egypt';
import type { GeocodedAddress } from '@/src/lib/geo-match';

import { DARK_MAP_STYLE } from './map-style';

// =============================================================================
// LocationPickerModal — "Pin + auto-fill" (production round 1, decision 2).
// -----------------------------------------------------------------------------
// A full-screen map with a fixed centre crosshair: the producer pans the map
// under the pin rather than dragging a marker. Dragging a marker on a phone
// means holding a target the size of a fingertip while also covering it with
// that fingertip; panning the map does not, and onRegionChangeComplete gives
// one clean read of the centre when the gesture ends.
//
// A plain RN Modal (not a route) so the result goes straight back to the
// screen that opened it, with no param round-trip. Default map provider —
// Apple Maps on iOS, Google on Android — which Expo Go ships without a key.
// Location permission is asked only when "Use my location" is tapped.
// =============================================================================

export interface PickedLocation extends LatLng {
  /** The OS reverse-geocode of the pin, or null if it failed / found nothing. */
  address: GeocodedAddress | null;
}

interface Props {
  visible: boolean;
  initialPin: LatLng | null;
  /** Taxonomy governorate the map should open on when there is no pin yet. */
  governorate: string | null;
  onCancel: () => void;
  onConfirm: (picked: PickedLocation) => void;
}

/** ~11 cm — more precision than a shoot address needs or a phone GPS has. */
const COORD_DECIMALS = 6;
const round = (n: number): number => Number(n.toFixed(COORD_DECIMALS));

const PIN_HEAD = 28;
const PIN_STEM = 14;

type Notice = { kind: 'denied' | 'blocked' | 'failed' } | null;

export function LocationPickerModal({ visible, onCancel, ...rest }: Props) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      {/* Mounted per open, so the map re-centres on the current pin or
          governorate each time without an effect resetting state. */}
      {visible ? <PickerBody onCancel={onCancel} {...rest} /> : null}
    </Modal>
  );
}

function PickerBody({ initialPin, governorate, onCancel, onConfirm }: Omit<Props, 'visible'>) {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const insets = useSafeAreaInsets();
  const mapRef = useRef<MapView>(null);
  const [initialRegion] = useState<Region>(() => initialMapRegion(initialPin, governorate));
  const centerRef = useRef<LatLng>({
    lat: initialRegion.latitude,
    lng: initialRegion.longitude,
  });
  const [locating, setLocating] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  // False once the picker is cancelled or unmounted. Both async flows check
  // it after every await: a reverse-geocode still in flight when the producer
  // taps Cancel must not apply the pin, and nothing may setState afterwards.
  const activeRef = useRef(true);
  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
    };
  }, []);

  const cancel = () => {
    activeRef.current = false;
    onCancel();
  };

  const locateMe = async () => {
    setNotice(null);
    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!activeRef.current) return;
      if (perm.status !== Location.PermissionStatus.GRANTED) {
        setNotice({ kind: perm.canAskAgain ? 'denied' : 'blocked' });
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      if (!activeRef.current) return;
      const here = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      centerRef.current = here;
      mapRef.current?.animateToRegion(regionAround(here, PIN_REGION_DELTA), 400);
    } catch {
      // Location services off, or no fix in time. The map still works.
      if (activeRef.current) setNotice({ kind: 'failed' });
    } finally {
      if (activeRef.current) setLocating(false);
    }
  };

  const confirm = async () => {
    const center = centerRef.current;
    const lat = round(center.lat);
    const lng = round(center.lng);
    setConfirming(true);
    let address: GeocodedAddress | null = null;
    try {
      const results = await Location.reverseGeocodeAsync({
        latitude: lat,
        longitude: lng,
      });
      address = results[0] ?? null;
    } catch {
      // Offline or rate-limited geocoder: keep the pin, skip the auto-fill.
      address = null;
    }
    // Cancelled (or closed) while the geocoder was working: drop the result.
    if (!activeRef.current) return;
    setConfirming(false);
    onConfirm({ lat, lng, address });
  };

  const noticeText =
    notice?.kind === 'denied'
      ? t('location.permissionDenied')
      : notice?.kind === 'blocked'
        ? t('location.permissionBlocked')
        : notice?.kind === 'failed'
          ? t('location.locateFailed')
          : null;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialRegion={initialRegion}
        onRegionChangeComplete={(r) => {
          centerRef.current = { lat: r.latitude, lng: r.longitude };
        }}
        userInterfaceStyle={theme.scheme}
        customMapStyle={
          Platform.OS === 'android' && theme.scheme === 'dark' ? DARK_MAP_STYLE : undefined
        }
        showsUserLocation={false}
        toolbarEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
      />

      {/* Centre crosshair — the stem's tip sits exactly on the map centre. */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
        <View style={{ alignItems: 'center', marginBottom: PIN_HEAD + PIN_STEM }}>
          <View
            style={{
              width: PIN_HEAD,
              height: PIN_HEAD,
              borderRadius: PIN_HEAD / 2,
              backgroundColor: theme.accent,
              borderWidth: 3,
              borderColor: theme.accentContrast,
            }}
          />
          <View
            style={{
              width: 3,
              height: PIN_STEM,
              backgroundColor: theme.accent,
            }}
          />
        </View>
      </View>

      {/* Top bar */}
      <View
        style={{
          position: 'absolute',
          top: insets.top + space[2],
          start: space[4],
          end: space[4],
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Pressable
          onPress={cancel}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('common.cancel')}
          style={[styles.pill, { backgroundColor: theme.surface }]}
        >
          <Text variant="label" tone="primary" weight="600">
            {t('common.cancel')}
          </Text>
        </Pressable>
        <View style={[styles.pill, { backgroundColor: theme.surface }]}>
          <Text variant="label" tone="primary" weight="600">
            {t('location.pickerTitle')}
          </Text>
        </View>
      </View>

      {/* Bottom card */}
      <View
        style={{
          position: 'absolute',
          start: 0,
          end: 0,
          bottom: 0,
          backgroundColor: theme.surface,
          borderTopLeftRadius: radius.lg,
          borderTopRightRadius: radius.lg,
          paddingHorizontal: space[5],
          paddingTop: space[4],
          paddingBottom: insets.bottom + space[4],
        }}
      >
        <Stack gap={3}>
          <Text variant="body" tone="secondary">
            {t('location.pickerHint')}
          </Text>
          {noticeText ? (
            <Stack gap={2}>
              <Text variant="caption" tone="danger">
                {noticeText}
              </Text>
              {notice?.kind === 'blocked' ? (
                <Button
                  label={t('location.openSettings')}
                  variant="ghost"
                  size="sm"
                  onPress={() => void Linking.openSettings()}
                />
              ) : null}
            </Stack>
          ) : null}
          <Button
            label={t('location.useMyLocation')}
            variant="secondary"
            size="md"
            fullWidth
            loading={locating}
            disabled={confirming}
            onPress={() => void locateMe()}
          />
          <Button
            label={t('location.confirmPin')}
            variant="primary"
            size="lg"
            fullWidth
            loading={confirming}
            disabled={locating}
            onPress={() => void confirm()}
          />
        </Stack>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  pill: {
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    borderRadius: radius.pill,
  },
});
