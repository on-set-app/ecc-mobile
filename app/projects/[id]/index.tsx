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
  DrillInIcon,
  ProgressBar,
  ProjectStatusBadge,
  Stack,
  Surface,
  Tag,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { rangeSeparator } from '@/src/i18n/glyphs';
import { ApiError } from '@/src/lib/api';
import {
  deleteProject,
  getProject,
  getProjectStats,
  markApplicationsSeen,
  PROJECT_ERROR_CODES,
} from '@/src/lib/project-client';
import { governorateLabel, locationLabel } from '@/src/lib/location-labels';
import { emptyStats } from '@/src/lib/project-stats';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { ProjectCoverCard } from '@/src/screens/projects/ProjectCoverCard';
import { ProjectDashboardCard } from '@/src/screens/projects/ProjectDashboardCard';
import { ReopenApplicationsCard } from '@/src/screens/projects/ReopenApplicationsCard';
import type { ProjectStats, ProjectView } from '@/src/shared/dto/project';
import { AR_INTL_LOCALE } from '@/src/lib/intl-locale';

// =============================================================================
// Project detail — read view + DRAFT re-entry hub.
// -----------------------------------------------------------------------------
// Layout (top → bottom), refined per refinement-pass-2026-05-04.md:
//   1. Nav row              — back (chevron + label), no badge here (promoted to hero)
//   2. Hero                  — title (display) + status badge (size=md) + type/location/date chips
//   3. REJECTED banner       — only if status === REJECTED, danger-tinted Surface
//   4. DRAFT progress        — checklist + ProgressBar + full-width COLUMN of re-entry CTAs
//                              (was: side-by-side half-width that clipped "Edit dates & location")
//   5. Roles section         — header with count + role rows (rich, with status-aware metadata)
//                              + empty state when no roles
//   6. Description section   — demoted below roles; producer needs structure first, copy second
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; project: ProjectView };

// -----------------------------------------------------------------------------
// Date formatting — display the YYYY-MM-DD portion directly to avoid TZ drift.
// `new Date(iso).toLocaleDateString()` shifts by the local UTC offset (a Cairo
// producer who entered 2027-04-15 would see 2027-04-15 or 04-16 depending on
// the moment). We render what they typed — no surprises.
// -----------------------------------------------------------------------------
function formatDateRange(
  start: string | null,
  end: string | null,
  locale: 'en' | 'ar',
): string | null {
  if (!start && !end) return null;
  const fmt = (iso: string) => {
    const ymd = iso.slice(0, 10);
    const [y, m, d] = ymd.split('-').map(Number);
    if (!y || !m || !d) return ymd;
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.toLocaleDateString(locale === 'ar' ? AR_INTL_LOCALE : 'en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  };
  // RTL-aware separator — '→' in EN, '←' in AR — so the date range reads
  // "from … to" in the correct direction in both languages.
  const arrow = rangeSeparator(locale);
  if (start && end) return `${fmt(start)}  ${arrow}  ${fmt(end)}`;
  if (start) return `${fmt(start)} ${arrow}`;
  return `${arrow} ${fmt(end!)}`;
}

function ProjectDetailScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [stats, setStats] = useState<ProjectStats | null>(null);
  const [deleting, setDeleting] = useState(false);
  const hasLoadedRef = useRef(false);
  const confirmSheet = useConfirmSheet();
  const toast = useToast();

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      // The project is the screen; the counts are furniture on it. A stats
      // failure leaves the tiles blank rather than taking the screen down.
      const [project, statRows] = await Promise.all([
        getProject(id),
        getProjectStats(id).catch(() => null),
      ]);
      setLoad({ status: 'ready', project });
      if (statRows) setStats(statRows);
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

  // The applicants screen owns marking them seen — it is the thing that
  // knows whether they reached the screen. All this does is carry the role
  // filter across so a dashboard row lands on that role's applicants.
  const openApplicants = useCallback(
    (roleId?: string) => {
      if (!id) return;
      router.push({
        pathname: '/projects/[id]/applications',
        params: roleId ? { id, roleId } : { id },
      } as never);
    },
    [id, router],
  );

  // Q2.7 (P-24): drafts had no way out. They piled up — the seeded producer
  // carried four identical "Smoke — dateless" drafts — and step 2 told the
  // producer to "discard this draft" to change a city, an instruction the app
  // could not carry out. Delete is confirmed (nothing here is recoverable)
  // and then leaves the screen; the projects tab refetches on focus, so the
  // card is gone by the time the producer sees the list.
  const onDeleteDraft = (projectId: string, title: string) => {
    confirmSheet.show({
      title: t('projects.detail.deleteDraft.confirmTitle'),
      message: t('projects.detail.deleteDraft.confirmMessage', { title }),
      actions: [
        {
          label: t('projects.detail.deleteDraft.confirmCta'),
          variant: 'destructive',
          onPress: () => {
            void (async () => {
              setDeleting(true);
              try {
                await deleteProject(projectId);
                toast.showSuccess(t('projects.detail.deleteDraft.done'));
                router.replace('/(tabs)/projects' as never);
              } catch (err) {
                // The one refusal worth naming: the call went live between
                // this screen loading and the tap. Delete is not the move
                // for a published call — Close is.
                if (
                  err instanceof ApiError &&
                  err.code === PROJECT_ERROR_CODES.NotEditable
                ) {
                  toast.showError(t('projects.detail.deleteDraft.errors.notDraft'));
                } else if (err instanceof ApiError) {
                  toast.showServerError(err.message);
                } else {
                  toast.showError(t('projects.detail.deleteDraft.errors.generic'));
                }
                setDeleting(false);
              }
            })();
          },
        },
      ],
      cancelLabel: t('common.cancel'),
    });
  };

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
  const dateRange = formatDateRange(project.shootStart, project.shootEnd, lang);

  // DRAFT completion checklist — one line per major section. Used to drive
  // both the ProgressBar value and the inline "X of Y complete" caption.
  const draftSteps = [
    { key: 'identity', done: true },
    { key: 'logistics', done: Boolean(project.shootStart && project.shootEnd) },
    { key: 'roles', done: project.roles.length > 0 },
  ];
  const completedCount = draftSteps.filter((s) => s.done).length;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
      {/* Nav row — back affordance only. Status moved to the hero. */}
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

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: space[5], paddingBottom: space[16] }}
      >
        <Stack gap={5}>
          {/* HERO — title, status, type chip, location chip, date chip. */}
          <Stack gap={3}>
            <Text variant="display" tone="primary">
              {project.title}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
              <ProjectStatusBadge status={project.status} size="md" />
              <Tag label={t(`projects.types.${project.type}`)} />
              <Tag label={locationText} icon="📍" />
              {dateRange ? <Tag label={dateRange} icon="📅" /> : null}
            </View>
          </Stack>

          {/* REJECTED banner — danger-tinted, surfaces the moderator's reason
              + a primary CTA that re-enters the wizard at logistics so the
              producer can patch (which auto-bumps to DRAFT server-side).
              The rejection metadata clears on the next save. */}
          {project.status === 'REJECTED' ? (
            <Surface padding={4} radiusKey="md" variant="outlined">
              <Stack gap={3}>
                <Text
                  variant="caption"
                  tone="danger"
                  weight="600"
                  style={{ letterSpacing: 0.6 }}
                >
                  {t('projects.detail.rejectedLabel').toUpperCase()}
                </Text>
                {project.rejectionReason ? (
                  <Text variant="body" tone="primary">
                    {project.rejectionReason}
                  </Text>
                ) : null}
                <Button
                  label={t('projects.detail.resubmitCta')}
                  variant="primary"
                  size="md"
                  fullWidth
                  onPress={() =>
                    router.push({
                      pathname: '/projects/[id]/logistics',
                      params: { id: project.id },
                    } as never)
                  }
                />
              </Stack>
            </Surface>
          ) : null}

          {/* PENDING_REVIEW notice — read-only status indicator. */}
          {project.status === 'PENDING_REVIEW' ? (
            <Surface padding={4} radiusKey="md" variant="outlined">
              <Stack gap={2}>
                <Text
                  variant="caption"
                  tone="accent"
                  weight="600"
                  style={{ letterSpacing: 0.6 }}
                >
                  {t('projects.detail.pendingReviewLabel').toUpperCase()}
                </Text>
                <Text variant="body" tone="primary">
                  {t('projects.detail.pendingReviewBody')}
                </Text>
              </Stack>
            </Surface>
          ) : null}

          {/* PUBLISHED notice + applications CTA — surface the unlock so the
              producer knows talent search is now available, and give a one-tap
              path into the applications review surface. */}
          {project.status === 'PUBLISHED' ? (
            <Surface padding={4} radiusKey="md" variant="outlined">
              <Stack gap={3}>
                <Text
                  variant="caption"
                  tone="accent"
                  weight="600"
                  style={{ letterSpacing: 0.6 }}
                >
                  {t('projects.detail.publishedLabel').toUpperCase()}
                </Text>
                <Text variant="body" tone="primary">
                  {t('projects.detail.publishedBody')}
                </Text>
                <Button
                  label={t('applications.tabTitle')}
                  variant="primary"
                  size="md"
                  fullWidth
                  onPress={() =>
                    router.push({
                      pathname: '/projects/[id]/applications',
                      params: { id: project.id },
                    } as never)
                  }
                />
              </Stack>
            </Surface>
          ) : null}

          {/* P-44 / decision G — editing a live casting call. Before this,
              nothing about a project could be changed after submit: a typo, a
              deadline, a moved shoot date or one more role all meant starting
              a new project and losing every applicant.

              Three doors, because the server treats them differently and the
              producer should know which is which BEFORE they tap. Title and
              description are what an admin approved, so changing them sends
              the call back to review; dates, deadline, address and new roles
              apply at once. The note says so. */}
          {project.status === 'PUBLISHED' ? (
            <Surface padding={4} radiusKey="md" variant="outlined">
              <Stack gap={3}>
                <Text
                  variant="caption"
                  tone="tertiary"
                  weight="600"
                  style={{ letterSpacing: 0.6 }}
                >
                  {t('projects.detail.editLive.label').toUpperCase()}
                </Text>
                <Button
                  label={t('projects.detail.editLive.details')}
                  variant="secondary"
                  size="md"
                  fullWidth
                  onPress={() =>
                    router.push({
                      pathname: '/projects/new',
                      params: { id: project.id },
                    } as never)
                  }
                />
                <Text variant="caption" tone="tertiary">
                  {t('projects.detail.editLive.reviewNote')}
                </Text>
                <Button
                  label={t('projects.detail.editLive.schedule')}
                  variant="secondary"
                  size="md"
                  fullWidth
                  onPress={() =>
                    router.push({
                      pathname: '/projects/[id]/logistics',
                      params: { id: project.id, mode: 'edit' },
                    } as never)
                  }
                />
                <Button
                  label={t('projects.detail.editLive.addRole')}
                  variant="secondary"
                  size="md"
                  fullWidth
                  onPress={() =>
                    router.push({
                      pathname: '/projects/[id]/role-builder',
                      params: { id: project.id },
                    } as never)
                  }
                />
              </Stack>
            </Surface>
          ) : null}

          {/* ON-SET Phase 9 — the cover. Editable only while DRAFT or
              REJECTED, which is what makes it moderated: the admin who
              approves the project is looking at this image. */}
          <ProjectCoverCard
            project={project}
            onChanged={(updated) => setLoad({ status: 'ready', project: updated })}
          />

          {/* ON-SET Phase 9 — where the casting actually stands. Renders
              nothing until the project has roles. */}
          <ProjectDashboardCard
            stats={stats ?? emptyStats(project.id)}
            loading={stats === null}
            onOpenAll={() => openApplicants()}
            onOpenRole={(roleId) => openApplicants(roleId)}
          />

          {/* ON-SET Phase 7 — renders only when the apply-deadline sweep
              actually closed roles on this project. */}
          <ReopenApplicationsCard
            project={project}
            onReopened={(updated) => setLoad({ status: 'ready', project: updated })}
          />

          {/* DRAFT explicit checklist (P2.3, Airbnb pattern).
              Replaces the previous progress bar with tappable rows that
              honestly say what's done (✓) and what's missing (◌). Tap a
              row to jump directly to the matching step. The Submit CTA
              only appears when every step is checked. */}
          {project.status === 'DRAFT' ? (
            <Surface padding={4} radiusKey="lg" variant="outlined">
              <Stack gap={4}>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <Text
                    variant="caption"
                    tone="tertiary"
                    weight="600"
                    style={{ letterSpacing: 0.6 }}
                  >
                    {t('projects.detail.draftProgressLabel').toUpperCase()}
                  </Text>
                  <Text variant="caption" tone="secondary" weight="600">
                    {t('projects.detail.draftCompletion', {
                      completed: completedCount,
                      total: draftSteps.length,
                    })}
                  </Text>
                </View>
                <ChecklistRow
                  done={true}
                  label={t('projects.review.sectionIdentity')}
                  hint={project.title}
                  onPress={() => {
                    /* Identity edit (re-running step 1) lands in Sprint 4 — for
                       now the row is informational. */
                  }}
                  disabled
                />
                <ChecklistRow
                  done={Boolean(project.shootStart && project.shootEnd)}
                  label={t('projects.detail.draftReentry.editLogistics')}
                  hint={dateRange ?? t('projects.detail.tbd')}
                  onPress={() =>
                    router.push({
                      pathname: '/projects/[id]/logistics',
                      params: { id: project.id },
                    } as never)
                  }
                />
                <ChecklistRow
                  done={project.roles.length > 0}
                  label={t('projects.detail.draftReentry.manageRoles')}
                  hint={t('projects.detail.rolesLabel', {
                    count: project.roles.length,
                  })}
                  onPress={() =>
                    router.push({
                      pathname: '/projects/[id]/roles',
                      params: { id: project.id },
                    } as never)
                  }
                />
                <Stack gap={2}>
                  {/* Submit CTA — primary, only enabled when the DRAFT is
                      complete (≥1 role + shoot dates set). Server-side
                      guards still enforce these invariants; pre-empting
                      here gives a more responsive UX (no round-trip just
                      to learn the project is incomplete). */}
                  {completedCount === draftSteps.length ? (
                    <Button
                      label={t('projects.detail.submitCta')}
                      variant="primary"
                      size="md"
                      fullWidth
                      onPress={() =>
                        router.push({
                          pathname: '/projects/[id]/review',
                          params: { id: project.id },
                        } as never)
                      }
                    />
                  ) : null}
                </Stack>
              </Stack>
            </Surface>
          ) : null}

          {/* Q2.7 (P-24): the way out of a draft. Ghost, below the wizard
              card and above the roles, so it reads as the last resort it is
              rather than competing with Submit. REJECTED is offered the same
              exit — the server allows it, and a rejected call the producer
              has given up on is exactly the thing that piles up. */}
          {project.status === 'DRAFT' || project.status === 'REJECTED' ? (
            <Button
              label={t('projects.detail.deleteDraft.cta')}
              variant="ghost"
              size="md"
              fullWidth
              loading={deleting}
              onPress={() => onDeleteDraft(project.id, project.title)}
            />
          ) : null}

          {/* ROLES — rich rows + empty state. */}
          <Stack gap={3}>
            <Text
              variant="caption"
              tone="tertiary"
              weight="600"
              style={{ letterSpacing: 0.6 }}
            >
              {t('projects.detail.rolesLabel', {
                count: project.roles.length,
              }).toUpperCase()}
            </Text>
            {project.roles.length === 0 ? (
              <Surface padding={4} radiusKey="md" variant="outlined">
                <Stack gap={2}>
                  <Text variant="body" tone="primary" weight="600">
                    {t('projects.detail.noRolesTitle')}
                  </Text>
                  <Text variant="caption" tone="secondary">
                    {t('projects.detail.noRolesHint')}
                  </Text>
                  {project.status === 'DRAFT' ? (
                    <Button
                      label={t('projects.detail.draftReentry.manageRoles')}
                      variant="secondary"
                      size="sm"
                      onPress={() =>
                        router.push({
                          pathname: '/projects/[id]/roles',
                          params: { id: project.id },
                        } as never)
                      }
                    />
                  ) : null}
                </Stack>
              </Surface>
            ) : (
              <Stack gap={2}>
                {project.roles.map((r) => (
                  <Surface key={r.id} padding={4} radiusKey="md" variant="outlined">
                    <Stack gap={2}>
                      <View
                        style={{
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: space[2],
                        }}
                      >
                        <Text
                          variant="h3"
                          tone="primary"
                          weight="600"
                          numberOfLines={1}
                          style={{ flex: 1 }}
                        >
                          {r.title}
                        </Text>
                        {r.payStatus === 'PAID' ? (
                          <Tag
                            tone="accent"
                            label={
                              r.payAmountEgp !== null
                                ? new Intl.NumberFormat('en-EG', {
                                    style: 'currency',
                                    currency: 'EGP',
                                    maximumFractionDigits: 0,
                                  }).format(r.payAmountEgp)
                                : 'PAID'
                            }
                          />
                        ) : (
                          <Tag
                            label={t(`projects.role.payStatus.${r.payStatus}`, {
                              defaultValue: r.payStatus,
                            })}
                          />
                        )}
                      </View>
                      <Text variant="caption" tone="secondary">
                        {[
                          t(`projects.role.categoryOptions.${r.category}`),
                          t('projects.role.headcountInline', { count: r.headcount }),
                          formatAgeRange(r.ageMin, r.ageMax),
                          r.gender
                            ? t(`projects.role.genderOptions.${r.gender}`)
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    </Stack>
                  </Surface>
                ))}
              </Stack>
            )}
          </Stack>

          {/* DESCRIPTION — demoted below roles. Producers want to triage by
              metadata first; the longform copy is reference, not headline. */}
          {project.description ? (
            <Stack gap={3}>
              <Text
                variant="caption"
                tone="tertiary"
                weight="600"
                style={{ letterSpacing: 0.6 }}
              >
                {t('projects.detail.descriptionLabel', {
                  defaultValue: 'DESCRIPTION',
                }).toUpperCase()}
              </Text>
              <Surface padding={5} radiusKey="lg" variant="outlined">
                <Text variant="body" tone="primary">
                  {project.description}
                </Text>
              </Surface>
            </Stack>
          ) : null}
        </Stack>
      </ScrollView>
      </SafeAreaView>
    </View>
  );
}

// =============================================================================
// Local primitives — InfoPill / SmallPill / PayPill.
// -----------------------------------------------------------------------------
// We don't reuse the design-system Chip here because Chip is a Pressable —
// wrong for static informational chips inside a scrolling Surface tree.
// =============================================================================
// =============================================================================
// ChecklistRow — DRAFT step row, P2.3 (Airbnb "missing fields, honestly").
// -----------------------------------------------------------------------------
// One row per step, with a leading state glyph: ✓ for done, ◌ for missing.
// Tapping the row jumps directly to the matching wizard step. The hint
// caption shows the actual current value (e.g. the date range, role count)
// so the producer immediately sees what's there without entering the step.
// =============================================================================
function ChecklistRow({
  done,
  label,
  hint,
  onPress,
  disabled,
}: {
  done: boolean;
  label: string;
  hint?: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  const { i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        paddingVertical: space[2],
        opacity: disabled ? 0.7 : 1,
      }}
    >
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: 12,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: done ? theme.accentSoft : theme.surface,
          borderWidth: 1,
          borderColor: done ? theme.accent : theme.border,
        }}
      >
        <Text
          variant="caption"
          weight="700"
          compact
          style={{
            color: done ? theme.accent : theme.text.tertiary,
            fontSize: 13,
            lineHeight: 13,
            textAlign: 'center',
          }}
        >
          {done ? '✓' : '◌'}
        </Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="body" tone="primary" weight="500" numberOfLines={1}>
          {label}
        </Text>
        {hint ? (
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {hint}
          </Text>
        ) : null}
      </View>
      {!disabled ? (
        <Text variant="label" tone="secondary">
          {lang === 'ar' ? '‹' : '›'}
        </Text>
      ) : null}
    </Pressable>
  );
}

// InfoPill / SmallPill / PayPill removed — replaced by the universal
// `<Tag>` design primitive. See src/design/components/Tag.tsx.

function formatAgeRange(min: number | null, max: number | null): string | null {
  if (min === null && max === null) return null;
  if (min !== null && max !== null) return `${min}–${max}`;
  if (min !== null) return `${min}+`;
  return `≤ ${max}`;
}

export default withProducerRoute(ProjectDetailScreen);
