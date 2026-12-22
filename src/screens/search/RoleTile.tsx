import { Children, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import {
  AnimatedIcon,
  ProjectTypeTile,
  Tile,
  useSelectIconTrigger,
  VerifiedMark as DSVerifiedMark,
} from '@/src/design/components';
import { usePayLabel } from '@/src/design/components/PayBadge';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, space } from '@/src/design/tokens';
import { roleTileText } from '@/src/lib/role-tile';
import type { DiscoverRoleView } from '@/src/shared/dto/discovery';
import { useProjectTypeDisplay } from '@/src/store/project-types';

// =============================================================================
// RoleTile — one role as a tile in a two-column grid: Today's "Roles for
// you", the Roles tab and Saved roles (DESIGN.md, Shared parts: Tile).
// -----------------------------------------------------------------------------
// The project's cover where it has one; otherwise its project-type glyph in
// the photo's place, so the tiles in a row keep one height. Three lines
// (src/lib/role-tile.ts): role · project, type · city, then where the talent
// stands with it. The bookmark is its own button at the tile's bottom-end.
// The full brief is one tap away on the role page.
// =============================================================================

const VERIFIED_MARK_SIZE = 15;

export interface RoleTileProps {
  readonly role: DiscoverRoleView;
  readonly lang: 'en' | 'ar';
  readonly onPress: () => void;
  /** Omit to hide the bookmark. */
  readonly onToggleSave?: (role: DiscoverRoleView) => void;
  readonly style?: StyleProp<ViewStyle>;
}

export function RoleTile({ role, lang, onPress, onToggleSave, style }: RoleTileProps) {
  const { t } = useTranslation();
  const describeType = useProjectTypeDisplay();
  const pay = usePayLabel(role.payStatus, role.payAmountEgp, lang);
  const text = roleTileText(role, lang, t, pay.label);
  const cover = role.project.coverUrl;
  return (
    <Tile
      title={text.title}
      subtitle={text.subtitle}
      meta={text.meta}
      image={cover ? { uri: cover } : undefined}
      placeholder={<ProjectTypeTile type={describeType(role.project).tileType} size="lg" />}
      onPress={onPress}
      accessory={
        onToggleSave ? (
          <BookmarkButton
            saved={role.savedByMe}
            label={role.savedByMe ? t('search.saved.remove') : t('search.saved.add')}
            onPress={() => onToggleSave(role)}
          />
        ) : undefined
      }
      style={style}
    />
  );
}

/** The verified check that sits next to a producer's or project's name. */
export function VerifiedMark({ label, size = VERIFIED_MARK_SIZE }: { label: string; size?: number }) {
  return <DSVerifiedMark label={label} size={size} />;
}

/**
 * Bookmark toggle. Saved = ink fill (selection is ink, never amber). The
 * glyph springs once when a press saves the role (outline → filled is the
 * state swap; docs/design/motion-guideline.md).
 */
export function BookmarkButton({
  saved,
  label,
  onPress,
}: {
  saved: boolean;
  label: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  const ink = saved ? theme.text.primary : theme.text.secondary;
  const selectMotion = useSelectIconTrigger(saved);
  const glyph = (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      <Path
        d="M6 3h12a1 1 0 0 1 1 1v16.2a.8.8 0 0 1-1.24.67L12 17.4l-5.76 3.47A.8.8 0 0 1 5 20.2V4a1 1 0 0 1 1-1Z"
        fill={saved ? ink : 'none'}
        stroke={ink}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
    </Svg>
  );
  return (
    <Pressable
      onPress={(e) => {
        // RN gives the responder to the deepest Pressable, so the card's own
        // navigation does not also fire; web needs the explicit stop.
        e.stopPropagation?.();
        selectMotion.arm();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected: saved }}
      accessibilityLabel={label}
      style={{
        minWidth: MIN_TOUCH_TARGET,
        minHeight: MIN_TOUCH_TARGET,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <AnimatedIcon trigger={selectMotion.trigger}>{glyph}</AnimatedIcon>
    </Pressable>
  );
}

/**
 * One row of a two-column tile grid: two tiles of equal width, or one at
 * half width with an empty cell beside it.
 */
export function TileGridRow({ children }: { children: ReactNode }) {
  const cells = Children.toArray(children);
  return (
    <View style={{ flexDirection: 'row', gap: space[3] }}>
      {cells.map((cell, i) => (
        <View key={i} style={{ flex: 1 }}>
          {cell}
        </View>
      ))}
      {cells.length === 1 ? <View style={{ flex: 1 }} /> : null}
    </View>
  );
}
