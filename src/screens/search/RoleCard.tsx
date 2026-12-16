import { Image } from 'expo-image';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import {
  AnimatedIcon,
  Text,
  useSelectIconTrigger,
  VerifiedMark as DSVerifiedMark,
} from '@/src/design/components';
import { usePayLabel } from '@/src/design/components/PayBadge';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import { formatDay } from '@/src/lib/date-format';
import {
  deadlineStateOf,
  deadlineWordingOf,
  hasShootEnded,
  matchTierOf,
  type DeadlineState,
} from '@/src/lib/discover-chips';
import { locationLabel } from '@/src/lib/location-labels';
import type { DiscoverRoleView } from '@/src/shared/dto/discovery';
import { formatShootDates } from '@/src/screens/schedule/day-date';

// =============================================================================
// RoleCard — one role in the talent's Roles feed and saved list (ON-SET 2).
// -----------------------------------------------------------------------------
// The most-used card in the app, so it carries three text lines and nothing
// else (DESIGN.md noise budget, HIG audit S3):
//
//   1. the role title (title3)
//   2. the project, a check when its producer is verified · city · dates
//   3. the fee · the deadline, then the match tier as plain text
//
// No category eyebrow, no producer chip row, no tags. The producer and the
// full brief live one tap away on role detail. A closed or finished role is
// dimmed and says so where the deadline would be.
// =============================================================================

const DIMMED_OPACITY = 0.55;
const VERIFIED_MARK_SIZE = 15;
/** Keeps "Strong match" on one line. */
const NBSP = '\u00A0';

export interface RoleCardProps {
  readonly role: DiscoverRoleView;
  readonly lang: 'en' | 'ar';
  readonly onPress: () => void;
  /** Omit to hide the bookmark affordance. */
  readonly onToggleSave?: (role: DiscoverRoleView) => void;
}

/** The deadline in words: "Closes today", "2 days left", "Apply by 7 Dec". */
function deadlineLabel(
  deadline: DeadlineState,
  applyDeadline: string,
  lang: 'en' | 'ar',
  t: TFunction,
): string {
  switch (deadlineWordingOf(deadline)) {
    case 'closing':
      return t('search.deadline.closing');
    case 'closesToday':
      return t('search.deadline.closesToday');
    case 'daysLeft':
      return t('search.deadline.daysLeft', { count: deadline.days });
    case 'applyBy':
      return t('search.deadline.applyBy', { date: formatDay(applyDeadline, lang) });
  }
}

export function RoleCard({ role, lang, onPress, onToggleSave }: RoleCardProps) {
  const { t } = useTranslation();
  const theme = useTheme(lang);
  const pay = usePayLabel(role.payStatus, role.payAmountEgp, lang);

  const project = role.project;
  const placeText = locationLabel(project.city, project.governorate, lang);
  const shootText = formatShootDates(project, lang, (count) =>
    t('roles.shootDaysCount', { count }),
  );

  // A role with closedAt is only reachable from Saved — the live feed never
  // returns one. A role whose shoot already ran is dimmed the same way: the
  // tap still works, but nothing pretends it is something to apply to.
  const isClosed = role.closedAt !== null;
  const hasEnded = !isClosed && hasShootEnded(project.shootEnd);
  const isDead = isClosed || hasEnded;

  const tier = matchTierOf(role.matchPct);
  const deadline = deadlineStateOf(project.applyDeadline);
  const deadlineText = isClosed
    ? t('search.closed')
    : hasEnded
      ? t('search.ended')
      : !deadline || !project.applyDeadline
        ? null
        : deadlineLabel(deadline, project.applyDeadline, lang, t);

  const facts = [placeText, shootText].filter(Boolean).join(' · ');
  const terms = [pay.label, deadlineText].filter(Boolean).join(' · ');
  const matchText =
    isDead || tier === 'NONE'
      ? null
      : tier === 'STRONG'
        ? t('search.match.strong')
        : t('search.match.good');

  // The card is a View, not one Pressable: the bookmark is its own button,
  // and a button inside a button is invalid (web) and confuses VoiceOver.
  // The cover and the text both open the role.
  return (
    <View style={{ backgroundColor: theme.surface, borderRadius: radius.lg, overflow: 'hidden' }}>
      {/* The project's cover, when it has one. Coverless cards stay text:
          a placeholder frame on every row would look broken, not plain. */}
      {project.coverUrl ? (
        <Pressable onPress={onPress} accessible={false} importantForAccessibility="no-hide-descendants">
          <Image
            source={{ uri: project.coverUrl }}
            style={{ width: '100%', aspectRatio: 16 / 9, opacity: isDead ? DIMMED_OPACITY : 1 }}
            contentFit="cover"
            cachePolicy="memory-disk"
            // Decorative: the title and project below say the same thing.
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
        </Pressable>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          style={({ pressed }) => ({
            flex: 1,
            gap: 2,
            paddingStart: space[4],
            paddingEnd: onToggleSave ? 0 : space[4],
            paddingTop: space[3] + space[1],
            paddingBottom: space[3],
            backgroundColor: pressed ? theme.pressedFill : 'transparent',
          })}
        >
          <View style={{ gap: 2, opacity: isDead ? DIMMED_OPACITY : 1 }}>
            <Text variant="title3" numberOfLines={2} uiDirection>
              {role.title}
            </Text>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
              {/* The project name truncates first; city and dates keep
                  their natural width. */}
              <Text variant="subhead" tone="secondary" numberOfLines={1} style={{ flexShrink: 1 }}>
                {project.title}
              </Text>
              {project.producer.verified ? <VerifiedMark label={t('explore.verified')} /> : null}
              {facts ? (
                <Text variant="subhead" tone="secondary" numberOfLines={1} style={{ flexShrink: 0, maxWidth: '75%' }}>
                  {`· ${facts}`}
                </Text>
              ) : null}
            </View>

            {/* Line 3: fee · deadline, then the match tier as plain text. The
                tier is one unbreakable phrase in footnote size, so it stays
                on this line instead of dropping to a fourth. */}
            <Text
              variant="subhead"
              weight="600"
              tabular
              numberOfLines={2}
              accessibilityLabel={[pay.a11y, deadlineText, matchText].filter(Boolean).join(', ')}
            >
              {terms}
              {matchText ? (
                <Text variant="footnote" weight="600" tone={tier === 'STRONG' ? 'accent' : 'secondary'}>
                  {`  ${matchText.replace(/ /g, NBSP)}`}
                </Text>
              ) : null}
            </Text>
          </View>
        </Pressable>

        {onToggleSave ? (
          <View style={{ paddingTop: space[2], paddingEnd: space[1] }}>
            <BookmarkButton
              saved={role.savedByMe}
              label={role.savedByMe ? t('search.saved.remove') : t('search.saved.add')}
              onPress={() => onToggleSave(role)}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** The verified check that sits next to a producer's or project's name. */
export function VerifiedMark({ label, size = VERIFIED_MARK_SIZE }: { label: string; size?: number }) {
  return <DSVerifiedMark label={label} size={size} />;
}

/**
 * Bookmark toggle. Saved = ink fill (selection is ink, never amber). The
 * glyph springs once when a press saves the role (outline → filled is the
 * state swap; docs/design/motion-guideline.md). `animated={false}` keeps it
 * still where it sits in a native header bar item, which must stay a plain
 * view (a React view animating inside an iOS bar item is the risk the
 * round-4 brief warns about).
 */
export function BookmarkButton({
  saved,
  label,
  onPress,
  animated = true,
}: {
  saved: boolean;
  label: string;
  onPress: () => void;
  animated?: boolean;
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
      {animated ? <AnimatedIcon trigger={selectMotion.trigger}>{glyph}</AnimatedIcon> : glyph}
    </Pressable>
  );
}
