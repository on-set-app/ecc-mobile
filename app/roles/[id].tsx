import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  DrillInIcon,
  Stack,
  Surface,
  Tag,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { PayBadge } from '@/src/design/components/PayBadge';
import { applicationStatusTone } from '@/src/design/status-tones';
import { rangeSeparator } from '@/src/i18n/glyphs';
import { useTheme } from '@/src/design/theme';
import { cairoFontByWeight, color, radius, space, typography } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { applyToRole, withdrawApplication } from '@/src/lib/application-client';
import { deadlineStateOf, hasShootEnded, matchTierOf } from '@/src/lib/discover-chips';
import { getOpenRole, saveRole, unsaveRole } from '@/src/lib/discovery-client';
import { getProducerPublicProfile } from '@/src/lib/profile-client';
import { APPLICATION_ERROR_CODES } from '@/src/lib/application-error-codes';
import { roleFitMismatches, type RoleFitMismatch } from '@/src/lib/role-fit';
import { getOwnTalentProfile } from '@/src/lib/talent-client';
import { locationLabel } from '@/src/lib/location-labels';
import { formatShootWindow } from '@/src/lib/shoot-window';
import type { TalentPublicView } from '@/src/shared/dto/talent';
import { withTalentRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { ProducerTrustCard } from '@/src/screens/producer/ProducerTrustCard';
import { ConflictChip } from '@/src/screens/schedule/ConflictChip';
import { ConflictNotice } from '@/src/screens/schedule/ConflictNotice';
import { RoleRequirements } from '@/src/screens/search/RoleRequirements';
import type { ConflictInfo } from '@/src/shared/dto/availability';
import type { ProducerPublicProfile } from '@/src/shared/dto/credits';
import type { DiscoverRoleView } from '@/src/shared/dto/discovery';

// =============================================================================
// Talent role detail — Sprint 4.
// -----------------------------------------------------------------------------
// Shows a single role + parent project context. The talent decides whether
// to apply from this screen. Apply opens a modal sheet for an optional
// cover note (≤ 500 chars), then POSTs to the role's applications
// endpoint. On success → routes to the talent's "my applications" tab.
//
// Note: this screen needs the role + project together. The backend doesn't
// yet expose a public `GET /v1/roles/:id` endpoint — we fetch the parent
// project via `GET /v1/projects/:id` (which is currently producer-only) and
// extract the role. For Sprint 4 we route via params, passing the project
// id alongside the role id; Sprint 5 will add a proper public role endpoint.
// =============================================================================

const NOTE_MAX = 500;

// Only a live application can be withdrawn — BOOKED is a commitment and
// REJECTED/WITHDRAWN are already terminal.
const WITHDRAWABLE_STATUSES: readonly string[] = ['SUBMITTED', 'SHORTLISTED'];

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; role: DiscoverRoleView };

function RoleDetailScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  // projectId is no longer needed — the discovery endpoint joins the project
  // server-side and returns it inside DiscoverRoleView. Kept the route
  // accepting it (for backward-compat with deep links from the old flow)
  // but ignored at the screen level.
  // `applicationId` is passed by the talent's applications list so this
  // screen can double as the application detail (withdraw lives here — the
  // discovery payload carries the status but not the application's own id).
  const { id, applicationId } = useLocalSearchParams<{
    id: string;
    projectId?: string;
    applicationId?: string;
  }>();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  // ON-SET Phase 7: the trust card is fetched separately rather than
  // widened into DiscoverRoleProducer. Embedding six trust fields in the
  // feed row would ship them on every card of an infinite scroll where
  // none of them render; one extra request on a screen the user
  // deliberately opened is the cheaper trade.
  const [producer, setProducer] = useState<ProducerPublicProfile | null>(null);
  const [saving, setSaving] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  // Q1 (T-20): the talent's own facts, so the app can say "this role asked
  // for something you are not" BEFORE the apply sheet. Best-effort and
  // nullable — a profile that fails to load costs a warning, never the
  // Apply button.
  const [ownProfile, setOwnProfile] = useState<TalentPublicView | null>(null);
  const hasLoadedRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!id) {
      setLoad({ status: 'error', message: t('roles.errors.body') });
      return;
    }
    try {
      // Single talent-side discovery endpoint — returns the role + embedded
      // project. Backend filters to PUBLISHED + open only, so a 404 means
      // the role isn't currently available (closed or project withdrawn).
      const role = await getOpenRole(id);
      setLoad({ status: 'ready', role });
      hasLoadedRef.current = true;
      // Best-effort: a producer profile that fails to load hides the trust
      // card. It must never block the role the talent came here to read.
      void getProducerPublicProfile(role.project.producer.id)
        .then(setProducer)
        .catch(() => setProducer(null));
      void getOwnTalentProfile()
        .then(setOwnProfile)
        .catch(() => setOwnProfile(null));
    } catch (err) {
      if (!hasLoadedRef.current) {
        const message =
          err instanceof ApiError ? err.message : t('roles.errors.body');
        setLoad({ status: 'error', message });
      }
    }
  }, [id, t]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  /**
   * Optimistic bookmark toggle — the label flips before the request lands
   * and reverts with a toast if the server disagrees. A save that waits on
   * a round-trip reads as a dead button.
   */
  const onToggleSave = async () => {
    if (load.status !== 'ready' || saving) return;
    const next = !load.role.savedByMe;
    setSaving(true);
    setLoad((prev) =>
      prev.status === 'ready'
        ? { ...prev, role: { ...prev.role, savedByMe: next } }
        : prev,
    );
    try {
      await (next ? saveRole(load.role.id) : unsaveRole(load.role.id));
    } catch (err) {
      setLoad((prev) =>
        prev.status === 'ready'
          ? { ...prev, role: { ...prev.role, savedByMe: !next } }
          : prev,
      );
      toast.showError(
        err instanceof ApiError ? err.message : t('search.saved.error'),
      );
    } finally {
      setSaving(false);
    }
  };

  // Q1 (T-20): a talent could apply to a role whose stated requirements they
  // do not meet in two taps — "Female, 31" into a role written "Male, 20–50"
  // — with no warning and no mismatch chip, even though the search list
  // computes a match score. This is a speed bump, not a gate: the producer
  // wrote a brief, not a rule, and casting against the brief is normal.
  //
  // The talent's gender is deliberately passed as null: no read available to
  // this client carries it (TalentPublicView has `age` but no `gender`), so
  // only the age half of the brief can be checked today. `roleFitMismatches`
  // already handles both, so exposing gender is a one-line change here.
  const mismatches: RoleFitMismatch[] =
    load.status === 'ready' && ownProfile
      ? roleFitMismatches(
          { gender: null, age: ownProfile.age },
          {
            gender: load.role.gender,
            ageMin: load.role.ageMin,
            ageMax: load.role.ageMax,
          },
        )
      : [];

  const describeMismatch = (m: RoleFitMismatch): string => {
    if (m.kind === 'gender') {
      return t('applications.fit.gender', {
        gender: t(`projects.role.genderOptions.${m.required}`, {
          defaultValue: m.required,
        }),
      });
    }
    return m.kind === 'ageBelow'
      ? t('applications.fit.ageBelow', { bound: m.bound, age: m.age })
      : t('applications.fit.ageAbove', { bound: m.bound, age: m.age });
  };

  const onApplyPressed = () => {
    if (mismatches.length === 0) {
      setSheetOpen(true);
      return;
    }
    confirmSheet.show({
      title: t('applications.fit.title'),
      message: mismatches.map(describeMismatch).join('\n'),
      actions: [
        {
          label: t('applications.fit.applyAnyway'),
          variant: 'primary',
          onPress: () => setSheetOpen(true),
        },
      ],
      cancelLabel: t('common.cancel'),
    });
  };

  const onSubmit = async () => {
    if (!id || submitting) return;
    setSubmitting(true);
    try {
      await applyToRole(id, {
        note: note.trim() || undefined,
        selectedMediaIds: [],
      });
      setSheetOpen(false);
      setNote('');
      // T-20: applying used to drop the talent on /applications with no
      // acknowledgement at all, which reads as a screen that lost the tap.
      toast.showSuccess(t('applications.applySuccess'));
      // Route to "my applications" so talent sees their newly-submitted app.
      router.replace('/(tabs)/applications' as never);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === APPLICATION_ERROR_CODES.Exists) {
          toast.showError(t('applications.errors.alreadyApplied'));
        } else if (err.code === APPLICATION_ERROR_CODES.NotAllowed) {
          toast.showError(t('applications.errors.notAllowed'));
        } else {
          toast.showServerError(err.message);
        }
      } else {
        toast.showError(t('applications.errors.applyFailed'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  // T-21 — withdrawing is destructive and irreversible (the unique
  // (role, talent) pair blocks a re-apply), so it goes through the ON-SET
  // confirm sheet rather than firing on the first tap.
  const onWithdraw = () => {
    if (!applicationId || withdrawing) return;
    confirmSheet.show({
      title: t('applications.withdrawConfirmTitle'),
      message: t('applications.withdrawConfirmBody'),
      cancelLabel: t('common.cancel'),
      actions: [
        {
          label: t('applications.withdrawCta'),
          variant: 'destructive',
          onPress: () => {
            void (async () => {
              setWithdrawing(true);
              try {
                await withdrawApplication(applicationId);
                toast.showSuccess(t('applications.withdrawSuccess'));
                // Back to the applications list, which refetches on focus.
                safeBack(router, '/(tabs)/applications');
              } catch (err) {
                toast.showError(
                  err instanceof ApiError
                    ? err.message
                    : t('applications.errors.withdrawFailed'),
                );
              } finally {
                setWithdrawing(false);
              }
            })();
          },
        },
      ],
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
              {t('roles.errors.title')}
            </Text>
            <Text variant="body" tone="secondary" align="center">
              {load.message}
            </Text>
            <Button
              label={t('common.back')}
              variant="secondary"
              size="md"
              onPress={() => safeBack(router, '/(tabs)/explore')}
            />
          </Stack>
        </View>
      </View>
    );
  }

  const { role } = load;
  const project = role.project;
  const matchTier = matchTierOf(role.matchPct);
  const deadline = deadlineStateOf(project.applyDeadline);
  // Q1 (T-18): the discovery endpoint's "open" filter is `closedAt: null`
  // and nothing else, so a call whose shoot finished in June is still
  // served in September — and used to be served with "Apply for this role"
  // under it. Applying to a shoot that has happened wastes the talent's
  // time and puts a dead row in the producer's inbox. Anything else the
  // server considers non-open would also land here.
  const hasEnded = hasShootEnded(project.shootEnd);
  const isOpen = !hasEnded;
  const placeText = locationLabel(project.city, project.governorate, lang);
  const shootText = formatShootWindow(project, lang, {
    separator: rangeSeparator(lang),
    daysCount: (count) => t('roles.shootDaysCount', { count }),
  });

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
          onPress={() => safeBack(router, '/(tabs)/explore')}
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
        contentContainerStyle={{
          paddingHorizontal: space[5],
          // Extra 72pt clears the sticky Apply CTA / status card so the
          // last content line is never clipped behind it.
          paddingBottom: space[16] + 72,
        }}
      >
        <Stack gap={5}>
          {/* HERO — role title + project context */}
          <Stack gap={3}>
            <Text variant="caption" tone="tertiary" weight="600" style={{ letterSpacing: 0.6 }}>
              {project.title.toUpperCase()}
            </Text>
            <Text variant="display" tone="primary">
              {role.title}
            </Text>
            <Text variant="caption" tone="secondary">
              {[
                t(`projects.role.categoryOptions.${role.category}`),
                role.gender ? t(`projects.role.genderOptions.${role.gender}`) : null,
                role.ageMin && role.ageMax ? `${role.ageMin}–${role.ageMax}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            {/* Production round 1: where · when · pay, as one row. */}
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'center',
                columnGap: space[2],
                rowGap: 2,
              }}
            >
              <Text variant="bodySm" tone="secondary">
                {shootText ? `${placeText} · ${shootText}` : placeText}
              </Text>
              <Text
                variant="bodySm"
                tone="tertiary"
                accessibilityElementsHidden
                importantForAccessibility="no"
              >
                ·
              </Text>
              <PayBadge
                payStatus={role.payStatus}
                payAmountEgp={role.payAmountEgp}
                lang={lang}
                size="md"
              />
            </View>
          </Stack>

          {/* Match + deadline chips. Chip order is the reading order of
              the decision: is this for me, then how long have I got. */}
          {matchTier !== 'NONE' || deadline?.urgent || deadline?.expired ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
              {matchTier === 'STRONG' ? (
                <Tag label={t('search.match.strong')} tone="success" />
              ) : matchTier === 'GOOD' ? (
                <Tag label={t('search.match.good')} tone="accent" />
              ) : null}
              {deadline?.expired ? (
                <Tag label={t('search.deadline.closing')} tone="warning" />
              ) : deadline?.urgent ? (
                <Tag
                  label={t('search.deadline.daysLeft', { count: deadline.days })}
                  tone="warning"
                />
              ) : null}
            </View>
          ) : null}

          {/* Schedule check. Rendered only when the server actually ran one —
              `conflict` is null for a caller with no talent profile, and a
              chip there would be answering a question nobody asked. */}
          {role.conflict ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
              <ConflictChip conflict={role.conflict} size="md" />
            </View>
          ) : null}

          <Surface padding={5} radiusKey="lg" variant="outlined">
            <Text variant="body" tone="primary">
              {role.description}
            </Text>
          </Surface>

          <RoleRequirements role={role} lang={lang} />

          {/* Renders nothing when the platform has verified nothing about
              this producer — an empty trust card reads as a finding. */}
          {producer ? (
            <ProducerTrustCard profile={producer} lang={lang} audience="viewer" />
          ) : null}
        </Stack>
      </ScrollView>

      {/* Sticky bottom area — three branches:
          1. Already applied → show status (no Apply CTA, can't re-apply)
          2. Open + not applied → Apply CTA opens the sheet
          3. Closed → nothing (the screen still renders for context) */}
      {role.myApplicationStatus !== null ? (
        <View
          style={{
            position: 'absolute',
            bottom: space[5],
            insetInlineStart: space[5],
            insetInlineEnd: space[5],
          }}
        >
          <Surface padding={4} radiusKey="lg" variant="outlined">
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: space[3],
              }}
            >
              <View style={{ flex: 1 }}>
                <Text variant="caption" tone="tertiary" weight="600" style={{ letterSpacing: 0.6 }}>
                  {t('applications.alreadyAppliedLabel', {
                    defaultValue: 'YOU APPLIED',
                  })}
                </Text>
                <View style={{ height: 4 }} />
                <View style={{ flexDirection: 'row' }}>
                  <Tag
                    label={t(`applications.status.${role.myApplicationStatus}`, {
                      defaultValue: role.myApplicationStatus,
                    })}
                    tone={applicationStatusTone(role.myApplicationStatus)}
                  />
                </View>
              </View>
              {/* T-21 — withdraw is only offered while the application is
                  still live and only when the list handed us its id. */}
              {applicationId && WITHDRAWABLE_STATUSES.includes(role.myApplicationStatus) ? (
                <Button
                  label={t('applications.withdrawCta')}
                  variant="ghost"
                  size="md"
                  disabled={withdrawing}
                  onPress={onWithdraw}
                />
              ) : null}
            </View>
          </Surface>
        </View>
      ) : hasEnded ? (
        // Not a disabled Apply button: a greyed CTA invites tapping to find
        // out why. The bar says what happened instead.
        <View
          style={{
            position: 'absolute',
            bottom: space[5],
            insetInlineStart: space[5],
            insetInlineEnd: space[5],
          }}
        >
          <Surface padding={4} radiusKey="lg" variant="outlined">
            <Stack gap={1}>
              <Text variant="body" tone="primary" weight="600">
                {t('search.endedTitle')}
              </Text>
              <Text variant="caption" tone="secondary">
                {t('search.endedBody')}
              </Text>
            </Stack>
          </Surface>
        </View>
      ) : isOpen ? (
        <View
          style={{
            position: 'absolute',
            bottom: space[5],
            insetInlineStart: space[5],
            insetInlineEnd: space[5],
            flexDirection: 'row',
            alignItems: 'center',
            gap: space[3],
          }}
        >
          {/* Save sits beside Apply, not inside a menu. "Not right now, but
              don't lose it" is a real answer to a casting call, and burying
              it makes the only visible answer "apply or leave". */}
          <Button
            label={
              role.savedByMe ? t('search.saved.savedCta') : t('search.saved.saveCta')
            }
            variant="secondary"
            size="lg"
            disabled={saving}
            onPress={() => void onToggleSave()}
          />
          <View style={{ flex: 1 }}>
            <Button
              label={t('applications.applyCta')}
              variant="primary"
              size="lg"
              fullWidth
              onPress={onApplyPressed}
            />
          </View>
        </View>
      ) : null}

      {/* Apply sheet — modal with optional cover note */}
      <ApplySheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        note={note}
        onNoteChange={setNote}
        submitting={submitting}
        onSubmit={onSubmit}
        conflict={role.conflict}
      />
      </SafeAreaView>
    </View>
  );
}

// =============================================================================
// ApplySheet — bottom-anchored modal, flat ON-SET sheet, optional cover note.
// =============================================================================
function ApplySheet({
  visible,
  onClose,
  note,
  onNoteChange,
  submitting,
  onSubmit,
  conflict,
}: {
  visible: boolean;
  onClose: () => void;
  note: string;
  onNoteChange: (next: string) => void;
  submitting: boolean;
  onSubmit: () => void;
  conflict: ConflictInfo | null;
}) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
      statusBarTranslucent
    >
      {/* Keyboard handling: the avoider wraps the WHOLE modal viewport
          so the bottom-anchored sheet rises with the keyboard instead
          of sitting behind it. The inner ScrollView with
          `keyboardShouldPersistTaps="handled"` lets the user keep
          typing while seeing the field above the keyboard, and
          auto-scrolls the focused input into view. */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <Pressable
          onPress={onClose}
          style={{
            flex: 1,
            justifyContent: 'flex-end',
            backgroundColor: color.scrim.strong,
          }}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={{ backgroundColor: 'transparent' }}
          >
            <View
              style={{
                backgroundColor: theme.surface,
                borderTopLeftRadius: radius.lg,
                borderTopRightRadius: radius.lg,
                paddingBottom: Platform.OS === 'ios' ? space[8] : space[5],
              }}
            >
              {/* Grabber */}
              <View
                style={{
                  alignSelf: 'center',
                  width: 36,
                  height: 4,
                  borderRadius: radius.pill,
                  backgroundColor: theme.border,
                  marginTop: space[2],
                }}
              />
              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{
                  paddingHorizontal: space[5],
                  paddingTop: space[4],
                }}
                showsVerticalScrollIndicator={false}
              >
                <Stack gap={4}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <Pressable onPress={onClose} hitSlop={12}>
                      <Text variant="label" tone="secondary">
                        {t('common.cancel')}
                      </Text>
                    </Pressable>
                    <Text variant="label" tone="primary" weight="600">
                      {t('applications.applyTitle')}
                    </Text>
                    <View style={{ width: 56 }} />
                  </View>
                  <Text variant="body" tone="secondary">
                    {t('applications.applySubtitle')}
                  </Text>
                  {/* The clash is shown here, one step before the commit,
                      rather than as a second dialog on top of this one. The
                      Apply button below stays enabled: this warns, never
                      blocks. */}
                  <ConflictNotice conflict={conflict} />
                  <View style={{ gap: space[2] }}>
                    <Text variant="label" tone="secondary">
                      {t('applications.noteLabel')}
                    </Text>
                    <TextInput
                      multiline
                      value={note}
                      onChangeText={(v) => onNoteChange(v.slice(0, NOTE_MAX))}
                      placeholder={t('applications.notePlaceholder')}
                      placeholderTextColor={theme.text.tertiary}
                      textAlignVertical="top"
                      style={{
                        minHeight: 100,
                        backgroundColor: theme.surface,
                        borderRadius: radius.md,
                        borderWidth: 1,
                        borderColor: theme.border,
                        paddingHorizontal: space[4],
                        paddingVertical: space[3],
                        fontFamily: cairoFontByWeight['400'],
                        fontSize: typography.scale.body.size,
                        lineHeight: typography.scale.body.lineHeight,
                        color: theme.text.primary,
                      }}
                    />
                    {/* Logical end alignment — RN textAlign is physical, so
                        flip per language (same pattern as threads/[id]). */}
                    <Text
                      variant="caption"
                      tone="tertiary"
                      align={lang === 'ar' ? 'left' : 'right'}
                    >
                      {note.length}/{NOTE_MAX}
                    </Text>
                  </View>
                  <Button
                    label={
                      submitting
                        ? t('applications.submitting')
                        : t('applications.submitCta')
                    }
                    variant="primary"
                    size="lg"
                    fullWidth
                    loading={submitting}
                    disabled={submitting}
                    onPress={onSubmit}
                  />
                </Stack>
              </ScrollView>
            </View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export default withTalentRoute(RoleDetailScreen);
