import type { MapStyleElement } from 'react-native-maps';

// Google Maps (Android) has no system dark mode of its own; iOS Apple Maps
// follows `userInterfaceStyle` instead. A short night palette keyed to the
// dark surface tones so the map does not glare out of a dark screen.
export const DARK_MAP_STYLE: MapStyleElement[] = [
  { elementType: 'geometry', stylers: [{ color: '#1d1f24' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#9aa0a6' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1d1f24' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2c2f36' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#3a3e47' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0f1720' }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#24272d' }] },
  { featureType: 'transit', elementType: 'geometry', stylers: [{ color: '#24272d' }] },
];
