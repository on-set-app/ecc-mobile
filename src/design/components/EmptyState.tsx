import { ActivityIndicator, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { emptyStateLayout, EmptyStateVariants, EMPTY_CARD_PADDING } from '../empty-state';
import { MIN_TOUCH_TARGET, radius, space } from '../tokens';
import { useTheme } from '../theme';
import { Surface } from './Surface';
import { Text } from './Text';

// =============================================================================
// EmptyState — what a list says when it has nothing in it, or could not load
// (DESIGN.md, Shared parts; the rules are src/design/empty-state.ts).
//
//   <EmptyState message={t('search.emptyDrafts')}
//               action={{ label: t('savedRoles.browse'), onPress: … }} />
//   <EmptyState message={load.message}
//               action={{ label: t('common.retry'), onPress: retry }} />
//   <EmptyState variant="inline" message={t('messaging.empty')} />
//
// The card is one glass card in the page flow (its solid twin under Reduce
// Transparency and Increase Contrast, through Surface): one sentence in ink,
// start-aligned, and at most one gold text button under it. Inline is one
// muted, centred phrase inside a list's own card. Neither has an icon, a
// title or art. Announced politely when it appears.
// =============================================================================

export interface EmptyStateAction {
  label: string;
  onPress: () => void;
  accessibilityLabel?: string;
  /** The action is under way (loading older pages): a spinner beside the label. */
  loading?: boolean;
}

type Props =
  | {
      variant?: typeof EmptyStateVariants.Card;
      message: string;
      action?: EmptyStateAction;
      style?: StyleProp<ViewStyle>;
    }
  | {
      variant: typeof EmptyStateVariants.Inline;
      message: string;
      action?: never;
      style?: StyleProp<ViewStyle>;
    };

export function EmptyState({ variant = EmptyStateVariants.Card, message, action, style }: Props) {
  const layout = emptyStateLayout(variant);
  const sentence = (
    <Text variant="callout" tone={layout.tone} align={layout.align}>
      {message}
    </Text>
  );

  if (!layout.ownCard) {
    return (
      <View
        accessibilityLiveRegion="polite"
        style={[
          { paddingVertical: layout.paddingVertical, paddingHorizontal: layout.paddingHorizontal },
          style,
        ]}
      >
        {sentence}
      </View>
    );
  }

  return (
    <Surface glass padding={0} accessibilityLiveRegion="polite" style={[{ padding: EMPTY_CARD_PADDING }, style]}>
      {sentence}
      {action && layout.allowsAction ? <TextAction {...action} /> : null}
    </Surface>
  );
}

/** The gold text button: flush under the sentence, a 48 pt hit area, the pressed fill as its cue. */
function TextAction({ label, onPress, accessibilityLabel, loading = false }: EmptyStateAction) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={loading}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: loading, busy: loading }}
      style={({ pressed }) => ({
        alignSelf: 'flex-start',
        minHeight: MIN_TOUCH_TARGET,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[2],
        // The label lines up with the sentence; the pressed fill reaches a
        // hair past it.
        paddingHorizontal: space[1],
        marginHorizontal: -space[1],
        marginBottom: -space[2],
        borderRadius: radius.sm,
        backgroundColor: pressed ? theme.pressedFill : 'transparent',
      })}
    >
      <Text variant="callout" weight="700" tone="accent">
        {label}
      </Text>
      {loading ? <ActivityIndicator size="small" color={theme.accentText} /> : null}
    </Pressable>
  );
}
