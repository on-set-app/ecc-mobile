import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Avatar,
  Button,
  DrillInIcon,
  Segment,
  Stack,
  Surface,
  Tag,
  Text,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { safeBack } from '@/src/lib/safe-back';
import {
  listProjectApplications,
  rejectApplication,
  shortlistApplication,
} from '@/src/lib/application-client';
import { formatZodIssues } from '@/src/lib/zod-i18n';
import type { ApplicationFolder } from '@/src/shared/enums';
import type { ApplicantSort, ApplicationView } from '@/src/shared/dto/application';

// =============================================================================
// Producer applications list — Sprint 4 marketplace review surface.
// -----------------------------------------------------------------------------
// Folder-segmented list of applications to a single project. Tap a row to
// open the application detail (shortlist / reject buttons live there). Quick
// actions (✓ shortlist / ✕ reject) inline on each SUBMITTED row so the
// producer can triage without leaving the list — matches Backstage's
// triage-card pattern.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: ApplicationView[]; nextCursor: string | null };

const FOLDER_OPTIONS: ApplicationFolder[] = ['to_review', 'shortlist', 'booked', 'no'];

export default function ProjectApplicationsScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();

  const [folder, setFolder] = useState<ApplicationFolder>('to_review');
  // ON-SET Phase 6 — trust-first by default. A producer can switch back to
  // recency, but the fair order is the one they see first.
  const [sort, setSort] = useState<ApplicantSort>('TRUST');
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [busyId, setBusyId] = useState<string | null>(null);
  const hasLoadedRef = useRef(false);

  const refresh = useCallback(
    async (selected: ApplicationFolder, selectedSort: ApplicantSort) => {
      if (!id) return;
      try {
        const result = await listProjectApplications(id, {
          folder: selected,
          limit: 20,
          sort: selectedSort,
        });
        setLoad({ status: 'ready', items: result.items, nextCursor: result.nextCursor });
        hasLoadedRef.current = true;
      } catch (err) {
        if (!hasLoadedRef.current) {
          const message =
            err instanceof ApiError ? err.message : t('applications.errors.load');
          setLoad({ status: 'error', message });
        }
        toast.showServerError(
          err instanceof ApiError ? err.message : t('applications.errors.load'),
        );
      }
    },
    [id, t, toast],
  );

  // Re-fetch on focus + when the segment changes.
  useFocusEffect(
    useCallback(() => {
      void refresh(folder, sort);
    }, [folder, sort, refresh]),
  );

  const onShortlist = async (app: ApplicationView) => {
    if (busyId) return;
    setBusyId(app.id);
    try {
      await shortlistApplication(app.id);
      await refresh(folder, sort);
    } catch (err) {
      toast.showServerError(
        err instanceof ApiError ? err.message : t('applications.errors.shortlistFailed'),
      );
    } finally {
      setBusyId(null);
    }
  };

  const onReject = async (app: ApplicationView) => {
    if (busyId) return;
    setBusyId(app.id);
    try {
      await rejectApplication(app.id);
      await refresh(folder, sort);
    } catch (err) {
      toast.showServerError(
        err instanceof ApiError ? err.message : t('applications.errors.rejectFailed'),
      );
    } finally {
      setBusyId(null);
    }
  };

  // Suppress unused-import warning when formatZodIssues isn't needed here yet.
  void formatZodIssues;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: space[5],
          paddingTop: space[2],
          paddingBottom: space[3],
        }}
      >
        <Pressable
          onPress={() => safeBack(router, '/(tabs)/projects')}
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
      </View>

      <View style={{ paddingHorizontal: space[5], paddingBottom: space[3] }}>
        <Stack gap={3}>
          <Text variant="display" tone="primary">
            {t('applications.tabTitle')}
          </Text>
          <Segment<ApplicationFolder>
            value={folder}
            onChange={setFolder}
            options={FOLDER_OPTIONS.map((f) => ({
              value: f,
              label: t(`applications.folder${capitalize(f)}`),
            }))}
          />
          <Segment<ApplicantSort>
            value={sort}
            onChange={setSort}
            options={[
              { value: 'TRUST', label: t('applications.sort.trust') },
              { value: 'NEWEST', label: t('applications.sort.newest') },
            ]}
          />
        </Stack>
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: space[5],
          paddingBottom: space[16],
        }}
      >
        {load.status === 'loading' ? (
          <View style={{ paddingVertical: space[10], alignItems: 'center' }}>
            <ActivityIndicator color={theme.accent} />
          </View>
        ) : load.status === 'error' ? (
          <Surface padding={4} radiusKey="md" variant="outlined">
            <Text variant="body" tone="primary">
              {load.message}
            </Text>
          </Surface>
        ) : load.items.length === 0 ? (
          <Surface padding={5} radiusKey="lg" variant="outlined">
            <Text variant="body" tone="primary" align="center">
              {t('applications.emptyForProducer')}
            </Text>
          </Surface>
        ) : (
          <Stack gap={3}>
            {load.items.map((app) => (
              <ApplicationRow
                key={app.id}
                app={app}
                lang={lang}
                busy={busyId === app.id}
                onShortlist={() => onShortlist(app)}
                onReject={() => onReject(app)}
                onPress={() =>
                  router.push({
                    pathname: '/applications/[id]',
                    params: { id: app.id },
                  } as never)
                }
              />
            ))}
            {/* Naming the ranking inputs is part of the anti-pay-to-win
                commitment: a producer can only trust the order if they can
                read what produced it — and see that money isn't in it. */}
            <Text variant="caption" tone="tertiary" align="center">
              {t(
                sort === 'TRUST'
                  ? 'applications.sort.trustFooter'
                  : 'applications.sort.newestFooter',
              )}
            </Text>
          </Stack>
        )}
      </ScrollView>
      </SafeAreaView>
    </View>
  );
}

// =============================================================================
// ApplicationRow — single application card with talent preview + quick actions.
// =============================================================================
function ApplicationRow({
  app,
  lang,
  busy,
  onShortlist,
  onReject,
  onPress,
}: {
  app: ApplicationView;
  lang: 'en' | 'ar';
  busy: boolean;
  onShortlist: () => void;
  onReject: () => void;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme(lang);
  if (!app.talent) return null;
  const { talent } = app;

  const meta = [
    talent.gender ? t(`projects.role.genderOptions.${talent.gender}`, { defaultValue: talent.gender }) : null,
    talent.ageYears !== null ? `${talent.ageYears}` : null,
    `${talent.city}, ${talent.governorate}`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable onPress={onPress} hitSlop={4}>
      <Surface padding={4} radiusKey="lg" variant="outlined">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <Avatar
            photoUrl={talent.primaryPhotoUrl}
            name={talent.displayName}
            size={56}
          />
          <View style={{ flex: 1, gap: 2 }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: space[2],
                flexWrap: 'wrap',
              }}
            >
              <Text variant="h3" tone="primary" weight="600" numberOfLines={1}>
                {talent.displayName}
              </Text>
              {/* The two visible ranking inputs, shown on the row that they
                  ordered. A producer seeing an applicant ranked first should
                  be able to see why without opening anything. */}
              {talent.verifiedAt ? (
                <Tag label={t('applications.trust.verified')} tone="success" size="sm" />
              ) : null}
              {app.hasTape ? (
                <Tag label={t('applications.trust.hasTape')} tone="neutral" size="sm" />
              ) : null}
            </View>
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              {meta}
            </Text>
            {talent.highlightSkills.length > 0 ? (
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  gap: space[1],
                  marginTop: 4,
                }}
              >
                {talent.highlightSkills.map((s) => (
                  <Tag key={s} label={s.replace(/_/g, ' ')} />
                ))}
              </View>
            ) : null}
          </View>
          <DrillInIcon direction="forward" size={24} />
        </View>

        {/* Quick actions — only on SUBMITTED rows (the to_review folder). */}
        {app.status === 'SUBMITTED' ? (
          <View style={{ marginTop: space[3] }}>
            <Stack direction="row" gap={2}>
              <View style={{ flex: 1 }}>
                <Button
                  label={t('applications.shortlistCta')}
                  variant="primary"
                  size="sm"
                  fullWidth
                  loading={busy}
                  disabled={busy}
                  onPress={onShortlist}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  label={t('applications.rejectCta')}
                  variant="ghost"
                  size="sm"
                  fullWidth
                  disabled={busy}
                  onPress={onReject}
                />
              </View>
            </Stack>
          </View>
        ) : null}
      </Surface>
    </Pressable>
  );
}

function capitalize(s: string): string {
  if (!s) return s;
  // Folder mnemonics are snake_case; convert to PascalCase for the i18n key
  // (folder_to_review → ToReview).
  return s
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}
