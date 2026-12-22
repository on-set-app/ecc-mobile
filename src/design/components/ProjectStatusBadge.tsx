import { useTranslation } from 'react-i18next';

import type { ProjectStatusKey } from '../../lib/project-lifecycle';
import type { TagTone } from './Tag';
import { Tag } from './Tag';

// =============================================================================
// ProjectStatusBadge — a project's status as a Tag, in words only.
// -----------------------------------------------------------------------------
// Noise budget (DESIGN.md): three status tones, no icons in tags, sentence
// case. Live is green (green is for verified, live and booked); not approved
// needs the producer's action, so it takes the gold; everything else,
// an archived draft included (`projectStatusKey`), is neutral.
// =============================================================================

interface Props {
  readonly status: ProjectStatusKey;
  readonly size?: 'sm' | 'md';
}

const TONES: Record<ProjectStatusKey, TagTone> = {
  DRAFT: 'neutral',
  ARCHIVED: 'neutral',
  PENDING_REVIEW: 'neutral',
  PUBLISHED: 'success',
  CLOSED: 'neutral',
  REJECTED: 'accent',
};

export function ProjectStatusBadge({ status, size = 'sm' }: Props) {
  const { t } = useTranslation();

  return (
    <Tag
      label={t(`projects.status.${status}`)}
      tone={TONES[status]}
      size={size}
      alignSelf="flex-start"
    />
  );
}
