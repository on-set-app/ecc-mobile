import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, View } from 'react-native';

import {
  BottomBar,
  Button,
  type ConfirmSheetAction,
  ListGroup,
  ListRow,
  NativeHeader,
  ProjectStatusBadge,
  ProjectTypeTile,
  Stack,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { usePayLabel } from '@/src/design/components/PayBadge';
import { CheckGlyph, PlusGlyph } from '@/src/design/icons/glyphs';
import { MoreIcon } from '@/src/design/icons/MoreIcon';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { isolate, numberRange } from '@/src/lib/bidi';
import { roleAddBlock, ROLE_ADD_BLOCK_COPY } from '@/src/lib/role-add-window';
import { lookSummaryParts } from '@/src/lib/role-look';
import { listProducerBookings } from '@/src/lib/booking-client';
import { listClientLinks } from '@/src/lib/client-link-client';
import { projectRowSubtitle } from '@/src/lib/client-links';
import {
  blockersFromBookings,
  parseCloseBlockers,
  unnamedBlockerCount,
  type CloseBlockers,
} from '@/src/lib/close-blockers';
import { locationLabel } from '@/src/lib/location-labels';
import {
  closeProject,
  deleteProject,
  getProject,
  getProjectStats,
} from '@/src/lib/project-client';
import { isClosable } from '@/src/lib/project-segments';
import {
  deleteDraftErrorKey,
  hasProjectLocation,
  projectSubmitBlockers,
  scheduleBlockerOf,
} from '@/src/lib/project-submit-check';
import { firstPublishedAtOf } from '@/src/lib/role-removal';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { LinkGlyph } from '@/src/screens/client-links/glyphs';
import { BarGlyphButton } from '@/src/screens/projects/BarGlyphButton';
import { formatProjectDate, formatProjectWhen } from '@/src/screens/projects/format-date';
import { funnelSentence } from '@/src/screens/projects/funnel';
import { ReopenApplicationsCard } from '@/src/screens/projects/ReopenApplicationsCard';
import type { ClientLinkView } from '@/src/shared/dto/client-link';
import type { ProjectStats, ProjectView, RoleStats, RoleView } from '@/src/shared/dto/project';
import { useProjectTypeDisplay } from '@/src/store/project-types';

// =============================================================================
// R-02 Project — read view, DRAFT re-entry hub, and the home of every project
// action (ON-SET 2).
// -----------------------------------------------------------------------------
// The native bar carries the title and a "…" menu: edit details, edit dates
// and address, wrap up (moved here from every card on the Projects tab), or
// delete a never-published draft. The content leads with the answer:
//   1. Type + status    — the project-type tile (no cover photo: projects are
//                         text-first), one status tag, one facts line, one
//                         status sentence
//   2. Needs changes    — the only box, because the producer acts on it
//   3. Reopen           — only when the deadline sweep closed roles
//   4. Draft steps      — an inset list with the next step as the footer action
//   5. Roles            — ONE list: "All applicants", then each role with its
//                         brief and its funnel sentence; "Add role" last
//   6. Details          — deadline and the private address
//   7. Client links     — live or closed projects: share a shortlist (R-18)
//   8. Description      — reading text, last
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; project: ProjectView };

/** One page of live bookings is enough to name the blockers (server max 50). */
const CLOSE_PRECHECK_LIMIT = 50;
const STEP_MARK_SIZE = 22;
/** Shown while the counts load: an em dash, never a zero that changes. */
const PENDING = '—';

function ProjectDetailScreen() {
  const { t, i18n } = useTranslation();
  const describeType = useProjectTypeDisplay();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [stats, setStats] = useState<ProjectStats | null>(null);
  // R-18's row subtitle ("2 active"). Null until loaded or when it fails:
  // the row then invites sharing instead.
  const [clientLinks, setClientLinks] = useState<ClientLinkView[] | null>(null);
  const [busy, setBusy] = useState(false);
  const hasLoadedRef = useRef(false);
  const confirmSheet = useConfirmSheet();
  const toast = useToast();

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      // The project is the screen; the counts are furniture on it. A stats
      // failure leaves the counts blank rather than taking the screen down.
      const [project, statRows] = await Promise.all([
        getProject(id),
        getProjectStats(id).catch(() => null),
      ]);
      setLoad({ status: 'ready', project });
      if (statRows) setStats(statRows);
      hasLoadedRef.current = true;
      if (project.status === 'PUBLISHED' || project.status === 'CLOSED') {
        listClientLinks(id)
          .then((result) => setClientLinks(result.items))
          .catch(() => undefined);
      }
    } catch (err) {
      if (!hasLoadedRef.current) {
        const message = err instanceof ApiError ? err.message : t('projects.errors.load');
        setLoad({ status: 'error', message });
      }
    }
  }, [id, t]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  // The applicants screen owns marking them seen. All this does is carry the
  // role filter across so a casting row lands on that role's applicants.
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

  // Q2.7 (P-24): the way out of a draft. Confirmed (nothing is recoverable),
  // then leaves; the Projects tab refetches on focus.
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
              setBusy(true);
              try {
                await deleteProject(projectId);
                toast.showSuccess(t('projects.detail.deleteDraft.done'));
                router.replace('/(tabs)/projects' as never);
              } catch (err) {
                // Went live between load and tap, or was ever published /
                // holds applications: each says Close instead.
                toast.showError(t(deleteDraftErrorKey(err instanceof ApiError ? err : null)));
                setBusy(false);
              }
            })();
          },
        },
      ],
      cancelLabel: t('common.cancel'),
    });
  };

  // Wrap up is a two-step: confirm, then handle the server's refusal by
  // NAMING the bookings in the way. A bare "couldn't close" would leave the
  // producer guessing which of a dozen bookings to deal with.
  const showCloseBlocked = useCallback(
    (blockers: CloseBlockers) => {
      const extra = unnamedBlockerCount(blockers);
      const lines = blockers.named.map((b) =>
        t('projects.close.blockerLine', {
          talent: isolate(b.talentDisplayName),
          role: isolate(b.roleTitle),
        }),
      );
      if (extra > 0) lines.push(t('projects.close.blockerMore', { count: extra }));
      confirmSheet.show({
        title: t('projects.close.blockedTitle', { count: blockers.total }),
        message: `${t('projects.close.blockedBody')}\n\n${lines.join('\n')}`,
        actions: [{ label: t('common.ok'), variant: 'secondary' }],
      });
    },
    [confirmSheet, t],
  );

  const onClose = useCallback(
    async (project: ProjectView) => {
      // QA 2026-11-02: name the live bookings BEFORE asking "are you sure?".
      // A failed pre-check falls through to the confirm; the server's 409
      // still names the blockers then.
      try {
        const active = await listProducerBookings({
          folder: 'active',
          projectId: project.id,
          limit: CLOSE_PRECHECK_LIMIT,
        });
        const blockers = blockersFromBookings(active.items);
        if (blockers) {
          showCloseBlocked(blockers);
          return;
        }
      } catch {
        // Fall through to the confirm.
      }
      confirmSheet.show({
        title: t('projects.close.confirmTitle'),
        message: t('projects.close.confirmBody', { title: isolate(project.title) }),
        cancelLabel: t('common.cancel'),
        actions: [
          {
            label: t('projects.close.confirmCta'),
            variant: 'destructive',
            onPress: async () => {
              setBusy(true);
              try {
                await closeProject(project.id);
                await refresh();
                toast.showSuccess(t('projects.close.done'));
              } catch (err) {
                const blockers = parseCloseBlockers(err);
                if (blockers) showCloseBlocked(blockers);
                else {
                  toast.showError(err instanceof ApiError ? err.message : t('common.errorGeneric'));
                }
              } finally {
                setBusy(false);
              }
            },
          },
        ],
      });
    },
    [confirmSheet, refresh, showCloseBlocked, t, toast],
  );

  if (load.status !== 'ready') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <NativeHeader title="" />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[6] }}>
          {load.status === 'loading' ? (
            <ActivityIndicator color={theme.text.secondary} />
          ) : (
            <Stack gap={3} style={{ alignItems: 'center' }}>
              <Text variant="title3" align="center">
                {t('projects.errors.title')}
              </Text>
              <Text variant="callout" tone="secondary" align="center">
                {load.message}
              </Text>
              <Button
                label={t('common.back')}
                variant="secondary"
                size="md"
                onPress={() => safeBack(router, '/(tabs)/projects')}
              />
            </Stack>
          )}
        </View>
      </View>
    );
  }

  const { project } = load;
  const go = (pathname: string, params: Record<string, string> = {}) =>
    router.push({ pathname, params: { id: project.id, ...params } } as never);

  // Decision 6: a draft may have no location yet; locationLabel takes
  // either half as null and renders what is there.
  const locationText = locationLabel(project.city, project.governorate, lang);
  const dateRange = formatProjectWhen(project, lang, t);
  // The deciding facts in one line under the status (DESIGN.md: lead with
  // the answer). Each fact appears here and nowhere else on the screen.
  const typeDisplay = describeType(project);
  const facts = [typeDisplay.label, locationText, dateRange]
    .filter(Boolean)
    .join(' · ');

  // One neutral status sentence per state; the tag above carries the word.
  const statusLine =
    project.status === 'PUBLISHED' && project.applyDeadline
      ? t('projects.overview.closesOn', { date: formatProjectDate(project.applyDeadline, lang) })
      : project.status === 'PENDING_REVIEW'
        ? t('projects.detail.pendingReviewBody')
        : null;

  // Production round 1: a role is editable from here wherever the builder
  // can save it — a live call (decision G) or an unfrozen draft.
  const rolesEditable =
    project.status === 'PUBLISHED' || (project.status === 'DRAFT' && !project.rolesFrozen);
  // Roles can be added only through the deadline's day, or while the
  // server's canAddRoles says so; existing ones stay editable. The footer
  // says why the Add row is gone.
  const addBlock = roleAddBlock(project);
  const canAddRole = rolesEditable && addBlock === null;
  const isDraft = project.status === 'DRAFT';
  const deletable =
    (project.status === 'DRAFT' || project.status === 'REJECTED') && !firstPublishedAtOf(project);

  // DRAFT steps — one row per section; tap jumps to it. Round 2: the
  // location is part of Dates & location, and submit needs it too.
  const hasDates = Boolean(project.shootStart && project.shootEnd);
  const hasLocation = hasProjectLocation(project);
  // Round 4 (G): the deadline belongs to that step and is required too —
  // missing or invalid, "Continue" leads back there.
  // So does a first shoot day that has passed (a stale draft).
  const hasDeadline = scheduleBlockerOf(projectSubmitBlockers(project)) === null;
  const hasLogistics = hasDates && hasLocation && hasDeadline;
  const hasRoles = project.roles.length > 0;
  const draftComplete = hasLogistics && hasRoles;
  const logisticsSummary = [
    dateRange ?? t('projects.detail.tbd'),
    hasLocation ? locationText : t('projects.detail.noLocation'),
  ].join(' · ');
  // Applicants exist only once the call has been live.
  const hasFunnel = project.status === 'PUBLISHED' || project.status === 'CLOSED';
  const roleStats = new Map<string, RoleStats>((stats?.roles ?? []).map((r) => [r.roleId, r]));
  const onDraftContinue = () => {
    if (draftComplete) go('/projects/[id]/review');
    else if (!hasLogistics) go('/projects/[id]/logistics');
    else go('/projects/[id]/roles');
  };

  // The "…" menu: every project action lives here, never on the cards. Built
  // on tap, not during render.
  const editable =
    project.status === 'PUBLISHED' || isDraft || project.status === 'REJECTED';
  const hasMenu = editable || isClosable(project) || deletable;
  const openMenu = () => {
    const actions: ConfirmSheetAction[] = [];
    if (editable) {
      actions.push({
        label: t('projects.overview.editDetails'),
        variant: 'secondary',
        onPress: () => router.push({ pathname: '/projects/new', params: { id: project.id } } as never),
      });
      actions.push({
        label: t('projects.overview.editSchedule'),
        variant: 'secondary',
        onPress: () =>
          go('/projects/[id]/logistics', project.status === 'PUBLISHED' ? { mode: 'edit' } : {}),
      });
    }
    if (project.status === 'PUBLISHED' && hasRoles) {
      actions.push({
        label: t('projects.overview.editRoles'),
        variant: 'secondary',
        onPress: () => go('/projects/[id]/roles'),
      });
    }
    if (isClosable(project)) {
      actions.push({
        label: t('projects.close.cta'),
        variant: 'destructive',
        onPress: () => void onClose(project),
      });
    }
    if (deletable) {
      actions.push({
        label: t('projects.detail.deleteDraft.cta'),
        variant: 'destructive',
        onPress: () => onDeleteDraft(project.id, project.title),
      });
    }
    confirmSheet.show({ presentation: 'menu', title: project.title, actions, cancelLabel: t('common.cancel') });
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <NativeHeader
        title={project.title}
        right={
          hasMenu
            ? () => (
                <BarGlyphButton
                  accessibilityLabel={t('projects.overview.moreA11y')}
                  onPress={openMenu}
                  disabled={busy}
                >
                  <MoreIcon size={22} color={theme.text.primary} />
                </BarGlyphButton>
              )
            : undefined
        }
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[12],
          gap: space[6],
        }}
      >
        {/* Text-first (round 4): the project-type tile stands where the
            cover photo was, as on the talent's project page. A saved cover
            is kept on the server, just not shown or changed here. The tile
            is decorative: the facts line beside it names the type. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[4] }}>
          <ProjectTypeTile type={typeDisplay.tileType} size="xl" />
          <Stack gap={2} style={{ flex: 1 }}>
            <View style={{ alignSelf: 'flex-start' }}>
              <ProjectStatusBadge status={project.status} size="md" />
            </View>
            <Text variant="callout">{facts}</Text>
            {statusLine ? (
              <Text variant="subhead" tone="secondary">
                {statusLine}
              </Text>
            ) : null}
          </Stack>
        </View>

        {/* Needs changes — the moderator's reason and the way back in. The
            only box on the screen, because the producer acts on it. */}
        {project.status === 'REJECTED' ? (
          <View style={{ backgroundColor: theme.surface, borderRadius: radius.lg, padding: space[4] }}>
            <Stack gap={3}>
              <Text variant="headline">{t('projects.detail.rejectedLabel')}</Text>
              {project.rejectionReason ? (
                <Text variant="callout">{project.rejectionReason}</Text>
              ) : null}
              <Button
                label={t('projects.detail.resubmitCta')}
                variant="primary"
                size="md"
                fullWidth
                onPress={() => go('/projects/[id]/logistics')}
              />
            </Stack>
          </View>
        ) : null}

        {/* ON-SET Phase 7 — only when the deadline sweep closed roles. */}
        <ReopenApplicationsCard
          project={project}
          onReopened={(updated) => {
            setLoad({ status: 'ready', project: updated });
            // A new deadline opens adding roles again: reload, so canAddRoles
            // is the server's fresh answer even if this response lacks it.
            void refresh();
          }}
        />

        {/* DRAFT — what is done and what is missing, honestly (P2.3). */}
        {isDraft ? (
          <ListGroup header={t('projects.detail.draftProgressLabel')}>
            <ListRow
              title={t('projects.review.sectionIdentity')}
              subtitle={project.title}
              leading={<StepMark done />}
              onPress={() =>
                router.push({ pathname: '/projects/new', params: { id: project.id } } as never)
              }
            />
            <ListRow
              title={t('projects.detail.draftReentry.editLogistics')}
              subtitle={logisticsSummary}
              leading={<StepMark done={hasLogistics} />}
              onPress={() => go('/projects/[id]/logistics')}
            />
            <ListRow
              title={t('projects.detail.draftReentry.manageRoles')}
              subtitle={t('projects.detail.rolesLabel', { count: project.roles.length })}
              leading={<StepMark done={hasRoles} />}
              onPress={() => go('/projects/[id]/roles')}
            />
          </ListGroup>
        ) : null}

        {/* ONE roles list (audit: the roles used to be listed twice). Once
            talent can have applied, it opens with "All applicants" and every
            role row carries its funnel sentence — the same three partitioned
            counts as the project total, so the rows add up to it. Tapping a
            role opens its applicants; before that (a draft), its brief. */}
        {hasRoles || rolesEditable ? (
          <ListGroup
            header={t('projects.detail.rolesLabel', { count: project.roles.length })}
            footer={
              rolesEditable && addBlock
                ? t(ROLE_ADD_BLOCK_COPY[addBlock])
                : hasRoles
                  ? undefined
                  : t('projects.detail.noRolesHint')
            }
          >
            {hasFunnel && hasRoles ? (
              <ListRow
                title={t('projects.dashboard.viewAll')}
                subtitle={stats ? funnelSentence(t, stats) : PENDING}
                onPress={() => openApplicants()}
              />
            ) : null}
            {project.roles.map((r) => (
              <RoleRow
                key={r.id}
                role={r}
                funnel={hasFunnel ? (roleStats.get(r.id) ?? null) : undefined}
                onPress={
                  hasFunnel
                    ? () => openApplicants(r.id)
                    : rolesEditable
                      ? () => go('/projects/[id]/role-builder', { roleId: r.id })
                      : undefined
                }
              />
            ))}
            {canAddRole ? (
              <ListRow
                title={t('projects.roles.addCta')}
                tone="accent"
                chevron={false}
                leading={<PlusGlyph size={18} color={theme.accentText} />}
                onPress={() => go('/projects/[id]/role-builder')}
              />
            ) : null}
          </ListGroup>
        ) : null}

        <ListGroup
          header={t('projects.overview.details')}
          footer={project.addressLine ? t('projects.logistics.addressHint') : undefined}
        >
          <ListRow
            kind="fact"
            title={t('projects.logistics.applyDeadlineLabel')}
            value={
              project.applyDeadline
                ? formatProjectDate(project.applyDeadline, lang)
                : t('projects.overview.noDeadline')
            }
          />
          <ListRow
            kind="fact"
            title={t('projects.logistics.addressLabel')}
            value={project.addressLine ?? t('projects.review.noAddress')}
          />
        </ListGroup>

        {/* R-18: a shortlist only exists once the call has been live. */}
        {hasFunnel ? (
          <ListGroup>
            <ListRow
              title={t('clientLinks.row.title')}
              subtitle={projectRowSubtitle(clientLinks, t)}
              leading={<LinkGlyph color={theme.text.primary} />}
              onPress={() => go('/projects/[id]/client-links')}
            />
          </ListGroup>
        ) : null}

        {project.description ? (
          <Stack gap={2}>
            <Text
              variant="footnote"
              tone="secondary"
              accessibilityRole="header"
              style={{ paddingHorizontal: space[4] }}
            >
              {t('projects.detail.descriptionLabel')}
            </Text>
            <Text variant="body" style={{ paddingHorizontal: space[4] }}>
              {project.description}
            </Text>
          </Stack>
        ) : null}
      </ScrollView>

      {/* A draft's one committing action sits in the bottom bar: the next
          missing step, or Submit once every step is done. */}
      {isDraft ? (
        <BottomBar>
          <Button
            label={draftComplete ? t('projects.detail.submitCta') : t('projects.overview.continue')}
            variant="primary"
            size="lg"
            fullWidth
            disabled={busy}
            onPress={onDraftContinue}
          />
        </BottomBar>
      ) : null}
    </View>
  );
}

/** Done: an ink check. Missing: an empty control-outline ring. */
function StepMark({ done = false }: { done?: boolean }) {
  const theme = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: STEP_MARK_SIZE,
        height: STEP_MARK_SIZE,
        borderRadius: radius.pill,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: done ? theme.text.primary : 'transparent',
        borderWidth: done ? 0 : 1.5,
        borderColor: theme.borderControl,
      }}
    >
      {done ? <CheckGlyph size={12} color={theme.bg} /> : null}
    </View>
  );
}

function RoleRow({
  role,
  funnel,
  onPress,
}: {
  role: RoleView;
  /** undefined: no funnel line (draft); null: counts still loading. */
  funnel?: RoleStats | null;
  onPress?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const { label: pay } = usePayLabel(role.payStatus, role.payAmountEgp, lang);
  const brief = [
    t(`projects.role.categoryOptions.${role.category}`, { defaultValue: role.category }),
    role.gender ? t(`projects.role.genderOptions.${role.gender}`) : null,
    formatAgeRange(role.ageMin, role.ageMax),
    // Decision 14: the look, worded like the talent's role page.
    ...lookSummaryParts(role, t),
    pay,
    role.closedAt ? t('projects.roles.close.closedLabel') : null,
  ]
    .filter(Boolean)
    .join(' · ');
  // The funnel is its own line under the brief, so in any language and at
  // any text size the count wraps with the row instead of being squeezed out
  // of a trailing value slot.
  const counts =
    funnel === undefined
      ? null
      : funnel === null
        ? PENDING
        : [
            funnelSentence(t, funnel),
            funnel.newCount > 0 ? t('projects.dashboard.roleNew', { count: funnel.newCount }) : null,
          ]
            .filter(Boolean)
            .join(' · ');
  const subtitle = counts ? `${brief}\n${counts}` : brief;
  return (
    <ListRow
      title={role.title}
      subtitle={subtitle}
      onPress={onPress}
      accessibilityLabel={`${role.title}, ${brief}${counts ? `, ${counts}` : ''}`}
    />
  );
}

function formatAgeRange(min: number | null, max: number | null): string | null {
  if (min === null && max === null) return null;
  if (min !== null && max !== null) return numberRange(min, max);
  if (min !== null) return `${min}+`;
  return `≤ ${max}`;
}

export default withProducerRoute(ProjectDetailScreen);
