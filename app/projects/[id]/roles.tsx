import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  ProgressBar,
  Stack,
  Surface,
  Text,
  useToast,
  useConfirmSheet,
} from '@/src/design/components';
import { useTheme, type Theme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { payDisplayOf } from '@/src/lib/pay-display';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { getProject } from '@/src/lib/project-client';
import { closeRole, deleteRole } from '@/src/lib/role-client';
import {
  isRoleNotDeletable,
  roleRemovalAction,
  type RoleRemovalAction,
} from '@/src/lib/role-removal';
import { PROJECT_WIZARD_STEPS_TOTAL } from '@/src/shared/constants/wizard';
import type { ProjectView, RoleView } from '@/src/shared/dto/project';
import { isolate } from '@/src/lib/bidi';

// =============================================================================
// Wizard step 3 — Roles list. Producers add/edit/delete roles for the DRAFT
// project. The "Review & Submit" CTA at the bottom is tappable but no-ops
// with a toast — actual submit lands in Sprint 3 (honest UX over disabled
// button per the UX spec).
//
// Each row carries a visible Delete (a role that never went anywhere) or
// Close (one with history, which can never be deleted). Long-press still
// works as a shortcut. Tap a row to edit via the role-builder modal.
//
// The same screen lists a live call's roles from the project page, where it
// is not a wizard step: the "Step 3 of 4" header only shows on a draft.
// =============================================================================

const STEPS_TOTAL = PROJECT_WIZARD_STEPS_TOTAL;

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
  const toast = useToast();
  const confirmSheet = useConfirmSheet();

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
      // pre-empt by surfacing the same message inline so the producer can
      // act before tapping through to the review screen.
      toast.showError(t('projects.review.errors.minOneRole', {
        defaultValue: 'Add at least one role before reviewing.',
      }));
      return;
    }
    // Sprint 3: navigate to the read-only review/submit step. The submit
    // button lives on /projects/[id]/review which calls submitProject()
    // and routes back to the detail screen on success.
    router.push({ pathname: '/projects/[id]/review', params: { id } } as never);
  }, [id, load, router, t, toast]);

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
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
  const isDraft = project.status === 'DRAFT' && !project.rolesFrozen;
  const roles = project.roles;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: space[5], paddingTop: space[3], gap: space[3] }}>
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
          {isDraft ? (
            <Text variant="caption" tone="tertiary">
              {t('projects.new.stepLabel', { current: 3, total: STEPS_TOTAL })}
            </Text>
          ) : null}
        </View>
        {isDraft ? <ProgressBar value={3} max={STEPS_TOTAL} /> : null}
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: space[5],
          paddingTop: space[6],
          paddingBottom: space[10],
        }}
      >
        <Stack gap={5}>
          <Stack gap={2}>
            <Text variant="display" tone="primary">
              {t('projects.roles.title')}
            </Text>
            <Text variant="body" tone="secondary">
              {t('projects.roles.subtitle')}
            </Text>
          </Stack>

          {/* Eyebrow + inline add CTA — twin pattern to projects.tsx header */}
          {roles.length > 0 ? (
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
                {t('projects.roles.header', { count: roles.length }).toUpperCase()}
              </Text>
              {isDraft ? (
                <Pressable onPress={onAddRole} hitSlop={12}>
                  <Text variant="label" tone="accent" weight="700">
                    {t('projects.roles.addCta')}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {roles.length === 0 ? (
            <Surface padding={5} radiusKey="lg" variant="outlined">
              <Stack gap={3} style={{ alignItems: 'center' }}>
                <Text variant="h2" tone="primary" weight="700" align="center">
                  {t('projects.roles.empty.title')}
                </Text>
                <Text variant="body" tone="secondary" align="center">
                  {t('projects.roles.empty.subtitle')}
                </Text>
                {isDraft ? (
                  <Button
                    label={t('projects.roles.addFirstCta')}
                    variant="primary"
                    size="md"
                    onPress={onAddRole}
                  />
                ) : null}
              </Stack>
            </Surface>
          ) : (
            <Stack gap={3}>
              {roles.map((r) => {
                const removal = roleRemovalAction(project, r);
                const onRemove =
                  removal === 'delete'
                    ? () => onDeleteRequest(r)
                    : removal === 'close'
                      ? () => onCloseRequest(r)
                      : null;
                return (
                  <Pressable
                    key={r.id}
                    onPress={() => (isDraft ? onEditRole(r) : null)}
                    onLongPress={onRemove ?? undefined}
                    delayLongPress={350}
                  >
                    <RoleRow
                      role={r}
                      theme={theme}
                      t={t}
                      removal={removal}
                      removing={deleting}
                      onRemove={onRemove}
                    />
                  </Pressable>
                );
              })}
            </Stack>
          )}

        </Stack>
      </ScrollView>

      {/* Footer: Review & Submit CTA. Only meaningful for editable DRAFT
          projects — same gate as the add-role CTAs above, since a
          non-DRAFT (or roles-frozen) project can't be resubmitted from
          this step. */}
      {isDraft ? (
        <View
          style={{
            paddingHorizontal: space[5],
            paddingBottom: space[6],
            paddingTop: space[3],
            gap: space[2],
          }}
        >
          <Button
            label={t('projects.roles.reviewCta')}
            variant="primary"
            size="lg"
            fullWidth
            onPress={onSubmitTapped}
          />
        </View>
      ) : null}

      </SafeAreaView>
    </View>
  );
}

// =============================================================================
// RoleRow — surface md with title + PayPill + meta line + 2-line description.
// Inline composition; not exported as a primitive (per UX spec §4).
// =============================================================================
function RoleRow({
  role,
  theme,
  t,
  removal,
  removing,
  onRemove,
}: {
  role: RoleView;
  theme: Theme;
  t: (k: string, opts?: Record<string, unknown>) => string;
  removal: RoleRemovalAction;
  removing: boolean;
  onRemove: (() => void) | null;
}) {
  const meta = [
    t(`projects.role.categoryOptions.${role.category}`),
    role.gender ? t(`projects.role.genderOptions.${role.gender}`) : null,
    formatAgeRange(role.ageMin, role.ageMax, t),
    t('projects.role.headcountInline', { count: role.headcount }),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Surface padding={4} radiusKey="md" variant="outlined">
      <Stack gap={2}>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: space[3],
          }}
        >
          <Text
            variant="h3"
            tone="primary"
            weight="600"
            numberOfLines={1}
            style={{ flex: 1 }}
          >
            {role.title}
          </Text>
          <PayPill role={role} theme={theme} t={t} />
        </View>
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {meta}
        </Text>
        <Text variant="caption" tone="tertiary" numberOfLines={2}>
          {role.description}
        </Text>
        {role.closedAt ? (
          <Text variant="caption" tone="secondary" weight="600">
            {t('projects.roles.close.closedLabel')}
          </Text>
        ) : null}
        {onRemove ? (
          <View style={{ alignItems: 'flex-end' }}>
            <Button
              label={t(
                removal === 'delete'
                  ? 'projects.role.modal.deleteCta'
                  : 'projects.roles.close.cta',
              )}
              variant="ghost"
              size="sm"
              disabled={removing}
              onPress={onRemove}
            />
          </View>
        ) : null}
      </Stack>
    </Surface>
  );
}

function PayPill({
  role,
  theme,
  t,
}: {
  role: RoleView;
  theme: Theme;
  t: (k: string, opts?: Record<string, unknown>) => string;
}) {
  // A PAID role without an amount reads "Paid", never "— EGP"; legacy
  // DEFERRED / BARTER keep their own labels (see pay-display.ts).
  const display = payDisplayOf(role.payStatus, role.payAmountEgp);
  let label: string;
  let dotColor: string;
  if (display.kind === 'amount') {
    label = t('projects.role.paidPill', {
      // Pinned to en-EG: a bare toLocaleString() follows the device locale
      // and would print Arabic-Indic digits next to Western ones elsewhere
      // on the same screen. See src/lib/intl-locale.ts.
      amount: display.amountEgp.toLocaleString('en-EG'),
    });
    dotColor = theme.accent;
  } else if (display.status === 'PAID') {
    label = t('projects.role.payStatus.PAID');
    dotColor = theme.accent;
  } else if (display.status === 'DEFERRED') {
    label = t('projects.role.deferredPill');
    dotColor = theme.warning;
  } else if (display.status === 'BARTER') {
    label = t('projects.role.payStatus.BARTER');
    dotColor = theme.text.tertiary;
  } else {
    label = t('projects.role.unpaidPill');
    dotColor = theme.text.tertiary;
  }

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[2],
        paddingHorizontal: space[3],
        paddingVertical: 4,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: theme.border,
        backgroundColor: theme.surface,
      }}
    >
      <View
        style={{
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: dotColor,
        }}
      />
      <Text variant="caption" tone="primary" weight="600">
        {label}
      </Text>
    </View>
  );
}

function formatAgeRange(
  ageMin: number | null,
  ageMax: number | null,
  t: (k: string, opts?: Record<string, unknown>) => string,
): string {
  if (ageMin === null && ageMax === null) return t('projects.role.ageInlineUnset');
  if (ageMin !== null && ageMax !== null) return t('projects.role.ageInline', { min: ageMin, max: ageMax });
  if (ageMin !== null) return t('projects.role.ageInlineMinOnly', { min: ageMin });
  // Reaching here means ageMin === null && ageMax !== null (the all-null
  // case was guarded above), so the non-null assertion is safe.
  return t('projects.role.ageInlineMaxOnly', { max: ageMax as number });
}

export default withProducerRoute(RolesScreen);
