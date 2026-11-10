import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';

import { Stack, Surface, Text } from '@/src/design/components';
import { MIN_TOUCH_TARGET } from '@/src/design/tokens';

// =============================================================================
// TapeSidesBlock — the scene text (sides) attached to a tape request.
// -----------------------------------------------------------------------------
// Sides can run to 2000 chars; anything past a few lines collapses behind a
// "Show more" toggle so the card stays scannable. Short sides render fully
// with no toggle.
//
// ON-SET 2: a plain footnote heading (no uppercase eyebrow), the sides in
// reading text, and Show more as an unadorned text button with a 48 pt hit
// area.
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
    <Surface padding={3} radiusKey="md" bordered>
      <Stack gap={1}>
        <Text variant="footnote" tone="secondary" accessibilityRole="header">
          {t('tape.sides')}
        </Text>
        <Text
          variant="body"
          tone="primary"
          numberOfLines={collapsible && !expanded ? COLLAPSED_LINES : undefined}
        >
          {sides}
        </Text>
        {collapsible ? (
          <Pressable
            onPress={() => setExpanded((prev) => !prev)}
            accessibilityRole="button"
            accessibilityLabel={expanded ? t('tape.showLess') : t('tape.showMore')}
            style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', alignSelf: 'flex-start' }}
          >
            <Text variant="label" tone="accent">
              {expanded ? t('tape.showLess') : t('tape.showMore')}
            </Text>
          </Pressable>
        ) : null}
      </Stack>
    </Surface>
  );
}
