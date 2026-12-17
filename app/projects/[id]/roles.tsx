import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import {
  BottomBar,
  Button,
  FormMessage,
  ListGroup,
  ListRow,
  NativeHeader,
  Stack,
  Text,
  useToast,
  useConfirmSheet,
} from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { usePayLabel } from '@/src/design/components/PayBadge';
import { PlusGlyph } from '@/src/design/icons/glyphs';
import { MoreIcon } from '@/src/design/icons/MoreIcon';
import { useTheme } from '@/src/design/theme';
import { size, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { getProject } from '@/src/lib/project-client';
import { roleAddBlock, ROLE_ADD_BLOCK_COPY } from '@/src/lib/role-add-window';
import { closeRole, deleteRole } from '@/src/lib/role-client';
import { firstPublishedAtOf, isRoleNotDeletable, roleRemovalAction } from '@/src/lib/role-removal';
import { BarGlyphButton } from '@/src/screens/projects/BarGlyphButton';
import { useWizardLeaveGuard } from '@/src/screens/projects/useWizardLeaveGuard';
import { WizardSteps } from '@/src/screens/projects/WizardSteps';
import { PROJECT_WIZARD_STEPS } from '@/src/shared/constants/wizard';
import type { ProjectView, RoleView } from '@/src/shared/dto/project';
import { isolate, numberRange } from '@/src/lib/bidi';
import { lookSummaryParts } from '@/src/lib/role-look';

// =============================================================================
// Wizard step 3 — Roles list. Producers add/edit/delete roles for the DRAFT
// project. The "Review & Submit" CTA at the bottom is tappable but no-ops
// with a toast — actual submit lands in Sprint 3 (honest UX over disabled
// button per the UX spec).
//
// Each row carries a trailing "…" that opens Delete (a role that never went
// anywhere) or Close (one with history, which can never be deleted) as a
// confirmation sheet. Tap a row to edit via the role-builder modal.
//
// The same screen lists a live call's roles from the project page, where it
// is not a wizard step: the "Step 3 of 4" header only shows on a draft.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; project: ProjectView };

function RolesScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [deleting, setDeleting] = useState(false);
  // Round 4 (F): Continue with no role says so above itself, in place of
  // the hint, instead of a toast.
  const [missingRoleShown, setMissingRoleShown] = useState(false);
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  // Decision 9: Back to Dates & location or to the project page is silent;
  // this asks only when the step is the wizard's way out. A live call's
  // roles are opened from the project page, so they never ask.
  const loaded = load.status === 'ready' ? load.project : null;
  useWizardLeaveGuard({
    step: PROJECT_WIZARD_STEPS.ROLES,
    isEditing: loaded !== null && loaded.status !== 'DRAFT',
    enabled: loaded !== null,
    deletableProjectId: loaded && !firstPublishedAtOf(loaded) ? loaded.id : null,
  });

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      const project = await getProject(id);
      setLoad({ status: 'ready', project });
    } catch (err) {
      // Keep a list that already rendered; only a first load shows the error.
      const message = err instanceof ApiError ? err.message : t('projects.errors.load');
      setLoad((prev) => (prev.status === 'ready' ? prev : { status: 'error', message }));
    }
  }, [id, t]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const onAddRole = useCallback(() => {
    if (!id) return;
    router.push({ pathname: '/projects/[id]/role-builder', params: { id } } as never);
  }, [id, router]);

  const onEditRole = useCallback(
    (role: RoleView) => {
      if (!id) return;
      router.push({
        pathname: '/projects/[id]/role-builder',
        params: { id, roleId: role.id },
      } as never);
    },
    [id, router],
  );

  const performClose = useCallback(
    async (role: RoleView) => {
      if (deleting) return;
      setDeleting(true);
      try {
        await closeRole(role.id);
        await refresh();
        toast.showSuccess(t('projects.roles.close.done'));
      } catch {
        toast.showError(t('projects.roles.close.failed'));
      } finally {
        setDeleting(false);
      }
    },
    [deleting, refresh, t, toast],
  );

  const onCloseRequest = useCallback(
    (role: RoleView, afterRefusedDelete = false) => {
      confirmSheet.show({
        title: t('projects.roles.close.title', { name: isolate(role.title) }),
        message: t(
          afterRefusedDelete
            ? 'projects.roles.close.bodyNotDeletable'
            : 'projects.roles.close.body',
        ),
        cancelLabel: t('common.cancel'),
        actions: [
          {
            label: t('projects.roles.close.confirm'),
            variant: 'destructive',
            onPress: () => void performClose(role),
          },
        ],
      });
    },
    [confirmSheet, performClose, t],
  );

  const performDelete = useCallback(
    async (role: RoleView) => {
      if (deleting) return;
      setDeleting(true);
      try {
        await deleteRole(role.id);
        await refresh();
      } catch (err) {
        if (err instanceof ApiError && isRoleNotDeletable(err)) {
          // It has applications or the call was live once: it can only be
          // closed now. Offer that rather than a dead end.
          onCloseRequest(role, true);
        } else {
          toast.showError(t('projects.role.errors.delete'));
        }
      } finally {
        setDeleting(false);
      }
    },
    [deleting, onCloseRequest, refresh, t, toast],
  );

  const onDeleteRequest = useCallback(
    (role: RoleView) => {
      confirmSheet.show({
        title: t('projects.roles.delete.title', { name: isolate(role.title) }),
        message: t('projects.roles.delete.subtitle'),
        cancelLabel: t('projects.roles.delete.cancel'),
        actions: [
          {
            label: t('projects.roles.delete.confirm'),
            variant: 'destructive',
            onPress: () => void performDelete(role),
          },
        ],
      });
    },
    [confirmSheet, performDelete, t],
  );

  const onSubmitTapped = useCallback(() => {
    if (!id) return;
    if (load.status !== 'ready' || load.project.roles.length === 0) {
      // Guard: backend will throw ProjectRequiresRoleError on submit; we
      // pre-empt by saying the same thing above the button, in the page
      // flow, so the producer can act before tapping through to Review.
      setMissingRoleShown(true);
      AccessibilityInfo.announceForAccessibility(t('projects.review.errors.minOneRole'));
      return;
    }
    // Sprint 3: navigate to the read-only review/submit step. The submit
    // button lives on /projects/[id]/review which calls submitProject()
    // and routes back to the detail screen on success.
    router.push({ pathname: '/projects/[id]/review', params: { id } } as never);
  }, [id, load, router, t]);

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  const isDraft =
    load.status === 'ready' && load.project.status === 'DRAFT' && !load.project.rolesFrozen;
  // Roles can be added only through the deadline's day (role-add-window);
  // the ones there stay editable.
  const addBlock = load.status === 'ready' ? roleAddBlock(load.project) : null;
  const canAddRole = isDraft && addBlock === null;

  if (load.status !== 'ready') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <NativeHeader title={t('projects.navTitles.roles')} />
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
  const roles = project.roles;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {/* Step 3 of the composer (Back leading), or a live call's role list
          opened from the project. The step bar shows only on a draft. */}
      <NativeHeader title={t('projects.navTitles.roles')} />

      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[10],
          gap: space[6],
        }}
      >
        {isDraft ? <WizardSteps current={PROJECT_WIZARD_STEPS.ROLES} /> : null}

        {roles.length === 0 ? (
          <Stack gap={3} style={{ alignItems: 'center', paddingTop: space[8], paddingHorizontal: space[4] }}>
            {/* The costume rail marks the wizard step: drafts only. */}
            <WithPageIllustration kind="costume-rail" align="center" visible={isDraft}>
              <Text variant="title3" align="center">
                {t('projects.roles.empty.title')}
              </Text>
            </WithPageIllustration>
            <Text variant="callout" tone="secondary" align="center">
              {t('projects.roles.empty.subtitle')}
            </Text>
            {canAddRole ? (
              <View style={{ paddingTop: space[2] }}>
                <Button
                  label={t('projects.roles.addFirstCta')}
                  variant="tinted"
                  size="md"
                  onPress={onAddRole}
                />
              </View>
            ) : isDraft && addBlock ? (
              <Text variant="callout" tone="secondary" align="center">
                {t(ROLE_ADD_BLOCK_COPY[addBlock])}
              </Text>
            ) : null}
          </Stack>
        ) : (
          <WithPageIllustration kind="costume-rail" visible={isDraft}>
            <ListGroup
              header={t('projects.roles.header', { count: roles.length })}
              footer={isDraft && addBlock ? t(ROLE_ADD_BLOCK_COPY[addBlock]) : undefined}
            >
              {roles.map((r) => {
                const removal = roleRemovalAction(project, r);
                const onRemove =
                  removal === 'delete'
                    ? () => onDeleteRequest(r)
                    : removal === 'close'
                      ? () => onCloseRequest(r)
                      : null;
                return (
                  <RoleRow
                    key={r.id}
                    role={r}
                    // Same rule as the role builder: a draft's roles and a live
                    // call's roles can be edited (decision G); review and closed
                    // cannot.
                    onPress={isDraft || project.status === 'PUBLISHED' ? () => onEditRole(r) : undefined}
                    removeLabel={t(
                      removal === 'delete' ? 'projects.role.modal.deleteCta' : 'projects.roles.close.cta',
                    )}
                    removing={deleting}
                    onRemove={onRemove}
                  />
                );
              })}
              {canAddRole ? (
                <ListRow
                  title={t('projects.roles.addCta')}
                  tone="accent"
                  chevron={false}
                  leading={<PlusGlyph size={18} color={theme.accentText} />}
                  onPress={onAddRole}
                />
              ) : null}
            </ListGroup>
          </WithPageIllustration>
        )}
      </ScrollView>

      {/* Review & submit — only meaningful for an editable DRAFT. Disabled
          until there is a role, with the reason under it rather than a toast
          after the tap. */}
      {isDraft ? (
        <BottomBar style={{ gap: space[2] }}>
          {/* Round 4 (F): Continue stays enabled; pressed with no role, the
              hint under it becomes the error above it. */}
          {roles.length === 0 && missingRoleShown ? (
            <FormMessage message={t('projects.review.errors.minOneRole')} />
          ) : null}
          <Button
            label={t('projects.roles.reviewCta')}
            variant="primary"
            size="lg"
            fullWidth
            onPress={onSubmitTapped}
          />
          {roles.length === 0 && !missingRoleShown ? (
            <Text variant="footnote" tone="secondary" align="center">
              {t('projects.review.errors.minOneRole')}
            </Text>
          ) : null}
        </BottomBar>
      ) : null}
    </View>
  );
}

// =============================================================================
// RoleRow — one role in the inset list: title, one meta line with the pay,
// and a trailing "…" that opens the delete / close confirmation. A role that
// can be neither has no trailing control at all.
// =============================================================================
function RoleRow({
  role,
  onPress,
  removeLabel,
  removing,
  onRemove,
}: {
  role: RoleView;
  onPress?: () => void;
  removeLabel: string;
  removing: boolean;
  onRemove: (() => void) | null;
}) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme();
  // A PAID role without an amount reads "Paid", never "— EGP" (pay-display).
  const { label: pay } = usePayLabel(role.payStatus, role.payAmountEgp, lang);
  const meta = [
    t(`projects.role.categoryOptions.${role.category}`, { defaultValue: role.category }),
    role.gender ? t(`projects.role.genderOptions.${role.gender}`) : null,
    formatAgeRange(role.ageMin, role.ageMax, t),
    // Decision 14: the look, worded like the talent's role page.
    ...lookSummaryParts(role, t),
    t('projects.role.headcountInline', { count: role.headcount }),
    pay,
    role.closedAt ? t('projects.roles.close.closedLabel') : null,
  ]
    .filter(Boolean)
    .join(' · ');

  // No "…": a plain list row (drills in on a draft).
  if (!onRemove) return <ListRow title={role.title} subtitle={meta} onPress={onPress} />;

  // With "…": the row's text and the "…" are sibling buttons, never nested
  // (a button inside a button is invalid on web and confuses VoiceOver).
  const body = (
    <View style={{ flex: 1, gap: 2 }}>
      <Text variant="rowTitle">{role.title}</Text>
      <Text variant="subhead" tone="secondary">
        {meta}
      </Text>
    </View>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: size.row }}>
      {onPress ? (
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={`${role.title}, ${meta}`}
          style={({ pressed }) => ({
            flex: 1,
            paddingVertical: space[3],
            paddingStart: space[4],
            backgroundColor: pressed ? theme.pressedFill : 'transparent',
          })}
        >
          {body}
        </Pressable>
      ) : (
        <View
          accessible
          accessibilityLabel={`${role.title}, ${meta}`}
          style={{ flex: 1, paddingVertical: space[3], paddingStart: space[4] }}
        >
          {body}
        </View>
      )}
      <View style={{ paddingHorizontal: space[1] }}>
        <BarGlyphButton
          accessibilityLabel={`${removeLabel}: ${role.title}`}
          onPress={onRemove}
          disabled={removing}
        >
          <MoreIcon size={20} color={theme.text.secondary} />
        </BarGlyphButton>
      </View>
    </View>
  );
}

function formatAgeRange(
  ageMin: number | null,
  ageMax: number | null,
  t: (k: string, opts?: Record<string, unknown>) => string,
): string {
  if (ageMin === null && ageMax === null) return t('projects.role.ageInlineUnset');
  if (ageMin !== null && ageMax !== null) return t('projects.role.ageInline', { range: numberRange(ageMin, ageMax) });
  if (ageMin !== null) return t('projects.role.ageInlineMinOnly', { min: ageMin });
  // Reaching here means ageMin === null && ageMax !== null (the all-null
  // case was guarded above), so the non-null assertion is safe.
  return t('projects.role.ageInlineMaxOnly', { max: ageMax as number });
}

export default withProducerRoute(RolesScreen);
