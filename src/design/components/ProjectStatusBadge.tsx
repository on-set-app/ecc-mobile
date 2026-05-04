import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { ProjectStatus } from '../../shared/enums';
import { useTheme } from '../theme';
import { space } from '../tokens';
import { Text } from './Text';

// =============================================================================
// ProjectStatusBadge — small pill, status-colored. One source of truth for
// "what colour is this project status" so producer dashboard, project
// detail header, and (future) admin queue all stay consistent.
// =============================================================================

interface Props {
  readonly status: ProjectStatus;
  readonly size?: 'sm' | 'md';
}

export function ProjectStatusBadge({ status, size = 'sm' }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();

  // Map status → a {bg, ink, dot} triple drawn from the existing token system.
  // We don't introduce a new color for each status — instead reuse the
  // semantic tokens that already pass WCAG AA.
  const palette = (() => {
    switch (status) {
      case 'DRAFT':
        return { bg: theme.glass, ink: theme.text.secondary, dot: theme.text.tertiary };
      case 'PENDING_REVIEW':
        return { bg: theme.accentSoft, ink: theme.accent, dot: theme.accent };
      case 'PUBLISHED':
        return { bg: theme.glass, ink: theme.verified, dot: theme.verified };
      case 'CLOSED':
        return { bg: theme.glass, ink: theme.text.tertiary, dot: theme.text.tertiary };
      case 'REJECTED':
        return { bg: theme.glass, ink: theme.danger, dot: theme.danger };
    }
  })();

  const padV = size === 'md' ? space[2] : 4;
  const padH = size === 'md' ? space[3] : space[2];

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: palette.bg,
        borderRadius: 999,
        paddingVertical: padV,
        paddingHorizontal: padH,
        borderWidth: 1,
        borderColor: theme.glassBorder,
        alignSelf: 'flex-start',
      }}
    >
      <View
        style={{
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: palette.dot,
        }}
      />
      <Text
        variant="caption"
        weight="600"
        style={{ color: palette.ink, letterSpacing: 0.4 }}
      >
        {t(`projects.status.${status}`).toUpperCase()}
      </Text>
    </View>
  );
}
