import type { ProjectType } from '../shared/enums';

import { radius } from './tokens';

// =============================================================================
// Project type → colour group (round 4, design reference "Project type colours").
// -----------------------------------------------------------------------------
// Roles and projects have no photo or video. Where a cover would have been,
// ProjectTypeTile shows the project's type group: a muted tint with the
// group's icon in a darker tone. One colour per group covers the eight types;
// the type's own name is always shown or spoken beside it, so colour is never
// the only signal. Tokens: `color.projectType` (src/design/tokens.ts).
// =============================================================================

export const ProjectTypeGroups = {
  Drama: 'drama',
  Advertising: 'advertising',
  Online: 'online',
  MusicLive: 'musicLive',
} as const;
export type ProjectTypeGroup = (typeof ProjectTypeGroups)[keyof typeof ProjectTypeGroups];

/** Every project type, in its group. A new type fails typecheck until placed. */
export const PROJECT_TYPE_GROUP: Readonly<Record<ProjectType, ProjectTypeGroup>> = {
  TV: ProjectTypeGroups.Drama,
  FILM: ProjectTypeGroups.Drama,
  SHORT_FILM: ProjectTypeGroups.Drama,
  COMMERCIAL: ProjectTypeGroups.Advertising,
  SOCIAL: ProjectTypeGroups.Online,
  WEB: ProjectTypeGroups.Online,
  MUSIC_VIDEO: ProjectTypeGroups.MusicLive,
  EVENT: ProjectTypeGroups.MusicLive,
};

/**
 * The group for a type. An unknown value (a server ahead of this build) falls
 * back to Drama (the chip tint with the primary-text icon) rather than
 * crashing a list row.
 */
export function projectTypeGroupOf(type: string): ProjectTypeGroup {
  return (PROJECT_TYPE_GROUP as Record<string, ProjectTypeGroup | undefined>)[type]
    ?? ProjectTypeGroups.Drama;
}

/**
 * Tile sizes, from the canvas: `sm` a list-row icon (32), `md` a role card
 * (48), `lg` a project row thumbnail (56), `xl` a project page header (72).
 */
export const PROJECT_TYPE_TILE_SIZES = {
  sm: { box: 32, icon: 20, radius: radius.sm },
  md: { box: 48, icon: 24, radius: radius.md },
  lg: { box: 56, icon: 26, radius: radius.md },
  xl: { box: 72, icon: 34, radius: radius.lg },
} as const;
export type ProjectTypeTileSize = keyof typeof PROJECT_TYPE_TILE_SIZES;
