import { View } from 'react-native';

import { IconSymbol, type IconSymbolName } from '@/components/ui/icon-symbol';
import { useTheme } from '@/src/design/theme';
import { isSkillGroupIcon } from '@/src/shared/taxonomy/skill-taxonomy';

// =============================================================================
// SkillGroupIcon — the leading glyph on a skill group's header.
// -----------------------------------------------------------------------------
// The group's `icon` is admin-managed data: an SF Symbol name from the
// SKILL_GROUP_ICON_OPTIONS allow-list (DESIGN.md bans emoji as icons), drawn
// as that symbol on iOS and its Material mapping on Android, in secondary
// ink. Decorative: the group name beside it says the same thing, so it is
// hidden from assistive tech. A name outside the allow-list (a newer option
// this build does not know yet) draws no glyph rather than a wrong one.
//
// Round 4 set 3 (B2, 12 groups): the unknown-icon fallback keeps the glyph's
// slot as empty space, so that group's name still lines up with the others.
// =============================================================================

const ICON_SIZE = 20;

function symbolFor(icon: string): IconSymbolName | null {
  // Every allow-listed option is an IconSymbolName: this return type-checks
  // only while components/ui/icon-symbol.tsx maps each one for Android.
  return isSkillGroupIcon(icon) ? icon : null;
}

export function SkillGroupIcon({ icon }: { readonly icon: string }) {
  const theme = useTheme();
  const name = symbolFor(icon);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: ICON_SIZE, height: ICON_SIZE }}
    >
      {name ? <IconSymbol name={name} size={ICON_SIZE} color={theme.text.secondary} /> : null}
    </View>
  );
}
