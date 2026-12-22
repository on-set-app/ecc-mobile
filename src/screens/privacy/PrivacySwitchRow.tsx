import { Switch, View } from 'react-native';

import type { IconSymbolName } from '@/components/ui/icon-symbol';
import { IconBox, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { size, space } from '@/src/design/tokens';

// =============================================================================
// A switch row for the P-10 "What producers see" group and the Settings
// switches: an optional icon box, title, one line on what it does (or a
// visible-only second line), the platform switch. Not a ListRow: its
// accessible wrapper would hide the switch from VoiceOver, so the switch
// itself carries the label and the hint.
// =============================================================================

interface PrivacySwitchRowProps {
  title: string;
  /** One line on what it does; leave out when the title says it all. */
  hint?: string;
  /**
   * A second line shown in place of the hint but not announced, for a line
   * that only repeats what the switch already says (Dark mode's On / Off).
   */
  subtitle?: string;
  value: boolean;
  disabled?: boolean;
  /** A leading icon box, as on the other rows of a Settings list. */
  icon?: IconSymbolName;
  onValueChange: (next: boolean) => void;
}

export function PrivacySwitchRow({ title, hint, subtitle, value, disabled = false, icon, onValueChange }: PrivacySwitchRowProps) {
  const theme = useTheme();
  const secondLine = subtitle ?? hint;
  return (
    <View
      style={{
        minHeight: size.row,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        // With an icon box it lines up with the ListRows around it.
        paddingHorizontal: icon ? space[3] + 2 : space[4],
        paddingVertical: space[3],
      }}
    >
      {icon ? <IconBox name={icon} /> : null}
      <View style={{ flex: 1, gap: 2 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Text variant="rowTitle">{title}</Text>
        {secondLine ? (
          <Text variant="subhead" tone="secondary">
            {secondLine}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        disabled={disabled}
        onValueChange={onValueChange}
        trackColor={{ false: theme.chip, true: theme.text.primary }}
        thumbColor={theme.surface}
        ios_backgroundColor={theme.chip}
        accessibilityRole="switch"
        accessibilityLabel={title}
        accessibilityHint={hint}
      />
    </View>
  );
}
