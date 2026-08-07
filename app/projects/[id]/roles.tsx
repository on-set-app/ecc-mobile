import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  DrillInIcon,
  ProgressBar,
  Stack,
  Surface,
  Text,
  useToast,
} from '@/src/design/components';
import { useTheme, type Theme } from '@/src/design/theme';
import { color, radius, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { safeBack } from '@/src/lib/safe-back';
import { getProject } from '@/src/lib/project-client';
import { deleteRole } from '@/src/lib/role-client';
import { PROJECT_WIZARD_STEPS_TOTAL } from '@/src/shared/constants/wizard';
import type { ProjectView, RoleView } from '@/src/shared/dto/project';

// =============================================================================
// Wizard step 3 — Roles list. Producers add/edit/delete roles for the DRAFT
// project. The "Review & Submit" CTA at the bottom is tappable but no-ops
// with a toast — actual submit lands in Sprint 3 (honest UX over disabled
// button per the UX spec).
//
// Long-press a row to delete (DRAFT only). Tap a row to edit via the
// role-builder modal. Empty state mirrors the projects-tab Empty pattern.
// =============================================================================

const STEPS_TOTAL = PROJECT_WIZARD_STEPS_TOTAL;

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; project: ProjectView };

export default function RolesScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [pendingDelete, setPendingDelete] = useState<RoleView | null>(null);
  const [deleting, setDeleting] = useState(false);
  const hasLoadedRef = useRef(false);
  const toast = useToast();

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      const project = await getProject(id);
      setLoad({ status: 'ready', project });
      hasLoadedRef.current = true;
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

  const onConfirmDelete = useCallback(async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteRole(pendingDelete.id);
      setPendingDelete(null);
      await refresh();
    } catch (err) {
      if (err instanceof ApiError) {
        toast.showServerError(err.message);
      } else {
        toast.showError(t('projects.role.errors.delete'));
      }
    } finally {
      setDeleting(false);
    }
  }, [pendingDelete, refresh, t, toast]);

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
          <Text variant="caption" tone="tertiary">
            {t('projects.new.stepLabel', { current: 3, total: STEPS_TOTAL })}
          </Text>
        </View>
        <ProgressBar value={3} max={STEPS_TOTAL} />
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
              {roles.map((r) => (
                <Pressable
                  key={r.id}
                  onPress={() => (isDraft ? onEditRole(r) : null)}
                  onLongPress={() => (isDraft ? setPendingDelete(r) : null)}
                  delayLongPress={350}
                >
                  <RoleRow role={r} theme={theme} t={t} />
                </Pressable>
              ))}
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

      {/* Delete confirmation overlay.
          RN Pressable doesn't bubble like the DOM, so the safe pattern is
          to keep the backdrop and the card as siblings inside an absolute
          stack rather than nesting card-inside-backdrop with stopPropagation
          (which is unreliable on Android). The backdrop fills behind, the
          card sits on top via z-order. Only backdrop taps trigger dismiss. */}
      <Modal
        visible={pendingDelete !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPendingDelete(null)}
      >
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: space[5],
          }}
        >
          <Pressable
            onPress={() => (deleting ? null : setPendingDelete(null))}
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              backgroundColor: color.scrim.strong,
            }}
          />
          <View style={{ minWidth: 280 }}>
            <Surface padding={5} radiusKey="lg" variant="outlined">
              <Stack gap={4}>
                <Stack gap={1}>
                  <Text variant="h3" tone="primary" weight="600">
                    {t('projects.roles.delete.title', {
                      name: pendingDelete?.title ?? '',
                    })}
                  </Text>
                  <Text variant="body" tone="secondary">
                    {t('projects.roles.delete.subtitle')}
                  </Text>
                </Stack>
                <Stack direction="row" gap={3} justify="flex-end">
                  <Button
                    label={t('projects.roles.delete.cancel')}
                    variant="ghost"
                    size="md"
                    onPress={() => setPendingDelete(null)}
                    disabled={deleting}
                  />
                  <Button
                    label={t('projects.roles.delete.confirm')}
                    variant="destructive"
                    size="md"
                    loading={deleting}
                    onPress={onConfirmDelete}
                  />
                </Stack>
              </Stack>
            </Surface>
          </View>
        </View>
      </Modal>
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
}: {
  role: RoleView;
  theme: Theme;
  t: (k: string, opts?: Record<string, unknown>) => string;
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
  let label: string;
  let dotColor: string;
  if (role.payStatus === 'PAID') {
    label = t('projects.role.paidPill', {
      amount: role.payAmountEgp !== null ? role.payAmountEgp.toLocaleString() : '—',
    });
    dotColor = theme.accent;
  } else if (role.payStatus === 'DEFERRED') {
    label = t('projects.role.deferredPill');
    dotColor = theme.warning;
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
