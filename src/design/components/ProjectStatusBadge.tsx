import { useTranslation } from 'react-i18next';

import type { ProjectStatus } from '../../shared/enums';
import type { TagTone } from './Tag';
import { Tag } from './Tag';

// =============================================================================
// ProjectStatusBadge — Tag with a status-tinted icon glyph + label.
// -----------------------------------------------------------------------------
// Single source of truth for "what does this status look like" across:
//   - producer dashboard list
//   - project detail hero
//   - admin moderation queue (future)
//
// Composed on top of Tag so it inherits the design system's pill treatment
// (glass background, hairline border, optical centering) instead of
// reimplementing it. The icon + colored ink is sufficient state encoding; we
// tried adding a gold underbar for active states and it read as an
// unexplained underline, so it was removed.
// =============================================================================

interface Props {
  readonly status: ProjectStatus;
  readonly size?: 'sm' | 'md';
}

// Tone selection mirrors the previous bespoke ink mapping: DRAFT secondary →
// neutral, PENDING_REVIEW accent, PUBLISHED verified → success, CLOSED
// tertiary → neutral (Tag's closest quiet tone), REJECTED danger.
const TONES: Record<ProjectStatus, TagTone> = {
  DRAFT: 'neutral',
  PENDING_REVIEW: 'accent',
  PUBLISHED: 'success',
  CLOSED: 'neutral',
  REJECTED: 'danger',
};

/** Glyph rendered before the label. Single Unicode codepoint, RTL-safe. */
const ICONS: Record<ProjectStatus, string> = {
  DRAFT: '◷',
  PENDING_REVIEW: '⌛',
  PUBLISHED: '✓',
  CLOSED: '✕',
  REJECTED: '!',
};

export function ProjectStatusBadge({ status, size = 'sm' }: Props) {
  const { t } = useTranslation();

  return (
    <Tag
      label={t(`projects.status.${status}`).toUpperCase()}
      icon={ICONS[status]}
      tone={TONES[status]}
      size={size}
      alignSelf="flex-start"
    />
  );
}
