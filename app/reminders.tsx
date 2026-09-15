import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Button, DrillInIcon, Stack, Surface, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import {
  photoAgeMonths,
  SLOT_LABELS,
  triageBucket,
  TYPED_PHOTO_SLOTS,
  type TriageBucket,
} from '@/src/lib/freshness';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { getOwnTalentProfile } from '@/src/lib/talent-client';
import type { MediaAssetView } from '@/src/shared/dto/media';
import type { TalentPublicView } from '@/src/shared/dto/talent';

// =============================================================================
// /reminders — "Keep your profile current" (ON-SET Phase 4 §1.6).
// -----------------------------------------------------------------------------
// Six rows (five typed photo slots + the showreel), each aged from
// `capturedAt ?? createdAt` and triaged into three sections:
//   Needs updating now  — ≥12mo OR not added yet · filled Update pill
//   Coming up soon      — 9–12mo · outline Update pill
//   Up to date          — <9mo · green collapsible with checkmarks
// Update always routes to the profile-edit gallery (deep-expanded via
// ?section=gallery — M-C wires the accordion side). Adult cadence only;
// the kid cadence is gated to Phase 10.
// =============================================================================

interface ReminderRow {
  readonly id: string;
  readonly label: string;
  /** Whole months; null = the slot/showreel has nothing in it yet. */
  readonly months: number | null;
  readonly bucket: TriageBucket;
}

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; profile: TalentPublicView };

function buildRows(
  media: MediaAssetView[],
  t: (key: string, options?: Record<string, unknown>) => string,
): ReminderRow[] {
  const rows: ReminderRow[] = TYPED_PHOTO_SLOTS.map((slot) => {
    const asset = media.find((m) => m.kind === 'IMAGE' && m.shotType === slot);
    const months = asset ? photoAgeMonths(asset.capturedAt, asset.createdAt) : null;
    return {
      id: slot,
      label: t(SLOT_LABELS[slot].key, { defaultValue: SLOT_LABELS[slot].defaultValue }),
      months,
      // Missing slots are the most urgent kind of stale.
      bucket: months === null ? 'now' : triageBucket(months),
    };
  });

  const showreel = media.find((m) => m.kind === 'VIDEO' && m.isShowreel);
  const showreelMonths = showreel
    ? photoAgeMonths(showreel.capturedAt, showreel.createdAt)
    : null;
  rows.push({
    id: 'showreel',
    label: t('profile.showreel.label', { defaultValue: 'Showreel' }),
    months: showreelMonths,
    bucket: showreelMonths === null ? 'now' : triageBucket(showreelMonths),
  });

  return rows;
}

function RemindersScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const hasLoadedRef = useRef(false);

  const load_ = useCallback(async () => {
    try {
      const profile = await getOwnTalentProfile();
      setLoad({ status: 'ready', profile });
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        const message = err instanceof ApiError ? err.message : t('profile.errors.load');
        setLoad({ status: 'error', message });
      }
      // else: keep the previously-rendered rows (stale-while-revalidate).
    }
  }, [t]);

  // Refresh on focus — ages change the moment an upload lands in
  // profile-edit and the user comes back here.
  useFocusEffect(
    useCallback(() => {
      void load_();
    }, [load_]),
  );

  const openGallery = () => router.push('/profile-edit?section=gallery' as never);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        {/* Header: back + title. */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space[3],
            paddingHorizontal: space[5],
            paddingTop: space[2],
            paddingBottom: space[3],
          }}
        >
          {/* V-16: this screen used a bare → glyph on the leading edge
              while every other screen in the app uses the chevron + "Back"
              control. One back affordance, everywhere. */}
          <Pressable
            onPress={() => safeBack(router, '/(tabs)' as never)}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}
          >
            <DrillInIcon direction="back" size={20} tone="secondary" />
            <Text variant="label" tone="secondary">
              {t('common.back')}
            </Text>
          </Pressable>
          <Text variant="h2" tone="primary" weight="700" style={{ flex: 1 }} numberOfLines={1}>
            {t('reminders.title', { defaultValue: 'Keep your profile current' })}
          </Text>
        </View>

        {load.status === 'loading' ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color={theme.accent} />
          </View>
        ) : load.status === 'error' ? (
          <View
            style={{
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: space[5],
              gap: space[4],
            }}
          >
            <Text variant="body" tone="secondary" align="center">
              {load.message}
            </Text>
            <Button
              label={t('profile.errors.retry')}
              variant="primary"
              size="md"
              onPress={() => {
                setLoad({ status: 'loading' });
                void load_();
              }}
            />
          </View>
        ) : (
          <RemindersBody
            rows={buildRows(load.profile.media, t)}
            onUpdate={openGallery}
          />
        )}
      </SafeAreaView>
    </View>
  );
}

// =============================================================================
// Body — the three triage sections.
// =============================================================================

function RemindersBody({
  rows,
  onUpdate,
}: {
  rows: ReminderRow[];
  onUpdate: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();

  const now = rows.filter((r) => r.bucket === 'now');
  const soon = rows.filter((r) => r.bucket === 'soon');
  const ok = rows.filter((r) => r.bucket === 'ok');

  return (
    <ScrollView
      contentContainerStyle={{
        paddingHorizontal: space[5],
        paddingBottom: space[16],
        gap: space[5],
      }}
      showsVerticalScrollIndicator={false}
    >
      <Text variant="body" tone="secondary">
        {t('reminders.sub', {
          defaultValue: 'Up-to-date profiles rank higher in search results',
        })}
      </Text>

      {now.length > 0 ? (
        <Stack gap={2}>
          <Text
            variant="caption"
            weight="600"
            compact
            style={{ color: theme.warningInk, letterSpacing: 0.8 }}
          >
            {t('reminders.s1', { defaultValue: 'Needs updating now' }).toUpperCase()}
          </Text>
          <Surface padding={0} radiusKey="lg" variant="outlined">
            {now.map((row, index) => (
              <ReminderRowView
                key={row.id}
                row={row}
                divider={index > 0}
                action={<UpdatePill variant="filled" onPress={onUpdate} />}
              />
            ))}
          </Surface>
        </Stack>
      ) : null}

      {soon.length > 0 ? (
        <Stack gap={2}>
          <Text
            variant="caption"
            tone="tertiary"
            weight="600"
            compact
            style={{ letterSpacing: 0.8 }}
          >
            {t('reminders.s2', { defaultValue: 'Coming up soon' }).toUpperCase()}
          </Text>
          <Surface padding={0} radiusKey="lg" variant="outlined">
            {soon.map((row, index) => (
              <ReminderRowView
                key={row.id}
                row={row}
                divider={index > 0}
                action={<UpdatePill variant="outline" onPress={onUpdate} />}
              />
            ))}
          </Surface>
        </Stack>
      ) : null}

      {ok.length > 0 ? <UpToDateSection rows={ok} /> : null}
    </ScrollView>
  );
}

/** Green collapsible "Up to date" — collapsed by default, checkmark rows. */
function UpToDateSection({ rows }: { rows: ReminderRow[] }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [expanded, setExpanded] = useState(false);

  return (
    <Stack gap={2}>
      <Pressable
        onPress={() => setExpanded((e) => !e)}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}
      >
        <Text
          variant="caption"
          weight="600"
          compact
          style={{ color: theme.successInk, letterSpacing: 0.8, flex: 1 }}
        >
          {t('reminders.s3', { defaultValue: 'Up to date' }).toUpperCase()} · {rows.length}
        </Text>
        <Text variant="label" weight="600" compact style={{ color: theme.successInk }}>
          {expanded ? '−' : '+'}
        </Text>
      </Pressable>
      {expanded ? (
        <Surface padding={0} radiusKey="lg" variant="outlined">
          {rows.map((row, index) => (
            <ReminderRowView
              key={row.id}
              row={row}
              divider={index > 0}
              action={<CheckGlyph color={theme.success} />}
            />
          ))}
        </Surface>
      ) : null}
    </Stack>
  );
}

function ReminderRowView({
  row,
  divider,
  action,
}: {
  row: ReminderRow;
  divider: boolean;
  action: React.ReactNode;
}) {
  const { t } = useTranslation();
  const theme = useTheme();

  const ageLabel =
    row.months === null
      ? t('reminders.notAdded', { defaultValue: 'Not added yet' })
      : t('reminders.ago', {
          defaultValue: '{{count}} months ago',
          count: row.months,
        });

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        paddingHorizontal: space[4],
        paddingVertical: space[3],
        borderTopWidth: divider ? 1 : 0,
        borderTopColor: theme.border,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text variant="body" tone="primary" weight="600" compact numberOfLines={1}>
          {row.label}
        </Text>
        <Text variant="caption" tone="tertiary" compact>
          {ageLabel}
        </Text>
      </View>
      {action}
    </View>
  );
}

function UpdatePill({
  variant,
  onPress,
}: {
  variant: 'filled' | 'outline';
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const filled = variant === 'filled';

  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={t('reminders.update', { defaultValue: 'Update' })}
      style={({ pressed }) => ({
        borderRadius: radius.pill,
        paddingHorizontal: space[4],
        paddingVertical: space[1],
        backgroundColor: filled ? theme.accent : 'transparent',
        borderWidth: filled ? 0 : 1,
        borderColor: theme.accent,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Text
        variant="label"
        weight="700"
        compact
        style={{ color: filled ? theme.accentContrast : theme.accent }}
      >
        {t('reminders.update', { defaultValue: 'Update' })}
      </Text>
    </Pressable>
  );
}

function CheckGlyph({ color }: { color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4.5 12.5 L9.5 17.5 L19.5 6.5"
        stroke={color}
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export default withAuthRoute(RemindersScreen);
