import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { DisclosureChevron, ProgressBar, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import {
  READINESS_EDIT_TARGET,
  type ProfileEditHandler,
  type ReadinessCard,
} from '@/src/lib/profile-view-model';

// =============================================================================
// ProfileReadinessCard — the owner's ready card at the top of a work-type tab
// (ProfileActing / Commercial / Modeling boards): "Acting profile · 3 of 4",
// the bar, and the next thing to do as one line that opens where it is done.
// Done: "Ready. You rank first for acting roles that fit you." The server
// decides what counts (contract B4); readiness ranks, it never blocks.
// =============================================================================

const BAR_HEIGHT = 6;

export function ProfileReadinessCard({
  card,
  onEdit,
}: {
  readonly card: ReadinessCard;
  readonly onEdit: ProfileEditHandler;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const title = t(`profile.readiness.title.${card.tab}`);
  const count = t('profile.readiness.count', { done: card.done, total: card.total });
  const next = card.next;
  const hint = card.ready
    ? t(`profile.readiness.ready.${card.tab}`)
    : next !== null
      ? t(`profile.readiness.items.${next}`)
      : null;
  // No editor for the next item yet: the hint is plain text, no chevron.
  const openNext = !card.ready && next !== null ? onEdit(READINESS_EDIT_TARGET[next]) : undefined;

  return (
    <View
      style={{
        backgroundColor: theme.surface,
        borderRadius: radius.lg,
        paddingHorizontal: space[4],
        paddingTop: space[4],
        paddingBottom: openNext ? space[1] : space[4],
        gap: space[2],
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space[3] }}>
        <Text variant="headline" accessibilityRole="header" style={{ flex: 1 }}>
          {title}
        </Text>
        <Text variant="callout" weight="600" tone="accent" tabular>
          {count}
        </Text>
      </View>
      <ProgressBar
        value={card.done}
        max={card.total}
        height={BAR_HEIGHT}
        accessibilityLabel={`${title}, ${count}`}
      />
      {hint === null ? null : openNext ? (
        <Pressable
          onPress={openNext}
          accessibilityRole="button"
          accessibilityLabel={hint}
          style={({ pressed }) => ({
            minHeight: MIN_TOUCH_TARGET,
            flexDirection: 'row',
            alignItems: 'center',
            gap: space[3],
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <Text variant="subhead" tone="secondary" style={{ flex: 1 }}>
            {hint}
          </Text>
          <DisclosureChevron />
        </Pressable>
      ) : (
        <Text variant="subhead" tone="secondary">
          {hint}
        </Text>
      )}
    </View>
  );
}
