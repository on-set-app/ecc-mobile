import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { BackLink, Button, Stack, Surface, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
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
//   Needs updating now  — ≥12mo OR not added yet
//   Coming up soon      — 9–12mo
//   Up to date          — <9mo · collapsible with checkmarks
// Every row, and the one primary "Update photos" button, routes to the
// profile-edit gallery (deep-expanded via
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

const ROW_MIN_HEIGHT = 56;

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
        const message = apiErrorCopy(err, t, { fallbackKey: 'profile.errors.load' });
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
          {/* One back affordance, everywhere: the plain "Back" text link
              (decorative arrows removed, production round 1). */}
          <BackLink onPress={() => safeBack(router, '/(tabs)' as never)} />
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

  const now = rows.filter((r) => r.bucket === 'now');
  const soon = rows.filter((r) => r.bucket === 'soon');
  const ok = rows.filter((r) => r.bucket === 'ok');

  // QA 2026-11-02: six identical primary "Update" pills competed with each
  // other, and every one of them went to the same gallery. The rows are now
  // tappable list rows, and the screen has ONE primary action.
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
        <ReminderSection
          title={t('reminders.s1', { defaultValue: 'Needs updating now' })}
          rows={now}
          onPress={onUpdate}
        />
      ) : null}

      {soon.length > 0 ? (
        <ReminderSection
          title={t('reminders.s2', { defaultValue: 'Coming up soon' })}
          rows={soon}
          onPress={onUpdate}
        />
      ) : null}

      {ok.length > 0 ? <UpToDateSection rows={ok} onPress={onUpdate} /> : null}

      {now.length + soon.length > 0 ? (
        <Button
          label={t('reminders.updateCta')}
          variant="primary"
          size="lg"
          fullWidth
          onPress={onUpdate}
        />
      ) : null}
    </ScrollView>
  );
}

function ReminderSection({
  title,
  rows,
  onPress,
}: {
  title: string;
  rows: ReminderRow[];
  onPress: () => void;
}) {
  return (
    <Stack gap={2}>
      {/* Section heads: weight and size, never uppercase/tracking — Arabic
          has no capitals and letterSpacing breaks its joining. */}
      <Text variant="label" tone="secondary" weight="600">
        {title}
      </Text>
      <Surface padding={0} radiusKey="lg" variant="outlined">
        {rows.map((row, index) => (
          <ReminderRowView key={row.id} row={row} divider={index > 0} onPress={onPress} />
        ))}
      </Surface>
    </Stack>
  );
}

/** Collapsible "Up to date" — collapsed by default, checkmark rows. */
function UpToDateSection({ rows, onPress }: { rows: ReminderRow[]; onPress: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [expanded, setExpanded] = useState(false);

  return (
    <Stack gap={2}>
      <Pressable
        onPress={() => setExpanded((e) => !e)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[2],
          minHeight: MIN_TOUCH_TARGET,
        }}
      >
        <Text variant="label" tone="secondary" weight="600" style={{ flex: 1 }}>
          {t('reminders.s3', { defaultValue: 'Up to date' })} · {rows.length}
        </Text>
        <Text variant="h3" tone="secondary" compact>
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
              onPress={onPress}
              trailing={<CheckGlyph color={theme.text.tertiary} />}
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
  onPress,
  trailing,
}: {
  row: ReminderRow;
  divider: boolean;
  onPress: () => void;
  trailing?: React.ReactNode;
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
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${row.label}, ${ageLabel}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        minHeight: ROW_MIN_HEIGHT,
        paddingHorizontal: space[4],
        paddingVertical: space[2],
        borderTopWidth: divider ? 1 : 0,
        borderTopColor: theme.border,
        backgroundColor: pressed ? theme.chip : 'transparent',
      })}
    >
      <View style={{ flex: 1 }}>
        <Text variant="body" tone="primary" weight="600" compact numberOfLines={1}>
          {row.label}
        </Text>
        <Text
          variant="bodySm"
          compact
          style={{ color: row.bucket === 'now' ? theme.warningInk : theme.text.tertiary }}
        >
          {ageLabel}
        </Text>
      </View>
      {trailing}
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
