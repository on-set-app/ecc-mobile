// Fallback for using MaterialIcons on Android and web.

import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { type AnimationSpec, SymbolWeight } from 'expo-symbols';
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
  'paperplane.fill': 'send',
  'chevron.right': 'chevron-right',
  // The applicant page's "…": previous and next applicant, Remove from shortlist.
  'chevron.up': 'keyboard-arrow-up',
  'chevron.down': 'keyboard-arrow-down',
  'arrow.uturn.backward': 'undo',
  'person.fill': 'person',
  'pencil': 'edit',
  'checkmark.seal.fill': 'verified',
  'magnifyingglass': 'search',
  // The search field's clear button.
  'xmark.circle.fill': 'cancel',
  'calendar': 'calendar-today',
  // Material Icons has no outline twin for most of these.
  'film': 'movie',
  'folder': 'folder',
  'bubble.left': 'chat',
  'person.crop.circle': 'account-circle',
  // Skill group icons: every SKILL_GROUP_ICON_OPTIONS value the admin can
  // pick (src/shared/taxonomy/skill-taxonomy.ts). SkillGroupIcon only
  // compiles while each option has a mapping here.
  'theatermasks': 'theater-comedy',
  'mic': 'mic',
  'play': 'play-arrow',
  'figure.dance': 'directions-run',
  'soccerball': 'sports-soccer',
  'music.note': 'music-note',
  'car': 'directions-car',
  'wrench.and.screwdriver': 'handyman',
  'backpack': 'backpack',
  'globe': 'public',
  'figure.run': 'directions-run',
  'dumbbell': 'fitness-center',
  'figure.martial.arts': 'sports-martial-arts',
  'figure.pool.swim': 'pool',
  'guitars': 'library-music',
  'paintbrush': 'brush',
  'paintpalette': 'palette',
  'camera': 'photo-camera',
  'fork.knife': 'restaurant',
  'scissors': 'content-cut',
  'pawprint': 'pets',
  'airplane': 'flight',
  'bicycle': 'directions-bike',
  'sailboat': 'sailing',
  'gamecontroller': 'sports-esports',
  'book': 'menu-book',
  'star': 'star',
  'sparkles': 'auto-awesome',
  'heart': 'favorite',
  'person.2': 'people',
  // Project settings rows; Finish uses 'checkmark.circle' below.
  'plus': 'add',
  'gearshape': 'settings',
  'link': 'link',
  // The docks' Not this time and Share.
  'xmark': 'close',
  'square.and.arrow.up': 'ios-share',
  'line.3.horizontal.decrease': 'filter-list',
  // Settings, privacy, support and notification rows.
  'bell': 'notifications-none',
  'iphone': 'smartphone',
  'moon': 'dark-mode',
  'lock': 'lock-outline',
  'eye': 'visibility',
  'eye.slash': 'visibility-off',
  'exclamationmark.triangle': 'warning-amber',
  'hand.raised': 'block',
  // The chat's Conversation sheet (pin, send an offer).
  'pin': 'push-pin',
  'paperplane': 'send',
  'flag': 'outlined-flag',
  'doc.text': 'description',
  'questionmark.circle': 'help-outline',
  'info.circle': 'info-outline',
  'rectangle.portrait.and.arrow.right': 'logout',
  // Talent screens: the row icons of Up next, the timeline and the shoot.
  'clock': 'schedule',
  'phone': 'phone',
  'checkmark.circle': 'check-circle-outline',
  'number': 'tag',
  // Producer casting screens: invitations, bookings and notes.
  'checkmark': 'check',
  // The project board's select dock: Compare.
  'square.split.2x1': 'compare',
  'note.text': 'sticky-note-2',
  // A chat message's long-press menu (Reply uses 'arrow.uturn.backward', Edit 'pencil').
  'trash': 'delete-outline',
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
  /** iOS only (SF Symbol effect); ignored by this Material Icons fallback. */
  animationSpec?: AnimationSpec;
}) {
  return <MaterialIcons color={color as string} size={size} name={MAPPING[name]} style={style} />;
}
