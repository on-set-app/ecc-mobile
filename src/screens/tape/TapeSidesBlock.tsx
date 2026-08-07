import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';

import { Stack, Surface, Text } from '@/src/design/components';

// =============================================================================
// TapeSidesBlock — the scene text (sides) attached to a tape request.
// -----------------------------------------------------------------------------
// Sides can run to 2000 chars; anything past a few lines collapses behind a
// "Show more" toggle so the card stays scannable. Short sides render fully
// with no toggle.
// =============================================================================

// Collapse threshold — roughly 4 comfortable lines of body text.
const COLLAPSE_CHAR_THRESHOLD = 220;
const COLLAPSED_LINES = 4;

interface Props {
  readonly sides: string;
}

export function TapeSidesBlock({ sides }: Props) {
  const { t } = useTranslation();
  const collapsible = sides.length > COLLAPSE_CHAR_THRESHOLD;
  const [expanded, setExpanded] = useState(false);

  return (
    <Surface padding={3} radiusKey="md" variant="outlined">
      <Stack gap={2}>
        <Text
          variant="caption"
          tone="tertiary"
          weight="600"
          style={{ letterSpacing: 0.6 }}
        >
          {t('tape.sides').toUpperCase()}
        </Text>
        <Text
          variant="body"
          tone="secondary"
          numberOfLines={collapsible && !expanded ? COLLAPSED_LINES : undefined}
        >
          {sides}
        </Text>
        {collapsible ? (
          <Pressable
            onPress={() => setExpanded((prev) => !prev)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={expanded ? t('tape.showLess') : t('tape.showMore')}
          >
            <Text variant="caption" tone="accent" weight="600">
              {expanded ? t('tape.showLess') : t('tape.showMore')}
            </Text>
          </Pressable>
        ) : null}
      </Stack>
    </Surface>
  );
}
