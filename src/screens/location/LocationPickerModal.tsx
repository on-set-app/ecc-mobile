import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, Linking, Modal, Platform, StyleSheet, View } from 'react-native';
import MapView, { type Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Button,
  KeyboardAvoider,
  SearchField,
  SheetCloseButton,
  Stack,
  Text,
  useKeyboardVisible,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import {
  PIN_REGION_DELTA,
  initialMapRegion,
  regionAround,
  type LatLng,
  type MapRegion,
} from '@/src/lib/geo-egypt';
import type { GeocodedAddress } from '@/src/lib/geo-match';
import type { PlaceResult } from '@/src/lib/place-search';

import { DARK_MAP_STYLE } from './map-style';
import { PlaceSearchResults, usePlaceSearch } from './PlaceSearch';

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
// Location permission is asked only when "Use my location" is tapped (and,
// on Android, by the search fallback — its geocoder needs it).
//
// Round 2 (decision 8): a search bar over the map. A result animates the map
// there, so the place sits under the crosshair; "Use this location" then runs
// the same reverse-geocode as a hand-placed pin. Touching the map closes the
// results and the keyboard.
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
const BAR_HEIGHT = 52;
const MAP_ANIMATION_MS = 400;
const SEARCH_MAX_LENGTH = 120;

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
  const keyboardVisible = useKeyboardVisible();
  const mapRef = useRef<MapView>(null);
  const [initialRegion] = useState<Region>(() => initialMapRegion(initialPin, governorate));
  const centerRef = useRef<LatLng>({
    lat: initialRegion.latitude,
    lng: initialRegion.longitude,
  });
  // The visible region biases the search toward what the producer is looking at.
  const regionRef = useRef<MapRegion>(initialRegion);
  const search = usePlaceSearch(() => regionRef.current);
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
      mapRef.current?.animateToRegion(regionAround(here, PIN_REGION_DELTA), MAP_ANIMATION_MS);
    } catch {
      // Location services off, or no fix in time. The map still works.
      if (activeRef.current) setNotice({ kind: 'failed' });
    } finally {
      if (activeRef.current) setLocating(false);
    }
  };

  const pickPlace = (place: PlaceResult) => {
    Keyboard.dismiss();
    search.close(place.name);
    const here = { lat: place.lat, lng: place.lng };
    centerRef.current = here;
    mapRef.current?.animateToRegion(regionAround(here, PIN_REGION_DELTA), MAP_ANIMATION_MS);
  };

  const collapseSearch = () => {
    Keyboard.dismiss();
    if (search.open) search.close();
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
      {/* Bar: the round close button (Cancel) leading, the title centred (R-05). Drawn because an RN
          Modal has no navigation bar of its own; it copies the native bar's
          anatomy rather than floating pills over the map. */}
      <View style={{ paddingTop: insets.top, backgroundColor: theme.bg }}>
        <View
          style={{
            minHeight: BAR_HEIGHT,
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: space[2],
          }}
        >
          <View style={{ flex: 1, alignItems: 'flex-start' }}>
            <SheetCloseButton label={t('common.cancel')} onPress={cancel} />
          </View>
          <Text variant="headline" numberOfLines={1} accessibilityRole="header" style={{ flexShrink: 1 }}>
            {t('location.pickerTitle')}
          </Text>
          <View style={{ flex: 1 }} />
        </View>
        <View style={{ paddingHorizontal: space[4], paddingBottom: space[2] }}>
          <SearchField
            value={search.query}
            onChangeText={search.onChangeQuery}
            onSubmitEditing={search.submit}
            onFocus={search.reopen}
            placeholder={t('location.searchPlaceholder')}
            clearLabel={t('location.searchClear')}
            maxLength={SEARCH_MAX_LENGTH}
          />
        </View>
      </View>

      {/* The keyboard rule (DESIGN.md, Keyboard): the map and its search
          results shrink above the keyboard and the panel rides on it. */}
      <KeyboardAvoider>
      <View style={{ flex: 1 }}>
        {/* Any touch on the map puts the search away. */}
        <View style={StyleSheet.absoluteFill} onTouchStart={collapseSearch}>
          <MapView
            ref={mapRef}
            style={StyleSheet.absoluteFill}
            initialRegion={initialRegion}
            onRegionChangeComplete={(r) => {
              centerRef.current = { lat: r.latitude, lng: r.longitude };
              regionRef.current = r;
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
        </View>

        {/* Centre pin — ink, not amber (amber is the one primary action).
            The stem's tip sits exactly on the map centre. */}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
          <View style={{ alignItems: 'center', marginBottom: PIN_HEAD + PIN_STEM }}>
            <View
              style={{
                width: PIN_HEAD,
                height: PIN_HEAD,
                borderRadius: PIN_HEAD / 2,
                backgroundColor: theme.text.primary,
                borderWidth: 3,
                borderColor: theme.surface,
              }}
            />
            <View style={{ width: 3, height: PIN_STEM, backgroundColor: theme.text.primary }} />
          </View>
        </View>

        <PlaceSearchResults search={search} onPick={pickPlace} />
      </View>

      {/* Bottom panel: the hint, any location notice, then the actions. */}
      <View
        style={{
          backgroundColor: theme.surface,
          paddingHorizontal: space[4],
          paddingTop: space[4],
          // The keyboard covers the home indicator: no double gap on it.
          paddingBottom: (keyboardVisible ? 0 : insets.bottom) + space[3],
        }}
      >
        <Stack gap={3}>
          <Text variant="footnote" tone="secondary">
            {t('location.pickerHint')}
          </Text>
          {noticeText ? (
            <Stack gap={1}>
              <Text variant="footnote" tone="danger">
                {noticeText}
              </Text>
              {notice?.kind === 'blocked' ? (
                <View style={{ alignSelf: 'flex-start' }}>
                  <Button
                    label={t('location.openSettings')}
                    variant="ghost"
                    size="sm"
                    onPress={() => void Linking.openSettings()}
                  />
                </View>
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
      </KeyboardAvoider>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
});
