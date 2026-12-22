import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import {
  Button,
  FloatingActionBar,
  ListGroup,
  ListRow,
  ProjectStatusBadge,
  ProjectTypeTile,
  RoundButton,
  Section,
  Stack,
  Surface,
  Text,
  useFloatingActionBarInset,
} from '@/src/design/components';
import { usePayLabel } from '@/src/design/components/PayBadge';
import { CheckGlyph } from '@/src/design/icons/glyphs';
import { MoreIcon } from '@/src/design/icons/MoreIcon';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { numberRange } from '@/src/lib/bidi';
import { roleAddBlock, ROLE_ADD_BLOCK_COPY } from '@/src/lib/role-add-window';
import { lookSummaryParts } from '@/src/lib/role-look';
import { listClientLinks } from '@/src/lib/client-link-client';
import { projectRowSubtitle } from '@/src/lib/client-links';
import { locationLabel } from '@/src/lib/location-labels';
import { getProject, getProjectStats } from '@/src/lib/project-client';
import { BOARD_PARAM_ON } from '@/src/lib/project-board';
import {
  hasProjectSettings,
  isArchivedDraft,
  maySubmitProject,
  projectStatusKey,
} from '@/src/lib/project-lifecycle';
import { projectAllows, projectPermissionOf } from '@/src/lib/project-team';
import {
  hasProjectLocation,
  projectSubmitBlockers,
  scheduleBlockerOf,
} from '@/src/lib/project-submit-check';
import { safeBack } from '@/src/lib/safe-back';
import { talentCategoryLabel } from '@/src/lib/talent-types';
import { formatProjectDate, formatProjectWhen } from '@/src/screens/projects/format-date';
import { funnelSentence } from '@/src/screens/projects/funnel';
import { ProjectPage, ProjectPageState } from '@/src/screens/projects/ProjectPage';
import { ReopenApplicationsCard } from '@/src/screens/projects/ReopenApplicationsCard';
import type { ClientLinkView } from '@/src/shared/dto/client-link';
import type { ProjectStats, ProjectView, RoleStats, RoleView } from '@/src/shared/dto/project';
import { useProjectTypeDisplay } from '@/src/store/project-types';

// =============================================================================
// R-02 Project details — read view and DRAFT re-entry hub (UI/UX step 4a).
// -----------------------------------------------------------------------------
// Simplification step 4: a live or closed project with roles opens on its
// applicants board (app/projects/[id], src/screens/projects/board); this view
// is then "Project details" in the board's "…" menu (app/projects/[id]/
// details). Drafts (archived ones too), projects in review or needing
// changes, and live projects without roles open here. An archived draft's
// Roles open its applicants board (UI/UX step 4b): archived from live, it
// keeps its applicants, and only its landing is here.
//
// The page header: Back, "Project details", and a round "…" that opens
// Project settings (edit, roles, finish, archive, delete a draft). The
// content leads with the answer:
//   1. The project      — the project-type tile (projects are text-first),
//                         its status, the title, one facts line, and one
//                         status sentence
//   2. Needs changes    — the only box, because the producer acts on it
//   3. Reopen           — only when the deadline sweep closed roles
//   4. Draft steps      — what is done and what is missing
//   5. Roles            — "Add role" trailing; "All applicants", then each
//                         role with its brief and its funnel sentence
//   6. Project brief    — the description
//   7. Details          — deadline and the private address
//   8. Manage project   — Project team (UX phase B6), Project settings,
//                         client links (live or closed)
// A draft's one committing action (the next step, or Submit) is the
// floating dock.
//
// UX phase B6 (project team): each action shows only where the caller's
// permission allows it (src/lib/project-team.ts, project-lifecycle.ts):
// edits need PROJECT_EDIT / ROLE_EDIT, Submit PROJECT_SUBMIT (and, on an
// archived draft, the owner), client links CLIENT_LINK_MANAGE. Settings is
// hidden when it has nothing for the caller (a reviewer or a viewer).
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; project: ProjectView };

const STEP_MARK_SIZE = 22;
/** Shown while the counts load: an em dash, never a zero that changes. */
const PENDING = '—';

export interface ProjectOverviewProps {
  /** The project the caller already read: shown at once, then refreshed. */
  initialProject?: ProjectView;
}

export function ProjectOverview({ initialProject }: ProjectOverviewProps = {}) {
  const { t, i18n } = useTranslation();
  const describeType = useProjectTypeDisplay();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [load, setLoad] = useState<Load>(
    initialProject ? { status: 'ready', project: initialProject } : { status: 'loading' },
  );
  const [stats, setStats] = useState<ProjectStats | null>(null);
  // R-18's row subtitle ("2 active"). Null until loaded or when it fails:
  // the row then invites sharing instead.
  const [clientLinks, setClientLinks] = useState<ClientLinkView[] | null>(null);
  const hasLoadedRef = useRef(initialProject !== undefined);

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
      if (
        (project.status === 'PUBLISHED' || project.status === 'CLOSED') &&
        projectAllows(project, 'CLIENT_LINK_MANAGE')
      ) {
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

  // The project board (app/projects/[id]) owns the applicants. A live or
  // closed project's details are pushed from the board's "…" menu, so a
  // role row goes back to the board on that role rather than stacking a
  // second board. An archived draft opens here; its board is pushed.
  const openApplicants = useCallback(
    (roleId?: string) => {
      if (!id || load.status !== 'ready') return;
      const target = { pathname: '/projects/[id]', params: { id, roleId: roleId ?? '' } };
      if (isArchivedDraft(load.project)) {
        router.push({ ...target, params: { ...target.params, board: BOARD_PARAM_ON } } as never);
      } else {
        router.dismissTo(target as never);
      }
    },
    [id, load, router],
  );

  const barInset = useFloatingActionBarInset();
  const onBack = () => safeBack(router, '/(tabs)/projects');
  const title = t('projects.detail.title');

  if (load.status !== 'ready') {
    return (
      <ProjectPage title={title} onBack={onBack}>
        <ProjectPageState
          error={load.status === 'error' ? load.message : null}
          errorTitle={t('projects.errors.title')}
          backLabel={t('common.back')}
          onBack={onBack}
        />
      </ProjectPage>
    );
  }

  const { project } = load;
  // UX phase B6: what the caller's permission on the project allows.
  const can = (action: Parameters<typeof projectAllows>[1]) => projectAllows(project, action);
  const permission = projectPermissionOf(project);
  const go = (pathname: string, params: Record<string, string> = {}) =>
    router.push({ pathname, params: { id: project.id, ...params } } as never);
  const openSettings = () => go('/projects/[id]/settings');
  // In review or finished, settings has nothing to offer: no way in.
  const hasSettings = hasProjectSettings(project);

  // Decision 6: a draft may have no location yet; locationLabel takes
  // either half as null and renders what is there.
  const locationText = locationLabel(project.city, project.governorate, lang);
  const dateRange = formatProjectWhen(project, lang, t);
  // The deciding facts in one line under the title (DESIGN.md: lead with
  // the answer). Each fact appears here and nowhere else on the screen.
  const typeDisplay = describeType(project);
  const facts = [typeDisplay.label, dateRange, locationText].filter(Boolean).join(' · ');
  const archived = isArchivedDraft(project);
  const mayEdit = can('PROJECT_EDIT');
  // B6 addendum: only the owner publishes an archived draft again.
  const maySubmit = maySubmitProject(project);

  // One neutral status sentence per state; the tag above carries the word.
  const statusLine =
    project.status === 'PUBLISHED' && project.applyDeadline
      ? t('projects.overview.closesOn', { date: formatProjectDate(project.applyDeadline, lang) })
      : project.status === 'PENDING_REVIEW'
        ? t('projects.detail.pendingReviewBody')
        : archived
          ? t(maySubmit ? 'projects.detail.archivedBody' : 'projects.detail.archivedBodyTeam')
          : null;

  // Production round 1: a role is editable from here wherever the builder
  // can save it — a live call (decision G) or an unfrozen draft.
  const rolesEditable =
    (project.status === 'PUBLISHED' || (project.status === 'DRAFT' && !project.rolesFrozen)) && can('ROLE_EDIT');
  // Roles can be added only through the deadline's day, or while the
  // server's canAddRoles says so; existing ones stay editable. The footer
  // says why Add role is gone.
  const addBlock = roleAddBlock(project);
  const canAddRole = rolesEditable && addBlock === null;
  const isDraft = project.status === 'DRAFT';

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
  // Applicants exist only once the call has been live; an archived draft
  // keeps its own (its roles open its board). Client links are for a live
  // or closed call, and (B6) for those who may manage them.
  const isLiveOrClosed = project.status === 'PUBLISHED' || project.status === 'CLOSED';
  const hasFunnel = isLiveOrClosed || archived;
  const showLinks = isLiveOrClosed && can('CLIENT_LINK_MANAGE');
  const hasTeams = project.myPermission !== undefined;
  const roleStats = new Map<string, RoleStats>((stats?.roles ?? []).map((r) => [r.roleId, r]));
  // The dock: the next missing step for those who may edit, then Submit for
  // those who may submit (an editor on an archived draft gets no Submit).
  const hasDock = isDraft && mayEdit && (!draftComplete || maySubmit);
  const onDraftContinue = () => {
    if (draftComplete) go('/projects/[id]/review');
    else if (!hasLogistics) go('/projects/[id]/logistics');
    else go('/projects/[id]/roles');
  };

  return (
    <ProjectPage
      title={title}
      onBack={onBack}
      actions={
        hasSettings ? (
          <RoundButton accessibilityLabel={t('projects.settings.title')} onPress={openSettings}>
            {({ color }) => <MoreIcon size={22} color={color} />}
          </RoundButton>
        ) : undefined
      }
      bottomBar={
        // A draft's one committing action: the next missing step, or
        // Submit once every step is done.
        hasDock ? (
          <FloatingActionBar
            primary={{
              label: draftComplete ? t('projects.detail.submitCta') : t('projects.overview.continue'),
              onPress: onDraftContinue,
            }}
          />
        ) : undefined
      }
    >
      <ScrollView
        scrollIndicatorInsets={hasDock ? barInset.scrollIndicatorInsets : undefined}
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: hasDock ? barInset.contentPadding : space[12],
          gap: space[6],
        }}
      >
        {/* Text-first (round 4): the project-type tile stands where a
            cover photo would. Decorative: the facts line names the type. */}
        <Stack gap={3}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
            <ProjectTypeTile type={typeDisplay.tileType} size="xl" />
            <View style={{ alignSelf: 'center' }}>
              <ProjectStatusBadge status={projectStatusKey(project)} size="md" />
            </View>
          </View>
          <Text variant="title1" accessibilityRole="header" uiDirection>
            {project.title}
          </Text>
          <Text variant="callout" tone="secondary">
            {facts}
          </Text>
          {statusLine ? (
            <Text variant="subhead" tone="secondary">
              {statusLine}
            </Text>
          ) : null}
        </Stack>

        {/* Needs changes — the moderator's reason and the way back in. The
            only box on the screen, because the producer acts on it. */}
        {project.status === 'REJECTED' ? (
          <Surface glass>
            <Stack gap={3}>
              <Text variant="headline">{t('projects.detail.rejectedLabel')}</Text>
              {project.rejectionReason ? (
                <Text variant="callout">{project.rejectionReason}</Text>
              ) : null}
              {mayEdit ? (
                <Button
                  label={t('projects.detail.resubmitCta')}
                  variant="primary"
                  size="md"
                  fullWidth
                  onPress={() => go('/projects/[id]/logistics')}
                />
              ) : null}
            </Stack>
          </Surface>
        ) : null}

        {/* ON-SET Phase 7 — only when the deadline sweep closed roles. */}
        {mayEdit ? (
          <ReopenApplicationsCard
            project={project}
            onReopened={(updated) => {
              setLoad({ status: 'ready', project: updated });
              // A new deadline opens adding roles again: reload, so canAddRoles
              // is the server's fresh answer even if this response lacks it.
              void refresh();
            }}
          />
        ) : null}

        {/* DRAFT — what is done and what is missing, honestly (P2.3). */}
        {isDraft ? (
          <ListGroup header={t('projects.detail.draftProgressLabel')}>
            <ListRow
              title={t('projects.review.sectionIdentity')}
              subtitle={project.title}
              leading={<StepMark done />}
              onPress={
                mayEdit
                  ? () => router.push({ pathname: '/projects/new', params: { id: project.id } } as never)
                  : undefined
              }
            />
            <ListRow
              title={t('projects.detail.draftReentry.editLogistics')}
              subtitle={logisticsSummary}
              leading={<StepMark done={hasLogistics} />}
              onPress={mayEdit ? () => go('/projects/[id]/logistics') : undefined}
            />
            <ListRow
              title={t('projects.detail.draftReentry.manageRoles')}
              subtitle={t('projects.detail.rolesLabel', { count: project.roles.length })}
              leading={<StepMark done={hasRoles} />}
              onPress={rolesEditable ? () => go('/projects/[id]/roles') : undefined}
            />
          </ListGroup>
        ) : null}

        {/* ONE roles list. Once talent can have applied, it opens with "All
            applicants" and every role row carries its funnel sentence — the
            same three partitioned counts as the project total, so the rows
            add up to it. Tapping a role opens its applicants; before that (a
            draft), its brief. */}
        {hasRoles || rolesEditable ? (
          <Section
            title={t('projects.detail.rolesLabel', { count: project.roles.length })}
            action={
              canAddRole ? (
                <Button
                  label={t('projects.roles.addCta')}
                  variant="ghost"
                  size="sm"
                  onPress={() => go('/projects/[id]/role-builder')}
                />
              ) : undefined
            }
          >
            {hasRoles ? (
              <ListGroup footer={rolesEditable && addBlock ? t(ROLE_ADD_BLOCK_COPY[addBlock]) : undefined}>
                {hasFunnel ? (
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
              </ListGroup>
            ) : (
              <Text variant="callout" tone="secondary">
                {addBlock ? t(ROLE_ADD_BLOCK_COPY[addBlock]) : t('projects.detail.noRolesHint')}
              </Text>
            )}
          </Section>
        ) : null}

        {project.description ? (
          <Section title={t('projects.detail.briefLabel')}>
            <Surface>
              <Text variant="body">{project.description}</Text>
            </Surface>
          </Section>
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

        {/* Manage project: the team first (B6: everyone who can open the
            project, once the server has teams, myPermission present), then
            Project settings where it has something for the caller, and the
            client links (R-18: a shortlist only exists once the call has been
            live; B6: for those who may manage them). */}
        {hasTeams || hasSettings || showLinks ? (
          <Section title={t('projects.detail.manage')}>
            <ListGroup>
              {hasTeams ? (
                <ListRow
                  icon="person.2"
                  title={t('projectTeam.title')}
                  subtitle={
                    can('TEAM_MANAGE')
                      ? t('projectTeam.rowSubtitle')
                      : t('projectTeam.youAre', { permission: t(`projectTeam.permission.${permission}`) })
                  }
                  onPress={() => go('/projects/[id]/team')}
                />
              ) : null}
              {hasSettings ? (
                <ListRow
                  icon="gearshape"
                  title={t('projects.settings.title')}
                  subtitle={t('projects.detail.settingsSubtitle')}
                  onPress={openSettings}
                />
              ) : null}
              {showLinks ? (
                <ListRow
                  icon="link"
                  title={t('clientLinks.row.title')}
                  subtitle={projectRowSubtitle(clientLinks, t)}
                  onPress={() => go('/projects/[id]/client-links')}
                />
              ) : null}
            </ListGroup>
          </Section>
        ) : null}
      </ScrollView>
    </ProjectPage>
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
    talentCategoryLabel(t, role.category),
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

