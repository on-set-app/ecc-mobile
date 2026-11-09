import { useTranslation } from 'react-i18next';

import type { ProjectStatus } from '../../shared/enums';
import type { TagTone } from './Tag';
import { Tag } from './Tag';

// =============================================================================
// ProjectStatusBadge — a project's status as a Tag, in words only.
// -----------------------------------------------------------------------------
// ON-SET 2 noise budget: three status tones, no icons in tags, sentence case
// (no uppercase). Not approved needs the producer's action,
// so it takes the accent; everything else (Live included) is neutral —
// green is reserved for Booked and Verified.
// =============================================================================

interface Props {
  readonly status: ProjectStatus;
  readonly size?: 'sm' | 'md';
}

const TONES: Record<ProjectStatus, TagTone> = {
  DRAFT: 'neutral',
  PENDING_REVIEW: 'neutral',
  PUBLISHED: 'neutral',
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
