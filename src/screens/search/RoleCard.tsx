import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Avatar, DrillInIcon, Stack, Surface, Tag, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { rangeSeparator } from '@/src/i18n/glyphs';
import { deadlineStateOf, hasShootEnded, matchTierOf } from '@/src/lib/discover-chips';
import type { DiscoverRoleView } from '@/src/shared/dto/discovery';
import { AR_INTL_LOCALE } from '@/src/lib/intl-locale';
import { locationLabel } from '@/src/lib/location-labels';

// =============================================================================
// RoleCard (ON-SET Phase 7) — one row of the talent's Search feed and of
// their Drafts list.
// -----------------------------------------------------------------------------
// Extracted from app/(tabs)/explore.tsx, which was already 500+ lines before
// this phase added match chips, deadline countdowns and a bookmark toggle.
//
// Chip order is the reading order of the decision: is this for me (match) →
// how long have I got (deadline) → what does it pay → when does it shoot.
// =============================================================================

export interface RoleCardProps {
  readonly role: DiscoverRoleView;
  readonly lang: 'en' | 'ar';
  readonly onPress: () => void;
  /** Omit to hide the bookmark affordance (it has no meaning on Drafts). */
  readonly onToggleSave?: (role: DiscoverRoleView) => void;
}

export function RoleCard({ role, lang, onPress, onToggleSave }: RoleCardProps) {
  const { t } = useTranslation();
  const theme = useTheme(lang);
  const router = useRouter();

  const ageRange =
    role.ageMin !== null && role.ageMax !== null
      ? `${role.ageMin}–${role.ageMax}`
      : null;
  const meta = [
    t(`projects.role.categoryOptions.${role.category}`, {
      defaultValue: role.category,
    }),
    role.gender
      ? t(`projects.role.genderOptions.${role.gender}`, {
          defaultValue: role.gender,
        })
      : null,
    ageRange,
  ]
    .filter(Boolean)
    .join(' · ');
  const projectCaption = [
    t(`projects.types.${role.project.type}`, { defaultValue: role.project.type }),
    locationLabel(role.project.city, role.project.governorate, lang),
  ].join(' · ');

  const producer = role.project.producer;
  const tier = matchTierOf(role.matchPct);
  const deadline = deadlineStateOf(role.project.applyDeadline);
  // A role with closedAt is only reachable from Drafts — the live feed
  // never returns one. Struck-through beats vanished.
  const isClosed = role.closedAt !== null;
  // Q1 (T-18): the feed's "open" filter is closedAt only, so a call whose
  // shoot ran in June is still listed in September. Dimmed and labelled the
  // same way a closed one is — the tap still works, but nothing pretends
  // this is something to apply to.
  const hasEnded = !isClosed && hasShootEnded(role.project.shootEnd);
  const isDead = isClosed || hasEnded;

  return (
    <Pressable onPress={onPress} hitSlop={4}>
      <Surface padding={4} radiusKey="lg" variant="outlined">
        {/* ON-SET Phase 9 — the project's cover, when it has one. Cards
            without one keep exactly the layout they had: a placeholder
            frame on every coverless row would make the feed look broken
            rather than plain. */}
        {role.project.coverUrl ? (
          <Image
            source={{ uri: role.project.coverUrl }}
            style={{
              width: '100%',
              aspectRatio: 16 / 9,
              borderRadius: radius.md,
              marginBottom: space[3],
              opacity: isDead ? 0.55 : 1,
            }}
            contentFit="cover"
            cachePolicy="memory-disk"
            // Decorative: the title and project name right below carry the
            // same information to a screen reader.
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <View style={{ flex: 1, gap: 4, opacity: isDead ? 0.55 : 1 }}>
            <Text
              variant="caption"
              tone="tertiary"
              weight="600"
              style={{ letterSpacing: 0.6 }}
              numberOfLines={1}
            >
              {projectCaption.toUpperCase()}
            </Text>

            <Pressable
              onPress={(e) => {
                // RN grants the responder to the deepest Pressable, so the
                // outer card's role-detail nav doesn't also fire.
                e.stopPropagation?.();
                router.push({
                  pathname: '/profiles/producer/[id]',
                  params: { id: producer.id },
                } as never);
              }}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={t('profile.openProducerProfile', {
                defaultValue: 'View {{company}}',
                company: producer.companyName,
              })}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: space[2],
                marginTop: 2,
                marginBottom: 2,
              }}
            >
              <Avatar name={producer.companyName} size={28} />
              <Text
                variant="caption"
                tone="secondary"
                weight="600"
                numberOfLines={1}
                style={{ flexShrink: 1 }}
              >
                {producer.companyName}
              </Text>
              {producer.verified ? (
                <Tag label={t('explore.verified')} tone="success" />
              ) : null}
              <DrillInIcon direction="forward" size={12} tone="accent" />
            </Pressable>

            <Text variant="h3" tone="primary" weight="600" numberOfLines={1}>
              {role.title}
            </Text>
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              {meta}
            </Text>

            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: space[2],
                marginTop: 4,
                alignItems: 'center',
              }}
            >
              {/* Closed wins over every other chip: on a dead call the
                  match score and the countdown are noise. */}
              {isClosed ? (
                <Tag label={t('search.closed')} />
              ) : hasEnded ? (
                <Tag label={t('search.ended')} />
              ) : (
                <>
                  {tier === 'STRONG' ? (
                    <Tag label={t('search.match.strong')} tone="success" />
                  ) : tier === 'GOOD' ? (
                    <Tag label={t('search.match.good')} tone="accent" />
                  ) : null}
                  {deadline?.expired ? (
                    <Tag label={t('search.deadline.closing')} tone="warning" />
                  ) : deadline?.urgent ? (
                    <Tag
                      label={t('search.deadline.daysLeft', { count: deadline.days })}
                      tone="warning"
                    />
                  ) : null}
                </>
              )}

              {role.payStatus === 'PAID' ? (
                <Tag
                  label={
                    role.payAmountEgp !== null
                      ? new Intl.NumberFormat('en-EG', {
                          style: 'currency',
                          currency: 'EGP',
                          maximumFractionDigits: 0,
                        }).format(role.payAmountEgp)
                      : 'PAID'
                  }
                  tone="accent"
                />
              ) : (
                <Tag
                  label={t(`projects.role.payStatus.${role.payStatus}`, {
                    defaultValue: role.payStatus,
                  })}
                />
              )}
              {role.project.shootStart || role.project.shootEnd ? (
                <Tag
                  label={formatShootWindow(
                    role.project.shootStart,
                    role.project.shootEnd,
                    lang,
                  )}
                />
              ) : null}
            </View>
          </View>

          <Stack gap={3} style={{ alignItems: 'center' }}>
            {onToggleSave ? (
              <BookmarkButton
                saved={role.savedByMe}
                accent={theme.accent}
                idle={theme.text.tertiary}
                label={
                  role.savedByMe ? t('search.saved.remove') : t('search.saved.add')
                }
                onPress={(e) => {
                  e.stopPropagation?.();
                  onToggleSave(role);
                }}
              />
            ) : null}
            <DrillInIcon direction="forward" size={24} />
          </Stack>
        </View>
      </Surface>
    </Pressable>
  );
}

function BookmarkButton({
  saved,
  accent,
  idle,
  label,
  onPress,
}: {
  saved: boolean;
  accent: string;
  idle: string;
  label: string;
  onPress: (e: { stopPropagation?: () => void }) => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={12}
      accessibilityRole="button"
      accessibilityState={{ selected: saved }}
      accessibilityLabel={label}
    >
      <Svg width={22} height={22} viewBox="0 0 24 24">
        <Path
          d="M6 3h12a1 1 0 0 1 1 1v16.2a.8.8 0 0 1-1.24.67L12 17.4l-5.76 3.47A.8.8 0 0 1 5 20.2V4a1 1 0 0 1 1-1Z"
          fill={saved ? accent : 'none'}
          stroke={saved ? accent : idle}
          strokeWidth={1.8}
          strokeLinejoin="round"
        />
      </Svg>
    </Pressable>
  );
}

/**
 * Day + month is enough for a shoot inside the current year, and the card is
 * tight. It stops being enough the moment a window leaves this year: "18 Nov
 * → 23 Jan" hides the fact that the end is in the next one, and "15 May →
 * 15 May" reads as two months away when it is fourteen. So the year appears
 * whenever any end of the window falls outside the current year, or the two
 * ends fall in different years — and stays off the common case.
 */
function formatShootWindow(
  start: string | null,
  end: string | null,
  lang: 'en' | 'ar',
): string {
  const arrow = rangeSeparator(lang);
  const years = [start, end]
    .filter((iso): iso is string => iso !== null)
    .map((iso) => Number(iso.slice(0, 4)))
    .filter((y) => Number.isFinite(y) && y > 0);
  const currentYear = new Date().getUTCFullYear();
  const showYear =
    years.some((y) => y !== currentYear) || new Set(years).size > 1;
  const fmt = (iso: string) => {
    const ymd = iso.slice(0, 10);
    const [y, m, d] = ymd.split('-').map(Number);
    if (!y || !m || !d) return ymd;
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.toLocaleDateString(lang === 'ar' ? AR_INTL_LOCALE : 'en-GB', {
      day: 'numeric',
      month: 'short',
      year: showYear ? 'numeric' : undefined,
      timeZone: 'UTC',
    });
  };
  if (start && end) return `${fmt(start)} ${arrow} ${fmt(end)}`;
  if (start) return `${fmt(start)} ${arrow}`;
  if (end) return `${arrow} ${fmt(end)}`;
  return '';
}
