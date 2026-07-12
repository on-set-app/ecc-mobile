import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { ProjectStatus } from '../../shared/enums';
import { useTheme } from '../theme';
import { space } from '../tokens';
import { Text } from './Text';

// =============================================================================
// ProjectStatusBadge — neutral pill with status-tinted icon + label.
// -----------------------------------------------------------------------------
// Single source of truth for "what does this status look like" across:
//   - producer dashboard list
//   - project detail hero
//   - admin moderation queue (future)
//
// Design: neutral glass surface, status-tinted icon glyph + label (the icon
// + the colored ink is sufficient state encoding; we tried adding a gold
// underbar for active states and it read as an unexplained underline, so
// it was removed).
// =============================================================================

interface Props {
  readonly status: ProjectStatus;
  readonly size?: 'sm' | 'md';
}

interface Palette {
  ink: string;
  /** Glyph rendered before the label. Single Unicode codepoint, RTL-safe. */
  icon: string;
}

export function ProjectStatusBadge({ status, size = 'sm' }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();

  const palette = ((): Palette => {
    switch (status) {
      case 'DRAFT':
        return { ink: theme.text.secondary, icon: '◷' };
      case 'PENDING_REVIEW':
        return { ink: theme.accent, icon: '⌛' };
      case 'PUBLISHED':
        return { ink: theme.verified, icon: '✓' };
      case 'CLOSED':
        return { ink: theme.text.tertiary, icon: '✕' };
      case 'REJECTED':
        return { ink: theme.danger, icon: '!' };
    }
  })();

  const padV = size === 'md' ? space[2] : 4;
  const padH = size === 'md' ? space[3] : space[2];
  const iconSize = size === 'md' ? 13 : 11;

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: theme.glass,
        borderRadius: 999,
        paddingVertical: padV,
        paddingHorizontal: padH,
        borderWidth: 1,
        borderColor: theme.glassBorder,
        alignSelf: 'flex-start',
      }}
    >
      <Text
        variant="caption"
        weight="700"
        compact
        style={{ color: palette.ink, fontSize: iconSize, lineHeight: iconSize }}
      >
        {palette.icon}
      </Text>
      <Text
        variant="caption"
        weight="600"
        compact
        style={{ color: palette.ink, letterSpacing: 0.4 }}
      >
        {t(`projects.status.${status}`).toUpperCase()}
      </Text>
    </View>
  );
}
