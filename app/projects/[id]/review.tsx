import { Image } from 'expo-image';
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
  Button,
  ProgressBar,
  Stack,
  Surface,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { usePayLabel } from '@/src/design/components/PayBadge';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { rangeSeparator } from '@/src/i18n/glyphs';
import { ApiError } from '@/src/lib/api';
import { AR_INTL_LOCALE } from '@/src/lib/intl-locale';
import { governorateLabel, locationLabel } from '@/src/lib/location-labels';
import { PROJECT_ERROR_CODES, getProject, submitProject } from '@/src/lib/project-client';
import { getOwnProducerProfile } from '@/src/lib/producer-client';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import {
  PROJECT_WIZARD_STEPS,
  PROJECT_WIZARD_STEPS_TOTAL,
} from '@/src/shared/constants/wizard';
import type { ProjectView, RoleView } from '@/src/shared/dto/project';
import { formatShootWindow } from '@/src/lib/shoot-window';

// =============================================================================
// Wizard step 4 — Review & submit (Sprint 3).
// -----------------------------------------------------------------------------
// Final read-only confirmation screen of the producer wizard. Surfaces the
// full project body (identity / logistics / roles) in a scannable column,
// then a single primary CTA submits to moderation.
//
// Server contract (POST /v1/projects/:id/submit):
//   - Producer must be verified         → 403 PRODUCER_NOT_VERIFIED
//   - Project must be DRAFT              → 409 PROJECT_INVALID_TRANSITION
//   - Project must have ≥1 role          → 409 PROJECT_REQUIRES_ROLE
// All three errors are mapped to localized toast messages so the producer
// knows exactly what to fix before retrying.
//
// On success: replaces this step with /projects/[id]/submitted, which says
// what happens next and leads home or to the (now PENDING_REVIEW) project.
// =============================================================================

const STEPS_TOTAL = PROJECT_WIZARD_STEPS_TOTAL;

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; project: ProjectView };

function ReviewScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [submitting, setSubmitting] = useState(false);
  // Q2.2 (P-17): the review step is the last stop before Submit — show the
  // verification requirement here too, not only as a post-refusal toast.
  // `null` = unknown yet (still loading / fetch failed) and renders nothing.
  const [verified, setVerified] = useState<boolean | null>(null);
  const hasLoadedRef = useRef(false);
  const toast = useToast();
  const confirmSheet = useConfirmSheet();

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      const [project, profile] = await Promise.all([
        getProject(id),
        getOwnProducerProfile().catch(() => null),
      ]);
      setLoad({ status: 'ready', project });
      if (profile) setVerified(profile.verified);
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        const message =
          err instanceof ApiError ? err.message : t('projects.errors.load');
        setLoad({ status: 'error', message });
      }
    }
  }, [id, t]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const onSubmit = useCallback(async () => {
    if (!id || submitting) return;
    if (load.status !== 'ready') return;
    setSubmitting(true);
    try {
      await submitProject(id);
      // Production round 1 (decision 9): a success screen with a way home,
      // instead of the project detail four wizard screens deep.
      router.replace({ pathname: '/projects/[id]/submitted', params: { id } } as never);
    } catch (err) {
      if (err instanceof ApiError) {
        // Map known server-side error codes to localized copy. Unknown codes
        // fall through to the generic submit error.
        if (err.code === PROJECT_ERROR_CODES.ProducerNotVerified) {
          // Q2.2 (P-17): a toast alone left the producer stuck on this
          // screen with no path forward. Offer the CTA to /verify-producer
          // right in the refusal.
          setVerified(false);
          confirmSheet.show({
            title: t('projects.verifyBanner.title'),
            message: t('projects.review.errors.notVerified'),
            cancelLabel: t('common.cancel'),
            actions: [
              {
                label: t('projects.review.errors.notVerifiedCta'),
                variant: 'primary',
                onPress: () => router.push('/verify-producer' as never),
              },
            ],
          });
        } else if (err.code === 'PROJECT_INVALID_TRANSITION') {
          toast.showError(t('projects.review.errors.alreadySubmitted'), {
            id: 'submit-already',
          });
        } else if (err.code === PROJECT_ERROR_CODES.RequiresRole) {
          toast.showError(t('projects.review.errors.minOneRole'), {
            id: 'submit-no-role',
          });
        } else {
          toast.showServerError(err.message);
        }
      } else {
        toast.showError(t('projects.review.errors.submit'));
      }
    } finally {
      setSubmitting(false);
    }
  }, [confirmSheet, id, load, router, submitting, t, toast]);

  if (load.status === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </View>
    );
  }

  if (load.status === 'error') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: space[5],
          }}
        >
          <Stack gap={4} style={{ alignItems: 'center' }}>
            <Text variant="h3" tone="primary">
              {t('projects.errors.title')}
            </Text>
            <Text variant="body" tone="secondary" align="center">
              {load.message}
            </Text>
            <Button
              label={t('common.back')}
              variant="secondary"
              size="md"
              onPress={() => safeBack(router, '/(tabs)/projects')}
            />
          </Stack>
        </View>
      </View>
    );
  }

  const { project } = load;
  const locationText = project.city
    ? locationLabel(project.city, project.governorate, lang)
    : governorateLabel(project.governorate, lang);
  const dateRange = formatShootWindow(project, lang, {
    year: 'always',
    separator: rangeSeparator(lang),
    daysCount: (count) => t('roles.shootDaysCount', { count }),
  });
  const canSubmit = project.roles.length > 0 && !submitting;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
      {/* Step counter row — same pattern as logistics/roles. */}
      <View
        style={{ paddingHorizontal: space[5], paddingTop: space[3], gap: space[3] }}
      >
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <Pressable
            onPress={() => safeBack(router, '/(tabs)/projects')}
            hitSlop={14}
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
          >
            <Text variant="label" tone="secondary">
              {t('common.back')}
            </Text>
          </Pressable>
          <Text variant="caption" tone="tertiary">
            {t('projects.new.stepLabel', {
              current: PROJECT_WIZARD_STEPS.REVIEW,
              total: STEPS_TOTAL,
            })}
          </Text>
        </View>
        <ProgressBar value={PROJECT_WIZARD_STEPS.REVIEW} max={STEPS_TOTAL} />
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: space[5],
          paddingTop: space[6],
          paddingBottom: space[16],
        }}
        keyboardShouldPersistTaps="handled"
      >
        <Stack gap={6}>
          {/* Title block */}
          <Stack gap={2}>
            <Text variant="display" tone="primary">
              {t('projects.review.title')}
            </Text>
            <Text variant="body" tone="secondary">
              {t('projects.review.subtitle')}
            </Text>
          </Stack>

          {/* SECTION — Identity. The cover leads, as it will on the call. */}
          <ReviewSection title={t('projects.review.sectionIdentity')}>
            <Stack gap={3}>
              {project.coverUrl ? (
                <Image
                  source={{ uri: project.coverUrl }}
                  style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: radius.md }}
                  contentFit="cover"
                  accessibilityLabel={t('projects.review.coverA11y')}
                />
              ) : (
                <Text variant="caption" tone="tertiary">
                  {t('projects.review.noCover')}
                </Text>
              )}
              <Text variant="h2" tone="primary" weight="600">
                {project.title}
              </Text>
              <Text variant="caption" tone="secondary">
                {t(`projects.types.${project.type}`)}
              </Text>
              <Text variant="body" tone="primary">
                {project.description}
              </Text>
            </Stack>
          </ReviewSection>

          {/* SECTION — Logistics */}
          <ReviewSection title={t('projects.review.sectionLogistics')}>
            <Stack gap={3}>
              <KeyValueRow
                label={t('projects.detail.shootDatesLabel')}
                value={dateRange ?? t('projects.detail.tbd')}
              />
              <KeyValueRow
                label={t('projects.logistics.locationHeader', {
                  defaultValue: 'Location',
                })}
                value={locationText}
              />
              <KeyValueRow
                label={t('projects.logistics.applyDeadlineLabel')}
                value={
                  project.applyDeadline
                    ? formatReviewDate(project.applyDeadline, lang)
                    : t('projects.review.noDeadline')
                }
              />
              {/* Private: shown to the producer here, to talent only once a
                  booking is accepted. */}
              <KeyValueRow
                label={t('projects.logistics.addressLabel')}
                value={project.addressLine ?? t('projects.review.noAddress')}
              />
            </Stack>
          </ReviewSection>

          {/* SECTION — Roles */}
          <ReviewSection
            title={t('projects.review.sectionRoles', {
              count: project.roles.length,
            })}
          >
            {project.roles.length === 0 ? (
              <Text variant="caption" tone="danger">
                {t('projects.review.errors.minOneRole')}
              </Text>
            ) : (
              <Stack gap={3}>
                {project.roles.map((role) => (
                  <RoleSummary key={role.id} role={role} />
                ))}
              </Stack>
            )}
          </ReviewSection>

          {/* Q2.2 (P-17): say up front, before the tap, that Submit will be
              refused until the account is verified. */}
          {verified === false ? (
            <Pressable
              onPress={() => router.push('/verify-producer' as never)}
              accessibilityRole="button"
              accessibilityLabel={t('projects.verifyBanner.cta')}
            >
              <Surface padding={4} radiusKey="lg" variant="outlined">
                <Stack gap={1}>
                  <Text variant="body" tone="primary" weight="600">
                    {t('projects.verifyBanner.title')}
                  </Text>
                  <Text variant="caption" tone="secondary">
                    {t('projects.verifyBanner.body')}
                  </Text>
                  <View style={{ paddingTop: space[2] }}>
                    <Text variant="label" tone="accent" weight="700">
                      {t('projects.verifyBanner.cta')}
                    </Text>
                  </View>
                </Stack>
              </Surface>
            </Pressable>
          ) : null}

          {/* CTA */}
          <Button
            label={
              submitting
                ? t('projects.review.submitting')
                : t('projects.review.submitCta')
            }
            variant="primary"
            size="lg"
            fullWidth
            loading={submitting}
            disabled={!canSubmit}
            onPress={onSubmit}
          />
        </Stack>
      </ScrollView>
      </SafeAreaView>
    </View>
  );
}

// =============================================================================
// Local primitives — kept inline because they're specific to the review
// screen's content shape; not yet promoted to the design system.
// =============================================================================
function ReviewSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Stack gap={3}>
      <Text
        variant="caption"
        tone="tertiary"
        weight="600"
        style={{ letterSpacing: 0.6 }}
      >
        {title.toUpperCase()}
      </Text>
      <Surface padding={5} radiusKey="lg" variant="outlined">
        {children}
      </Surface>
    </Stack>
  );
}

function KeyValueRow({ label, value }: { label: string; value: string }) {
  return (
    <View>
      <Text variant="caption" tone="tertiary">
        {label}
      </Text>
      <View style={{ height: 4 }} />
      <Text variant="body" tone="primary" weight="500">
        {value}
      </Text>
    </View>
  );
}

function RoleSummary({ role }: { role: RoleView }) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme();
  const { label: payLabel } = usePayLabel(role.payStatus, role.payAmountEgp, lang);
  const meta = [
    t(`projects.role.categoryOptions.${role.category}`),
    t('projects.review.headcountInline', { count: role.headcount }),
    role.gender ? t(`projects.role.genderOptions.${role.gender}`) : null,
    payLabel,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View
      style={{
        borderTopColor: theme.border,
        borderTopWidth: StyleSheet.hairlineWidth,
        paddingTop: space[3],
      }}
    >
      <Text variant="h3" tone="primary" weight="600" numberOfLines={1}>
        {role.title}
      </Text>
      <View style={{ height: 4 }} />
      <Text variant="caption" tone="secondary">
        {meta}
      </Text>
      {role.description ? (
        <>
          <View style={{ height: space[2] }} />
          <Text variant="bodySm" tone="primary" numberOfLines={3}>
            {role.description}
          </Text>
        </>
      ) : null}
    </View>
  );
}

/** Stored as midnight UTC (the DateField encoding), so format in UTC. */
function formatReviewDate(iso: string, lang: 'en' | 'ar'): string {
  return new Date(iso).toLocaleDateString(lang === 'ar' ? AR_INTL_LOCALE : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export default withProducerRoute(ReviewScreen);
