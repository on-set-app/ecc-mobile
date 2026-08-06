import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { forwardArrow } from '@/src/i18n/glyphs';
import type { TalentPublicView } from '@/src/shared/dto/talent';

// =============================================================================
// CompletenessCard v2 — owner-only warn-soft card driven by the server's
// completeness score + missingItems keys (ON-SET Phase 4 §1.4). Replaces
// the old client-side pickNextStep hint in the own tab. Shows the first
// (highest-weight) missing item, localized per stable key with a generic
// fallback for unknown/forward-compat keys. Tap → complete-profile hub.
// =============================================================================

const GENERIC_KEY = 'profile.complete.generic';
const GENERIC_DEFAULT = 'Complete your profile — complete profiles appear first';

export function CompletenessCard({
  profile,
  onPress,
}: {
  readonly profile: TalentPublicView;
  readonly onPress: () => void;
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const arrow = forwardArrow(i18n.language === 'en' ? 'en' : 'ar');

  if (profile.completeness >= 100) return null;

  const firstMissing = profile.missingItems[0];
  // Key-array fallback: unknown keys (forward-compat) drop to the generic
  // line instead of rendering a raw key path.
  const missingLine =
    firstMissing !== undefined
      ? t([`profile.complete.items.${firstMissing}`, GENERIC_KEY], {
          defaultValue: GENERIC_DEFAULT,
        })
      : t(GENERIC_KEY, { defaultValue: GENERIC_DEFAULT });

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={missingLine}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        borderRadius: radius.md,
        backgroundColor: theme.warningSoft,
        paddingHorizontal: space[4],
        paddingVertical: space[3],
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text
          variant="caption"
          weight="600"
          compact
          style={{ color: theme.warningInk, letterSpacing: 0.6 }}
        >
          {t('profile.complete.headline', {
            defaultValue: 'Portfolio is {{n}}% complete',
            n: profile.completeness,
          }).toUpperCase()}
        </Text>
        <Text variant="bodySm" weight="600" style={{ color: theme.warningInk }}>
          {missingLine}
        </Text>
      </View>
      <Text variant="h2" weight="700" compact style={{ color: theme.warningInk }}>
        {arrow}
      </Text>
    </Pressable>
  );
}
