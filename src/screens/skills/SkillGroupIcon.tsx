import { View } from 'react-native';

import { IconSymbol, type IconSymbolName } from '@/components/ui/icon-symbol';
import { useTheme } from '@/src/design/theme';

// =============================================================================
// SkillGroupIcon — the leading glyph on a skill group's header.
// -----------------------------------------------------------------------------
// The taxonomy carries an emoji per group; DESIGN.md bans emoji as icons
// (they draw differently on every platform), so each group id maps to an SF
// Symbol (Material on Android) in secondary ink. Decorative: the group name
// beside it says the same thing, so it is hidden from assistive tech. An id
// with no glyph renders nothing rather than a wrong one.
// =============================================================================

const GROUP_SYMBOLS: Readonly<Record<string, IconSymbolName>> = {
  perform: 'theatermasks',
  talk: 'mic',
  move: 'figure.dance',
  sport: 'soccerball',
  music: 'music.note',
  drive: 'car',
  work: 'wrench.and.screwdriver',
  school: 'backpack',
};

const ICON_SIZE = 20;

export function SkillGroupIcon({ groupId }: { readonly groupId: string }) {
  const theme = useTheme();
  const name = GROUP_SYMBOLS[groupId];
  if (!name) return null;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <IconSymbol name={name} size={ICON_SIZE} color={theme.text.secondary} />
    </View>
  );
}
