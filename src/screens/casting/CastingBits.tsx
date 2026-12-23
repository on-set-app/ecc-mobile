import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Text, VerifiedMark } from '@/src/design/components';
import { CheckGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { size, space } from '@/src/design/tokens';

// =============================================================================
// Small pieces shared by the producer casting screens (applicants, applicant,
// talent search and their sheets).
// =============================================================================

/**
 * The verified mark beside a name (DESIGN.md: verification is a check next
 * to the name, never a tag). Green means ON-SET checked the ID.
 */
export function VerifiedCheck({ size: glyph = 16 }: { size?: number }) {
  const { t } = useTranslation();
  return <VerifiedMark size={glyph} label={t('applications.trust.verified')} />;
}

/**
 * One choice in an inset list of exclusive options: title, optional
 * subtitle, an ink check on the selected row (iOS picker list). `trailing`
 * replaces the check for a row that cannot be picked (an "Invited" tag).
 */
export function RadioListRow({
  title,
  subtitle,
  selected,
  onPress,
  trailing,
}: {
  title: string;
  subtitle?: string;
  selected: boolean;
  onPress?: () => void;
  trailing?: React.ReactNode;
}) {
  const theme = useTheme();
  const disabled = !onPress;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      style={({ pressed }) => ({
        minHeight: size.row,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        paddingHorizontal: space[4],
        paddingVertical: space[3],
        backgroundColor: pressed ? theme.pressedFill : 'transparent',
      })}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="rowTitle" tone={disabled ? 'secondary' : 'primary'}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="subhead" tone="secondary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing ?? (selected ? <CheckGlyph size={18} color={theme.text.primary} /> : null)}
    </Pressable>
  );
}
