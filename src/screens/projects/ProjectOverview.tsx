import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';

import {
  ActionMenu,
  Button,
  ConfirmAnchor,
  Hero,
  ListGroup,
  ListRow,
  ProjectStatusBadge,
  RoundButton,
  Section,
  Stack,
  Surface,
  Text,
  type ConfirmSheetAction,
} from '@/src/design/components';
import { MoreIcon } from '@/src/design/icons/MoreIcon';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { numberRange } from '@/src/lib/bidi';
import { listClientLinks } from '@/src/lib/client-link-client';
import { projectRowSubtitle } from '@/src/lib/client-links';
import { locationLabel } from '@/src/lib/location-labels';
import { getProject, getProjectStats } from '@/src/lib/project-client';
import { BOARD_PARAM_ON, BoardSegments, hasApplicantsBoard, type BoardSegment } from '@/src/lib/project-board';
import { isArchivedDraft, maySubmitProject, projectStatusKey } from '@/src/lib/project-lifecycle';
import {
  PROJECT_MENU_ITEMS,
  isDestructiveMenuItem,
  projectMenuItems,
  type ProjectMenuItem,
} from '@/src/lib/project-menu';
import { projectAllows, projectPermissionOf } from '@/src/lib/project-team';
import { hasProjectLocation, projectSubmitBlockers, scheduleBlockerOf } from '@/src/lib/project-submit-check';
import { projectEditHref } from '@/src/lib/retired-project-routes';
import { roleAddBlock, ROLE_ADD_BLOCK_COPY } from '@/src/lib/role-add-window';
import { safeBack } from '@/src/lib/safe-back';
import { talentCategoryLabel } from '@/src/lib/talent-types';
import { BarGlyphButton } from '@/src/screens/projects/BarGlyphButton';
import { formatProjectDate, formatProjectWhen } from '@/src/screens/projects/format-date';
import { funnelSentence, roleApplicantsLabel, type FunnelLike } from '@/src/screens/projects/funnel';
import { ProjectPage, ProjectPageState } from '@/src/screens/projects/ProjectPage';
import { ReopenApplicationsCard } from '@/src/screens/projects/ReopenApplicationsCard';
import { useProjectActions } from '@/src/screens/projects/useProjectActions';
import { roleRemovalAnchor, useRoleRemoval } from '@/src/screens/projects/useRoleRemoval';
import type { ClientLinkView } from '@/src/shared/dto/client-link';
import type { ProjectStats, ProjectView, RoleView } from '@/src/shared/dto/project';
import { ProjectStatuses } from '@/src/shared/enums';
import { useProjectTypeDisplay } from '@/src/store/project-types';

// =============================================================================
// Project details — what a project tap opens (the design's project page).
// -----------------------------------------------------------------------------
// The page header: Back, "Project details", and a round "…" with the
// project's actions: Edit project, Finish project, Archive project and
// Delete draft, each only where the server would take it and the caller's
// permission allows it (src/lib/project-menu.ts). Finish, Archive and Delete
// ask first and name the live bookings in the way (useProjectActions).
//
// The page:
//   1. The cover (when the project has one), the status chip, the name, one
//      facts line ("type · dates · place") and one status sentence
//   2. Needs changes  — the moderator's reason and the way back in
//   3. Reopen         — only when the deadline sweep closed roles
//   4. Roles          — "Add role" trailing; each role an icon row with
//                       "talent type · playing age". A tap opens the role's
//                       form, where it is edited; its "…" closes or deletes
//                       it. A role that can no longer be edited opens its
//                       applicants instead.
//   5. Project brief
//   6. Details        — the deadline and the private address
//   7. Manage project — Applicants and Bookings (the applicants board, once
//                       talent could apply), Team & collaborators (a server
//                       with teams), Client links (live or finished)
// A draft's one committing action (its next step, or Submit) is a button
// in the page, under the status.
//
// UX phase B6 (project team): edits need PROJECT_EDIT / ROLE_EDIT, Submit
// PROJECT_SUBMIT (and, on an archived draft, the owner), client links
// CLIENT_LINK_MANAGE, Finish and Archive PROJECT_CLOSE, Delete
// PROJECT_DELETE. The server stays the authority.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; project: ProjectView };

/** Shown while the counts load: an em dash, never a zero that changes. */
const PENDING = '—';
/** The cover banner's height (the design's 210 pt). */
const BANNER_HEIGHT = 210;

const MENU_LABELS: Record<ProjectMenuItem, string> = {
  [PROJECT_MENU_ITEMS.EDIT]: 'projects.menu.edit',
  [PROJECT_MENU_ITEMS.FINISH]: 'projects.menu.finish',
  [PROJECT_MENU_ITEMS.ARCHIVE]: 'projects.menu.archive',
  [PROJECT_MENU_ITEMS.DELETE]: 'projects.detail.deleteDraft.cta',
};

export interface ProjectOverviewProps {
  /** The project the caller already read: shown at once, then refreshed. */
  initialProject?: ProjectView;
}

export function ProjectOverview({ initialProject }: ProjectOverviewProps = {}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const describeType = useProjectTypeDisplay();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [load, setLoad] = useState<Load>(
    initialProject ? { status: 'ready', project: initialProject } : { status: 'loading' },
  );
  const [stats, setStats] = useState<ProjectStats | null>(null);
  // The Client links row's subtitle ("2 active"). Null until loaded or when
  // it fails: the row then invites sharing instead.
  const [clientLinks, setClientLinks] = useState<ClientLinkView[] | null>(null);
  const hasLoadedRef = useRef(initialProject !== undefined);

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      // The project is the screen; the counts are furniture on it. A stats
      // failure leaves the counts blank rather than taking the screen down.
      const [project, statRows] = await Promise.all([getProject(id), getProjectStats(id).catch(() => null)]);
      setLoad({ status: 'ready', project });
      if (statRows) setStats(statRows);
      hasLoadedRef.current = true;
      if (
        (project.status === ProjectStatuses.PUBLISHED || project.status === ProjectStatuses.CLOSED) &&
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

  const actions = useProjectActions({ onChanged: refresh });
  const roleRemoval = useRoleRemoval({ onChanged: refresh });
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
  const openEdit = () => router.push(projectEditHref(project.id) as never);
  // The applicants board: this route with the board param, on a role (all
  // roles when empty) and a segment.
  const openBoard = ({ roleId = '', segment }: { roleId?: string; segment?: BoardSegment } = {}) =>
    go('/projects/[id]', { board: BOARD_PARAM_ON, roleId, ...(segment ? { segment } : {}) });

  const menuItems = projectMenuItems(project);
  const run: Record<ProjectMenuItem, () => void> = {
    [PROJECT_MENU_ITEMS.EDIT]: openEdit,
    [PROJECT_MENU_ITEMS.FINISH]: () => void actions.finish(project),
    [PROJECT_MENU_ITEMS.ARCHIVE]: () => void actions.archive(project),
    [PROJECT_MENU_ITEMS.DELETE]: () => actions.deleteDraft(project),
  };
  const menuActions = menuItems.map(
    (item): ConfirmSheetAction => ({
      label: t(MENU_LABELS[item]),
      variant: isDestructiveMenuItem(item) ? 'destructive' : 'secondary',
      onPress: run[item],
    }),
  );

  // A draft may have no location yet; locationLabel takes either half as
  // null and renders what is there.
  const locationText = locationLabel(project.city, project.governorate, lang);
  const dateRange = formatProjectWhen(project, lang, t);
  const typeDisplay = describeType(project);
  const facts = [typeDisplay.label, dateRange, locationText].filter(Boolean).join(' · ');
  const archived = isArchivedDraft(project);
  const mayEdit = can('PROJECT_EDIT');
  // B6 addendum: only the owner publishes an archived draft again.
  const maySubmit = maySubmitProject(project);

  // One neutral status sentence per state; the chip above carries the word.
  const statusLine =
    project.status === ProjectStatuses.PUBLISHED && project.applyDeadline
      ? t('projects.overview.closesOn', { date: formatProjectDate(project.applyDeadline, lang) })
      : project.status === ProjectStatuses.PENDING_REVIEW
        ? t('projects.detail.pendingReviewBody')
        : archived
          ? t(maySubmit ? 'projects.detail.archivedBody' : 'projects.detail.archivedBodyTeam')
          : null;

  // A role is editable wherever the role form can save it: a live call or
  // an unfrozen draft. Roles can be added only through the deadline's day
  // (or while the server's canAddRoles says so); the footer says why not.
  const rolesEditable =
    (project.status === ProjectStatuses.PUBLISHED ||
      (project.status === ProjectStatuses.DRAFT && !project.rolesFrozen)) &&
    can('ROLE_EDIT');
  const addBlock = roleAddBlock(project);
  const canAddRole = rolesEditable && addBlock === null;
  const isDraft = project.status === ProjectStatuses.DRAFT;
  const hasRoles = project.roles.length > 0;
  const hasBoard = hasApplicantsBoard(project);

  // A draft's next step: the details form while dates, deadline or place are
  // missing, then a first role, then Review & submit.
  const hasDates = Boolean(project.shootStart && project.shootEnd);
  const hasDeadline = scheduleBlockerOf(projectSubmitBlockers(project)) === null;
  const hasLogistics = hasDates && hasProjectLocation(project) && hasDeadline;
  const draftComplete = hasLogistics && hasRoles;
  const hasDraftAction = isDraft && mayEdit && (!draftComplete || maySubmit);
  const onDraftContinue = () => {
    if (draftComplete) go('/projects/[id]/review');
    else if (!hasLogistics || !canAddRole) openEdit();
    else go('/projects/[id]/role-builder');
  };

  const isLiveOrClosed = project.status === ProjectStatuses.PUBLISHED || project.status === ProjectStatuses.CLOSED;
  const showLinks = isLiveOrClosed && can('CLIENT_LINK_MANAGE');
  const hasTeams = project.myPermission !== undefined;

  return (
    <ProjectPage
      title={title}
      onBack={onBack}
      actions={
        menuItems.length > 0 ? (
          actions.busy ? (
            <RoundButton accessibilityLabel={t('projects.menu.a11y')} disabled>
              {({ color }) => <MoreIcon size={22} color={color} />}
            </RoundButton>
          ) : (
            <ActionMenu title={project.title} actions={menuActions}>
              <RoundButton accessibilityLabel={t('projects.menu.a11y')}>
                {({ color }) => <MoreIcon size={22} color={color} />}
              </RoundButton>
            </ActionMenu>
          )
        ) : undefined
      }
    >
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[12],
          gap: space[6],
        }}
      >
        <Stack gap={3}>
          {project.coverUrl ? (
            <Hero source={{ uri: project.coverUrl }} accessibilityLabel={project.title} height={BANNER_HEIGHT} />
          ) : null}
          <ProjectStatusBadge status={projectStatusKey(project)} size="md" />
          <Text variant="largeTitle" accessibilityRole="header" uiDirection>
            {project.title}
          </Text>
          {facts ? (
            <Text variant="callout" tone="secondary">
              {facts}
            </Text>
          ) : null}
          {statusLine ? (
            <Text variant="subhead" tone="secondary">
              {statusLine}
            </Text>
          ) : null}
          {/* A draft's one committing action (its next step, or Submit), in
              the page under its status. */}
          {hasDraftAction ? (
            <Button
              label={draftComplete ? t('projects.detail.submitCta') : t('projects.overview.continue')}
              variant="primary"
              size="lg"
              fullWidth
              onPress={onDraftContinue}
            />
          ) : null}
        </Stack>

        {/* Needs changes — the moderator's reason and the way back in. The
            only box on the page, because the producer acts on it. */}
        {project.status === ProjectStatuses.REJECTED ? (
          <Surface>
            <Stack gap={3}>
              <Text variant="headline">{t('projects.detail.rejectedLabel')}</Text>
              {project.rejectionReason ? <Text variant="callout">{project.rejectionReason}</Text> : null}
              {mayEdit ? (
                <Button
                  label={t('projects.detail.resubmitCta')}
                  variant="primary"
                  size="md"
                  fullWidth
                  onPress={openEdit}
                />
              ) : null}
            </Stack>
          </Surface>
        ) : null}

        {/* Only when the deadline sweep closed roles. */}
        {mayEdit ? (
          <ReopenApplicationsCard
            project={project}
            onReopened={(updated) => {
              setLoad({ status: 'ready', project: updated });
              // A new deadline opens adding roles again: reload, so
              // canAddRoles is the server's fresh answer.
              void refresh();
            }}
          />
        ) : null}

        {/* The roles list, where roles are managed: a tap edits the role,
            its "…" closes or deletes it, "Add role" adds one. */}
        {hasRoles || rolesEditable ? (
          <Section
            title={t('projects.detail.rolesTitle')}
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
                {project.roles.map((role) => {
                  const removal = can('ROLE_EDIT') ? roleRemoval.actionFor(project, role) : 'none';
                  const removeLabel = t(
                    removal === 'delete' ? 'projects.role.modal.deleteCta' : 'projects.roles.close.cta',
                  );
                  return (
                    <RoleRow
                      key={role.id}
                      role={role}
                      counts={stats?.roles.find((row) => row.roleId === role.id)}
                      onPress={
                        rolesEditable
                          ? () => go('/projects/[id]/role-builder', { roleId: role.id })
                          : hasBoard
                            ? () => openBoard({ roleId: role.id })
                            : undefined
                      }
                      trailingAction={
                        removal === 'none' ? undefined : (
                          <ConfirmAnchor id={roleRemovalAnchor(role)}>
                            <BarGlyphButton
                              accessibilityLabel={`${removeLabel}: ${role.title}`}
                              onPress={() => roleRemoval.request(project, role)}
                              disabled={roleRemoval.busy}
                            >
                              <MoreIcon size={20} color={theme.text.secondary} />
                            </BarGlyphButton>
                          </ConfirmAnchor>
                        )
                      }
                    />
                  );
                })}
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
              project.applyDeadline ? formatProjectDate(project.applyDeadline, lang) : t('projects.overview.noDeadline')
            }
          />
          <ListRow
            kind="fact"
            title={t('projects.logistics.addressLabel')}
            value={project.addressLine ?? t('projects.review.noAddress')}
          />
        </ListGroup>

        {/* Manage project: the applicants board and its offers once talent
            could apply, the team (a server with teams), and the client links
            (a live or finished call, for those who may manage them). */}
        {hasBoard || hasTeams || showLinks ? (
          <Section title={t('projects.detail.manage')}>
            <ListGroup>
              {hasBoard ? (
                <ListRow
                  icon="person.crop.circle"
                  title={t('projects.detail.applicants')}
                  subtitle={stats ? funnelSentence(t, stats) : PENDING}
                  onPress={() => openBoard()}
                />
              ) : null}
              {hasTeams ? (
                <ListRow
                  icon="person.2"
                  title={t('projects.detail.team')}
                  subtitle={
                    can('TEAM_MANAGE')
                      ? t('projectTeam.rowSubtitle')
                      : t('projectTeam.youAre', { permission: t(`projectTeam.permission.${permission}`) })
                  }
                  onPress={() => go('/projects/[id]/team')}
                />
              ) : null}
              {hasBoard ? (
                <ListRow
                  icon="calendar"
                  title={t('projects.detail.bookings')}
                  subtitle={t('projects.detail.bookingsSubtitle')}
                  onPress={() => openBoard({ segment: BoardSegments.Offers })}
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

/** One role: an icon row, "talent type · playing age", and its "…" when it can be removed. */
function RoleRow({
  role,
  counts,
  onPress,
  trailingAction,
}: {
  role: RoleView;
  /** The role's applicant folders; absent while the counts load or if they failed. */
  counts?: FunnelLike;
  onPress?: () => void;
  trailingAction?: ReactNode;
}) {
  const { t } = useTranslation();
  const subtitle = [
    // The 5: a stored Extra reads as Actor (src/lib/talent-types.ts).
    talentCategoryLabel(t, role.category),
    playingAge(role.ageMin, role.ageMax),
    role.closedAt ? t('projects.roles.close.closedLabel') : null,
    roleApplicantsLabel(t, counts),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <ListRow
      icon="person.fill"
      title={role.title}
      subtitle={subtitle}
      onPress={onPress}
      trailingAction={trailingAction}
      accessibilityLabel={`${role.title}, ${subtitle}`}
    />
  );
}

function playingAge(min: number | null, max: number | null): string | null {
  if (min === null && max === null) return null;
  if (min !== null && max !== null) return numberRange(min, max);
  if (min !== null) return `${min}+`;
  return `≤ ${max}`;
}
