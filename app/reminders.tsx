import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import {
  BottomBar,
  Button,
  ListGroup,
  ListRow,
  NativeHeader,
  Stack,
  Text,
} from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import {
  photoAgeMonths,
  SLOT_LABELS,
  triageBucket,
  TYPED_PHOTO_SLOTS,
  type TriageBucket,
} from '@/src/lib/freshness';
import { withAuthRoute } from '@/src/lib/route-guard';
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
      <NativeHeader title={t('reminders.title', { defaultValue: 'Keep your profile current' })} />
      {load.status === 'loading' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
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
          <Text variant="callout" tone="secondary" align="center">
            {load.message}
          </Text>
          <Button
            label={t('profile.errors.retry')}
            variant="secondary"
            size="md"
            onPress={() => {
              setLoad({ status: 'loading' });
              void load_();
            }}
          />
        </View>
      ) : (
        <RemindersBody rows={buildRows(load.profile.media, t)} onUpdate={openGallery} />
      )}
    </View>
  );
}

// =============================================================================
// Body — the three triage sections, as inset grouped lists.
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
  const needsWork = now.length + soon.length > 0;

  // QA 2026-11-02: six identical primary "Update" pills competed with each
  // other, and every one of them went to the same gallery. The rows are
  // tappable list rows, and the screen has ONE primary action.
  return (
    <>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[8],
          gap: space[6],
        }}
        showsVerticalScrollIndicator={false}
      >
        <WithPageIllustration kind="stopwatch">
          <Text variant="callout" tone="secondary">
            {t('reminders.sub', {
              defaultValue: 'Up-to-date profiles rank higher in search results',
            })}
          </Text>
        </WithPageIllustration>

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
      </ScrollView>

      {/* The one committing action docks at the bottom of a pushed screen. */}
      {needsWork ? (
        <ReminderBar>
          <Button
            label={t('reminders.updateCta')}
            variant="primary"
            size="lg"
            fullWidth
            onPress={onUpdate}
          />
        </ReminderBar>
      ) : null}
    </>
  );
}

function ReminderBar({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <BottomBar
      style={{ backgroundColor: theme.bg, paddingHorizontal: 0, paddingTop: 0, paddingBottom: 0, gap: 0 }}
    >
      <View
        style={{
          paddingHorizontal: space[4],
          paddingVertical: space[3],
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: theme.border,
        }}
      >
        {children}
      </View>
    </BottomBar>
  );
}

function ageLabelOf(
  row: ReminderRow,
  t: (key: string, options?: Record<string, unknown>) => string,
): string {
  return row.months === null
    ? t('reminders.notAdded', { defaultValue: 'Not added yet' })
    : t('reminders.ago', { defaultValue: '{{count}} months ago', count: row.months });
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
  const { t } = useTranslation();
  return (
    <ListGroup header={title}>
      {rows.map((row) => (
        <ListRow key={row.id} title={row.label} value={ageLabelOf(row, t)} onPress={onPress} />
      ))}
    </ListGroup>
  );
}

/** Collapsible "Up to date" — collapsed by default. */
function UpToDateSection({ rows, onPress }: { rows: ReminderRow[]; onPress: () => void }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const [expanded, setExpanded] = useState(false);
  const label = t('reminders.s3', { defaultValue: 'Up to date' });

  return (
    <Stack gap={2}>
      <Pressable
        onPress={() => setExpanded((e) => !e)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${label}, ${rows.length}`}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[2],
          minHeight: MIN_TOUCH_TARGET,
          paddingHorizontal: space[4],
        }}
      >
        <Text variant="footnote" tone="secondary" style={{ flex: 1 }}>
          {`${label} · ${rows.length}`}
        </Text>
        {/* Disclosure chevron: points forward when closed, down when open. */}
        <View
          style={{
            transform: [{ rotate: expanded ? '90deg' : i18n.language === 'en' ? '0deg' : '180deg' }],
          }}
        >
          <Svg width={8} height={14} viewBox="0 0 8 14">
            <Path
              d="M1 1l6 6-6 6"
              stroke={theme.text.tertiary}
              strokeWidth={2}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </View>
      </Pressable>
      {expanded ? (
        <ListGroup>
          {rows.map((row) => (
            <ListRow key={row.id} title={row.label} value={ageLabelOf(row, t)} onPress={onPress} />
          ))}
        </ListGroup>
      ) : null}
    </Stack>
  );
}

export default withAuthRoute(RemindersScreen);
