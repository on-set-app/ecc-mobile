import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, View } from 'react-native';

import {
  Button,
  Disclosure,
  EmptyState,
  ListGroup,
  ListRow,
  NativeHeader,
  ScreenShell,
  Section,
  Text,
  useScrollUnderNavBar,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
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
import { PROFILE_GALLERY_ROUTE } from '@/src/lib/profile-edit-routes';
import type { MediaAssetView } from '@/src/shared/dto/media';
import type { TalentPublicView } from '@/src/shared/dto/talent';

// =============================================================================
// /reminders — "Keep your profile current" (ON-SET Phase 4 §1.6).
// -----------------------------------------------------------------------------
// No design of its own; built from the design's parts: Back and the compact
// title, one line on why, then six rows (five typed photo slots + the
// showreel), each aged from `capturedAt ?? createdAt` and triaged into
// three sections of camera icon rows:
//   Needs updating now  — ≥12mo OR not added yet
//   Coming up soon      — 9–12mo
//   Up to date          — <9mo · a closed disclosure card
// Every row, and the one gold "Update photos" in the page, routes to the
// Manage media page (PROFILE_GALLERY_ROUTE). Adult cadence only;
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
    label: t('profile.showreel.label'),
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

  const openGallery = () => router.push(PROFILE_GALLERY_ROUTE as never);

  const underNavBar = useScrollUnderNavBar();
  return (
    <ScreenShell underNavBar>
      <ScrollView
        {...underNavBar}
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[12],
          gap: space[6],
        }}
      >
        <NativeHeader title={t('reminders.title')} backFallback="/(tabs)/me" />
        {load.status === 'loading' ? (
          <View style={{ paddingVertical: space[8], alignItems: 'center' }}>
            <ActivityIndicator color={theme.text.secondary} accessibilityLabel={t('common.loading')} />
          </View>
        ) : load.status === 'error' ? (
          <EmptyState
            message={load.message}
            action={{
              label: t('profile.errors.retry'),
              onPress: () => {
                setLoad({ status: 'loading' });
                void load_();
              },
            }}
          />
        ) : (
          <RemindersBody rows={buildRows(load.profile.media, t)} onUpdate={openGallery} />
        )}
      </ScrollView>
    </ScreenShell>
  );
}

// =============================================================================
// Body — the line on why, the triage sections as cards of camera rows, the
// one gold "Update photos" in the page.
// =============================================================================

function RemindersBody({ rows, onUpdate }: { rows: ReminderRow[]; onUpdate: () => void }) {
  const { t } = useTranslation();

  const now = rows.filter((r) => r.bucket === 'now');
  const soon = rows.filter((r) => r.bucket === 'soon');
  const ok = rows.filter((r) => r.bucket === 'ok');
  const needsWork = now.length + soon.length > 0;

  // QA 2026-11-02: every row goes to the same gallery, so the rows are plain
  // list rows and the screen has ONE primary action.
  return (
    <>
      <Text variant="callout" tone="secondary">
        {t('reminders.sub')}
      </Text>

      {now.length > 0 ? <ReminderSection title={t('reminders.s1')} rows={now} onPress={onUpdate} /> : null}
      {soon.length > 0 ? <ReminderSection title={t('reminders.s2')} rows={soon} onPress={onUpdate} /> : null}

      {/* Up to date: closed until asked, as the design's disclosure card. */}
      {ok.length > 0 ? (
        <Disclosure title={`${t('reminders.s3')} · ${ok.length}`}>
          {ok.map((row) => (
            <ReminderRowView key={row.id} row={row} onPress={onUpdate} />
          ))}
        </Disclosure>
      ) : null}

      {needsWork ? (
        <Button label={t('reminders.updateCta')} variant="primary" size="lg" fullWidth onPress={onUpdate} />
      ) : null}
    </>
  );
}

function ReminderRowView({ row, onPress }: { row: ReminderRow; onPress: () => void }) {
  const { t } = useTranslation();
  const age =
    row.months === null ? t('reminders.notAdded') : t('reminders.ago', { count: row.months });
  return <ListRow icon={row.id === 'showreel' ? 'film' : 'camera'} title={row.label} subtitle={age} onPress={onPress} />;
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
    <Section title={title}>
      <ListGroup>
        {rows.map((row) => (
          <ReminderRowView key={row.id} row={row} onPress={onPress} />
        ))}
      </ListGroup>
    </Section>
  );
}

export default withAuthRoute(RemindersScreen);
