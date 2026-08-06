import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import type { TalentPublicView } from '@/src/shared/dto/talent';

// =============================================================================
// SpecGrid — the comp-card 8-cell spec grid (ON-SET Phase 4 §1.11):
// Height · Weight · Skin tone · Eye colour · Hair colour · Hair type ·
// Clothing · Shoe size, rendered as a 2-column bordered grid directly
// below the stats strip. Only filled cells render; the whole grid hides
// when fewer than 2 cells are filled. Enum values localize through the
// same hub.opt.* vocabulary the complete-profile hub uses.
// =============================================================================

interface Cell {
  readonly key: string;
  readonly label: string;
  readonly value: string;
}

export function SpecGrid({ profile }: { profile: TalentPublicView }) {
  const { t } = useTranslation();
  const theme = useTheme();

  const cells: Cell[] = [];
  if (profile.heightCm !== null) {
    cells.push({
      key: 'height',
      label: t('profile.spec.height', { defaultValue: 'Height' }),
      value: t('profile.spec.cm', { defaultValue: '{{n}} cm', n: profile.heightCm }),
    });
  }
  if (profile.weightKg !== null) {
    cells.push({
      key: 'weight',
      label: t('profile.spec.weight', { defaultValue: 'Weight' }),
      value: t('profile.spec.kg', { defaultValue: '{{n}} kg', n: profile.weightKg }),
    });
  }
  if (profile.skinTone !== null) {
    cells.push({
      key: 'skinTone',
      label: t('profile.spec.skinTone', { defaultValue: 'Skin tone' }),
      value: t(`hub.opt.skinTone.${profile.skinTone}`, { defaultValue: profile.skinTone }),
    });
  }
  if (profile.eyeColor !== null) {
    cells.push({
      key: 'eyeColor',
      label: t('profile.spec.eyeColor', { defaultValue: 'Eye colour' }),
      value: t(`hub.opt.eyeColor.${profile.eyeColor}`, { defaultValue: profile.eyeColor }),
    });
  }
  if (profile.hairColor !== null) {
    cells.push({
      key: 'hairColor',
      label: t('profile.spec.hairColor', { defaultValue: 'Hair colour' }),
      value: t(`hub.opt.hairColor.${profile.hairColor}`, { defaultValue: profile.hairColor }),
    });
  }
  if (profile.hairTexture !== null) {
    cells.push({
      key: 'hairType',
      label: t('profile.spec.hairType', { defaultValue: 'Hair type' }),
      value: t(`hub.opt.hairTexture.${profile.hairTexture}`, {
        defaultValue: profile.hairTexture,
      }),
    });
  }
  if (profile.clothingSize !== null) {
    cells.push({
      key: 'clothing',
      label: t('profile.spec.clothing', { defaultValue: 'Clothing' }),
      value: t(`hub.opt.clothingSize.${profile.clothingSize}`, {
        defaultValue: profile.clothingSize,
      }),
    });
  }
  if (profile.shoeSizeEu !== null) {
    cells.push({
      key: 'shoeSize',
      label: t('profile.spec.shoeSize', { defaultValue: 'Shoe size' }),
      // Bare digits — an LTR island in both locales, no unit suffix needed.
      value: String(profile.shoeSizeEu),
    });
  }

  if (cells.length < 2) return null;

  return (
    <View
      style={{
        marginHorizontal: space[5],
        marginTop: space[3],
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: theme.border,
        backgroundColor: theme.surface,
        overflow: 'hidden',
        flexDirection: 'row',
        flexWrap: 'wrap',
      }}
      accessibilityRole="summary"
    >
      {cells.map((cell, index) => (
        <View
          key={cell.key}
          style={{
            width: '50%',
            paddingHorizontal: space[4],
            paddingVertical: space[3],
            // Internal hairlines only — the outer border is on the container.
            borderColor: theme.border,
            borderTopWidth: index >= 2 ? 1 : 0,
            borderStartWidth: index % 2 === 1 ? 1 : 0,
          }}
        >
          <Text
            variant="caption"
            tone="tertiary"
            weight="600"
            compact
            style={{ letterSpacing: 0.8 }}
          >
            {cell.label.toUpperCase()}
          </Text>
          <Text variant="bodySm" tone="primary" weight="600" numberOfLines={1}>
            {cell.value}
          </Text>
        </View>
      ))}
    </View>
  );
}
