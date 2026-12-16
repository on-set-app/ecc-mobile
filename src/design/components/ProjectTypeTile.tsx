import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import {
  PROJECT_TYPE_TILE_SIZES,
  projectTypeGroupOf,
  ProjectTypeGroups,
  type ProjectTypeGroup,
  type ProjectTypeTileSize,
} from '../project-type';
import { useTheme } from '../theme';

// =============================================================================
// ProjectTypeTile — the project's type group where a cover photo would be.
// -----------------------------------------------------------------------------
// Roles and projects have no photo or video (round 4). A tile is the group's
// muted tint with the group's line icon in the darker tone of the same hue
// (tokens: color.projectType; mapping: src/design/project-type.ts). It is
// never the only signal: the row beside it names the type, and the tile
// speaks the type's name when it stands alone (`decorative={false}`).
// =============================================================================

const ICON_STROKE = 1.75;
const ICON_STROKE_LARGE = 1.5;
/** From the xl header tile up the stroke thins, as on the canvas. */
const LARGE_ICON_FROM = 30;

export interface ProjectTypeTileProps {
  /** The project's type (ProjectTypeValues). */
  readonly type: string;
  readonly size?: ProjectTypeTileSize;
  /**
   * True (default) when the type is written next to the tile: the tile is
   * hidden from VoiceOver. False when the tile stands alone and must speak.
   */
  readonly decorative?: boolean;
}

export function ProjectTypeTile({ type, size = 'md', decorative = true }: ProjectTypeTileProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const group = projectTypeGroupOf(type);
  const swatch = theme.projectType[group];
  const dims = PROJECT_TYPE_TILE_SIZES[size];

  return (
    <View
      accessible={!decorative}
      accessibilityRole={decorative ? undefined : 'image'}
      accessibilityLabel={
        decorative ? undefined : t(`projects.types.${type}`, { defaultValue: type })
      }
      accessibilityElementsHidden={decorative}
      importantForAccessibility={decorative ? 'no-hide-descendants' : 'yes'}
      style={{
        width: dims.box,
        height: dims.box,
        borderRadius: dims.radius,
        backgroundColor: swatch.tint,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <ProjectTypeGlyph group={group} size={dims.icon} color={swatch.icon} />
    </View>
  );
}

/** One line icon per group: film strip, megaphone, phone, music note. */
export function ProjectTypeGlyph({
  group,
  size,
  color,
}: {
  group: ProjectTypeGroup;
  size: number;
  color: string;
}) {
  const stroke = {
    stroke: color,
    strokeWidth: size >= LARGE_ICON_FROM ? ICON_STROKE_LARGE : ICON_STROKE,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {group === ProjectTypeGroups.Drama ? (
        <>
          <Rect x={3} y={3} width={18} height={18} rx={3} {...stroke} />
          <Path d="M7 3v18M17 3v18M3 8h4M17 8h4M3 16h4M17 16h4M7 12h10" {...stroke} />
        </>
      ) : group === ProjectTypeGroups.Advertising ? (
        <>
          <Path d="M3 10v4h3l7 4V6l-7 4H3z" {...stroke} />
          <Path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" {...stroke} />
        </>
      ) : group === ProjectTypeGroups.Online ? (
        <>
          <Rect x={7} y={3} width={10} height={18} rx={2} {...stroke} />
          <Path d="M11 18h2" {...stroke} />
        </>
      ) : (
        <>
          <Path d="M9 18V5l11-2v13" {...stroke} />
          <Circle cx={6} cy={18} r={3} {...stroke} />
          <Circle cx={17} cy={16} r={3} {...stroke} />
        </>
      )}
    </Svg>
  );
}
