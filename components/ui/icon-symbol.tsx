// Fallback for using MaterialIcons on Android and web.

import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { SymbolWeight } from 'expo-symbols';
import { ComponentProps } from 'react';
import { type ColorValue, type StyleProp, type TextStyle } from 'react-native';

type IconMapping = Record<string, ComponentProps<typeof MaterialIcons>['name']>;
export type IconSymbolName = keyof typeof MAPPING;

/**
 * Add your SF Symbols to Material Icons mappings here.
 * - see Material Icons in the [Icons Directory](https://icons.expo.fyi).
 * - see SF Symbols in the [SF Symbols](https://developer.apple.com/sf-symbols/) app.
 */
const MAPPING = {
  'house.fill': 'home',
  'folder.fill': 'folder',
  'person.crop.circle.fill': 'account-circle',
  'calendar.circle.fill': 'event',
  'paperplane.fill': 'send',
  'chevron.left.forwardslash.chevron.right': 'code',
  'chevron.right': 'chevron-right',
  'person.fill': 'person',
  'pencil': 'edit',
  'film.fill': 'movie',
  // Sprint 4+: applications tab
  'checkmark.seal.fill': 'verified',
  // Sprint 6: messages tab
  'bubble.left.fill': 'chat',
  // Sprint 6 polish: producer bookings tab
  'calendar.badge.checkmark': 'event-available',
  // Talent Search sprint: producer Discover tab
  'magnifyingglass': 'search',
  // ON-SET 2: the search field's clear button.
  'xmark.circle.fill': 'cancel',
  // ON-SET Phase 8: the talent Home tab and the availability calendar.
  'house': 'home',
  'calendar': 'calendar-today',
  // ON-SET Phase 8: the talent Tapes tab.
  'video.fill': 'videocam',
  // Production round 2: the skill groups (the taxonomy's emoji, as glyphs).
  'theatermasks': 'theater-comedy',
  'mic': 'mic',
  'figure.dance': 'directions-run',
  'soccerball': 'sports-soccer',
  'music.note': 'music-note',
  'car': 'directions-car',
  'wrench.and.screwdriver': 'handyman',
  'backpack': 'backpack',
} satisfies IconMapping;

/**
 * An icon component that uses native SF Symbols on iOS, and Material Icons on Android and web.
 * This ensures a consistent look across platforms, and optimal resource usage.
 * Icon `name`s are based on SF Symbols and require manual mapping to Material Icons.
 */
export function IconSymbol({
  name,
  size = 24,
  color,
  style,
}: {
  name: IconSymbolName;
  size?: number;
  color: ColorValue;
  style?: StyleProp<TextStyle>;
  weight?: SymbolWeight;
}) {
  return <MaterialIcons color={color as string} size={size} name={MAPPING[name]} style={style} />;
}
