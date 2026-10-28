import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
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
  Input,
  Stack,
  Surface,
  Tag,
  Text,
  useToast,
} from '@/src/design/components';
import { applicationStatusTone } from '@/src/design/status-tones';
import { useTheme } from '@/src/design/theme';
import { color, radius, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { locationLabel } from '@/src/lib/location-labels';
import { withProducerRoute } from '@/src/lib/route-guard';
import { isMinorApplicant } from '@/src/lib/role-fit';
import { skillLabel } from '@/src/shared/taxonomy/skills';
import { safeBack } from '@/src/lib/safe-back';
import {
  getApplication,
  rejectApplication,
  shortlistApplication,
  unshortlistApplication,
} from '@/src/lib/application-client';
import {
  getApplicantQueue,
  leavesFolder,
  positionOf,
  removeFromQueue,
  type QueuePosition,
} from '@/src/lib/applicant-queue';
import { issueBooking } from '@/src/lib/booking-client';
import { listApplicationTapeRequests } from '@/src/lib/tape-client';
import { TapeRequestCard } from '@/src/screens/tape/TapeRequestCard';
import { TapeCameraGlyph } from '@/src/screens/tape/TapeCameraGlyph';
import { TapeRequestSheet } from '@/src/screens/tape/TapeRequestSheet';
import type { ApplicationView } from '@/src/shared/dto/application';
import type { TapeRequestView } from '@/src/shared/dto/tape-request';
import { TapeRequestStatuses, type ApplicationStatus } from '@/src/shared/enums';
import { isolate } from '@/src/lib/bidi';

// =============================================================================
// Producer application detail — Sprint 5.
// -----------------------------------------------------------------------------
// Replaces the bare row tap-target on /projects/:id/applications. Producer
// reads the talent's full preview + cover note, then drives the application
// through its state machine via the sticky bottom action bar:
//
//   SUBMITTED    → [Shortlist (primary)]   [Reject (ghost)]
//   SHORTLISTED  → [Book talent (primary)] [Reject (ghost)]
//   BOOKED       → "Booked. Tap to view contract." → /bookings/:id
//   REJECTED     → "You passed on this candidate." (no actions)
//   WITHDRAWN    → "Talent withdrew." (no actions)
//
// Booking is gated behind a small confirmation sheet so a fat-finger on the
// primary CTA doesn't accidentally fire a notification + lock the SHORTLISTED
// app into ISSUED. Producer types an optional note (shoot-date confirmation,
// pickup details) and confirms.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; app: ApplicationView };

// Self-tapes can only be requested while the application is still live
// (mirrors the backend's TAPEABLE_APPLICATION_STATUSES guard).
const TAPEABLE_STATUSES: readonly ApplicationStatus[] = [
  'SUBMITTED',
  'SHORTLISTED',
];

function ProducerApplicationDetailScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [busy, setBusy] = useState(false);
  const [bookSheetOpen, setBookSheetOpen] = useState(false);
  // Sprint 11: self-tape request history for this application, newest
  // first. Independent slice — a tape API hiccup never blocks the
  // application detail (and vice versa).
  const [tapes, setTapes] = useState<TapeRequestView[]>([]);
  const [tapeSheetOpen, setTapeSheetOpen] = useState(false);
  // Where this applicant sits in the list the producer is walking. Null when
  // they did not arrive from one — a producer following a push notification
  // is not reviewing a queue, and "Applicant 1 of 24" would be a fiction.
  const [position, setPosition] = useState<QueuePosition | null>(null);

  useEffect(() => {
    setPosition(id ? positionOf(getApplicantQueue(), id) : null);
  }, [id]);

  /**
   * Move to the next/previous applicant.
   *
   * `replace`, not `push`: twenty applicants reviewed in a row would
   * otherwise be twenty entries deep in the back stack, and Back should
   * return to the list, not walk the queue in reverse.
   */
  const goTo = useCallback(
    (applicationId: string) => {
      router.replace({
        pathname: '/applications/[id]',
        params: { id: applicationId },
      } as never);
    },
    [router],
  );

  /**
   * Keep the queue honest after an action.
   *
   * If the new status moves this applicant out of the folder being walked,
   * drop them so Next never lands on someone who is no longer in the list.
   * The pager itself STAYS, holding the neighbours it already had — removing
   * the current item does not change who came before or after it, and losing
   * the arrows mid-review is the thing that sends a producer back to the
   * list they were trying to work through.
   */
  const reconcileQueue = useCallback((applicationId: string, status: ApplicationStatus) => {
    const queue = getApplicantQueue();
    if (!queue || !leavesFolder(queue.folder, status)) return;
    removeFromQueue(applicationId);
    setPosition((prev) =>
      prev ? { ...prev, total: Math.max(0, prev.total - 1) } : prev,
    );
  }, []);

  const refreshTapes = useCallback(async () => {
    if (!id) return;
    try {
      setTapes(await listApplicationTapeRequests(id));
    } catch {
      // Silent — keep whatever was rendered; refocus recovers.
    }
  }, [id]);

  const refresh = useCallback(async () => {
    if (!id) return;
    void refreshTapes();
    try {
      const app = await getApplication(id);
      setLoad({ status: 'ready', app });
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : t('applications.errors.load');
      setLoad({ status: 'error', message });
    }
  }, [id, refreshTapes, t]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const onShortlist = async () => {
    if (busy || !id) return;
    setBusy(true);
    try {
      const updated = await shortlistApplication(id);
      setLoad({ status: 'ready', app: updated });
      reconcileQueue(id, updated.status);
      toast.showSuccess(t('applications.shortlistSuccess'));
    } catch (err) {
      toast.showServerError(
        err instanceof ApiError
          ? err.message
          : t('applications.errors.shortlistFailed'),
      );
    } finally {
      setBusy(false);
    }
  };

  /**
   * Take them back off the shortlist.
   *
   * Shortlist used to be a one-way door, so the only correction for a
   * mis-tapped row was Reject — which tells a talent they are out of a job
   * they were never considered for. The server notifies nobody for this.
   */
  const onUnshortlist = async () => {
    if (busy || !id) return;
    setBusy(true);
    try {
      const updated = await unshortlistApplication(id);
      setLoad({ status: 'ready', app: updated });
      reconcileQueue(id, updated.status);
      toast.showInfo(t('applications.unshortlistSuccess'));
    } catch (err) {
      toast.showServerError(
        err instanceof ApiError
          ? err.message
          : t('applications.errors.unshortlistFailed'),
      );
    } finally {
      setBusy(false);
    }
  };

  const onReject = async () => {
    if (busy || !id) return;
    setBusy(true);
    try {
      const updated = await rejectApplication(id);
      setLoad({ status: 'ready', app: updated });
      reconcileQueue(id, updated.status);
      toast.showInfo(t('applications.rejectSuccess'));
    } catch (err) {
      toast.showServerError(
        err instanceof ApiError
          ? err.message
          : t('applications.errors.rejectFailed'),
      );
    } finally {
      setBusy(false);
    }
  };

  const onBookConfirm = async (note: string) => {
    if (busy || !id) return;
    setBusy(true);
    try {
      const booking = await issueBooking(id, { note: note.trim() || undefined });
      setBookSheetOpen(false);
      toast.showSuccess(t('bookings.issuedSuccess'));
      // Navigate into the new booking detail so the producer sees the
      // booked state immediately + can cancel/complete from there.
      router.replace({
        pathname: '/bookings/[id]',
        params: { id: booking.id },
      } as never);
    } catch (err) {
      toast.showServerError(
        err instanceof ApiError ? err.message : t('bookings.errors.issueFailed'),
      );
    } finally {
      setBusy(false);
    }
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
            <Text variant="h3" tone="primary" align="center">
              {t('applications.errors.load')}
            </Text>
            <Text variant="body" tone="secondary" align="center">
              {load.message}
            </Text>
            <Button
              label={t('common.back')}
              variant="secondary"
              size="md"
              onPress={() => safeBack(router, '/(tabs)/applications')}
            />
          </Stack>
        </View>
      </View>
    );
  }

  const { app } = load;
  if (!app.talent) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <View style={{ flex: 1 }} />
      </View>
    );
  }
  const { talent } = app;

  // Newest request drives the card; the backend returns newest-first but
  // sort defensively so a card never renders stale history on top.
  const newestTape = [...tapes].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  )[0];
  const hasOpenTape = tapes.some(
    (tape) => tape.status === TapeRequestStatuses.Requested,
  );
  const canRequestTape = TAPEABLE_STATUSES.includes(app.status) && !hasOpenTape;

  const onTapeUpdated = (updated: TapeRequestView) => {
    setTapes((prev) => prev.map((tape) => (tape.id === updated.id ? updated : tape)));
  };

  const meta = [
    talent.gender
      ? t(`projects.role.genderOptions.${talent.gender}`, {
          defaultValue: talent.gender,
        })
      : null,
    talent.ageYears !== null ? `${talent.ageYears}` : null,
    locationLabel(talent.city, talent.governorate, lang),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
      {/* Header */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: space[5],
          paddingTop: space[2],
          paddingBottom: space[3],
          justifyContent: 'space-between',
          gap: space[3],
        }}
      >
        <Pressable
          onPress={() => safeBack(router, '/(tabs)/applications')}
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
        {/* Renders only when the producer arrived from an applicant list —
            see the null case in positionOf. */}
        <ApplicantPager position={position} busy={busy} onGo={goTo} />
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: space[5],
          // Bottom padding accommodates the sticky CTA bar (~80px, plus the
          // tape-request row when present) + breathing room above it.
          paddingBottom: space[16] + (canRequestTape ? 140 : 80),
        }}
      >
        <Stack gap={5}>
          {/* Hero — avatar, name, status tag, verified pill */}
          <Stack gap={3} style={{ alignItems: 'center' }}>
            <Avatar
              photoUrl={talent.primaryPhotoUrl}
              name={talent.displayName}
              size={120}
            />
            <Stack gap={1} style={{ alignItems: 'center' }}>
              <Text variant="display" tone="primary" align="center">
                {talent.displayName}
              </Text>
              <Text variant="body" tone="secondary" align="center">
                {meta}
              </Text>
              {/* Profile entry point — drills into the talent's public
                  Credits panel. The booking/credit history on the profile
                  is the trust signal; per the no-payment comp class, peer
                  rating stars are gone. */}
              <Pressable
                onPress={() => {
                  router.push({
                    pathname: '/profiles/talent/[id]',
                    params: { id: talent.id },
                  } as never);
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={t('profile.openTalentProfile', {
                  defaultValue: 'View {{name}}',
                  name: isolate(talent.displayName),
                })}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
              >
                <Text variant="caption" tone="accent" weight="600">
                  {t('profile.viewProfile', { defaultValue: 'View profile' })}
                </Text>
                <DrillInIcon direction="forward" size={12} tone="accent" />
              </Pressable>
            </Stack>
            <View
              style={{
                flexDirection: 'row',
                gap: space[2],
                flexWrap: 'wrap',
                justifyContent: 'center',
              }}
            >
              <Tag
                label={t(`applications.status.${app.status}`, {
                  defaultValue: app.status,
                })}
                tone={applicationStatusTone(app.status)}
              />
              {/* Q1 (P-27): `isMinor` alone left a talent shown as "16" with
                  no badge, so the age is a fallback. Same rule as the list. */}
              {isMinorApplicant(talent) ? (
                <Tag
                  label={t('applications.minor', { defaultValue: 'Minor' })}
                  tone="warning"
                />
              ) : null}
            </View>
          </Stack>

          {/* Categories */}
          {talent.categories.length > 0 ? (
            <Stack gap={2}>
              <Text variant="caption" tone="tertiary" weight="600">
                {t('talent.categoriesLabel', { defaultValue: 'Categories' })
                  .toUpperCase()}
              </Text>
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  gap: space[2],
                }}
              >
                {talent.categories.map((c) => (
                  <Tag
                    key={c}
                    label={t(`projects.role.categoryOptions.${c}`, {
                      defaultValue: c,
                    })}
                  />
                ))}
              </View>
            </Stack>
          ) : null}

          {/* Highlight skills */}
          {talent.highlightSkills.length > 0 ? (
            <Stack gap={2}>
              <Text variant="caption" tone="tertiary" weight="600">
                {t('talent.skillsLabel', { defaultValue: 'Skills' }).toUpperCase()}
              </Text>
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  gap: space[2],
                }}
              >
                {talent.highlightSkills.map((s) => (
                  <Tag key={s} label={skillLabel(s, lang)} />
                ))}
              </View>
            </Stack>
          ) : null}

          {/* Cover note */}
          {app.note ? (
            <Stack gap={2}>
              <Text variant="caption" tone="tertiary" weight="600">
                {t('applications.coverNoteLabel', {
                  defaultValue: 'Cover note',
                }).toUpperCase()}
              </Text>
              <Surface padding={4} radiusKey="lg" variant="outlined">
                <Text variant="body" tone="primary">
                  {app.note}
                </Text>
              </Surface>
            </Stack>
          ) : null}

          {/* Selected media count — actual gallery deferred to Sprint 6 */}
          {app.selectedMediaIds.length > 0 ? (
            <Stack gap={2}>
              <Text variant="caption" tone="tertiary" weight="600">
                {t('applications.attachmentsLabel', {
                  defaultValue: 'Attachments',
                }).toUpperCase()}
              </Text>
              <Surface padding={4} radiusKey="lg" variant="outlined">
                <Text variant="body" tone="secondary">
                  {t('applications.attachmentsCount', {
                    defaultValue: '{{count}} files attached',
                    count: app.selectedMediaIds.length,
                  })}
                </Text>
              </Surface>
            </Stack>
          ) : null}

          {/* Self-tape — newest request card (Sprint 11). The request CTA
              lives in the sticky ProducerActionBar so all producer actions
              read as one cluster. */}
          {newestTape ? (
            <Stack gap={2}>
              <Text variant="caption" tone="tertiary" weight="600">
                {t('tape.sectionTitle').toUpperCase()}
              </Text>
              <TapeRequestCard
                request={newestTape}
                viewer="PRODUCER"
                onUpdated={onTapeUpdated}
                onStale={() => void refreshTapes()}
              />
            </Stack>
          ) : null}
        </Stack>
      </ScrollView>

      {/* Sticky action bar */}
      <ProducerActionBar
        app={app}
        lang={lang}
        busy={busy}
        canRequestTape={canRequestTape}
        onRequestTape={() => setTapeSheetOpen(true)}
        onShortlist={onShortlist}
        onUnshortlist={onUnshortlist}
        onReject={onReject}
        onBook={() => setBookSheetOpen(true)}
      />

      {/* Book confirmation sheet */}
      <BookConfirmSheet
        visible={bookSheetOpen}
        talentName={talent.displayName}
        busy={busy}
        onConfirm={onBookConfirm}
        onCancel={() => setBookSheetOpen(false)}
      />

      {/* Self-tape request sheet (Sprint 11) */}
      {id ? (
        <TapeRequestSheet
          visible={tapeSheetOpen}
          applicationId={id}
          talentName={talent.displayName}
          roleId={app.roleId}
          previousRequest={newestTape ?? null}
          onClose={() => setTapeSheetOpen(false)}
          onCreated={(created) => setTapes((prev) => [created, ...prev])}
          onAlreadyExists={() => void refreshTapes()}
        />
      ) : null}
      </SafeAreaView>
    </View>
  );
}

// =============================================================================
// ProducerActionBar — sticky bottom CTA strip whose contents shift with the
// application's status. Lives outside the scrollview so it's always reachable.
// =============================================================================
function ProducerActionBar({
  app,
  lang: _lang,
  busy,
  canRequestTape,
  onRequestTape,
  onShortlist,
  onUnshortlist,
  onReject,
  onBook,
}: {
  app: ApplicationView;
  lang: 'en' | 'ar';
  busy: boolean;
  canRequestTape: boolean;
  onRequestTape: () => void;
  onShortlist: () => void;
  onUnshortlist: () => void;
  onReject: () => void;
  onBook: () => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();

  // Terminal / no-action states
  if (app.status === 'BOOKED') {
    return (
      <BarShell>
        <Button
          label={t('bookings.openBookingCta', {
            defaultValue: 'Open booking',
          })}
          variant="primary"
          size="md"
          fullWidth
          disabled={!app.activeBookingId}
          onPress={() => {
            if (app.activeBookingId) {
              router.push({
                pathname: '/bookings/[id]',
                params: { id: app.activeBookingId },
              } as never);
            }
          }}
        />
      </BarShell>
    );
  }
  if (app.status === 'REJECTED' || app.status === 'WITHDRAWN') {
    return (
      <BarShell>
        <Surface padding={3} radiusKey="md" variant="outlined">
          <Text variant="label" tone="secondary" align="center">
            {app.status === 'REJECTED'
              ? t('applications.rejectedBanner', {
                  defaultValue: 'You passed on this candidate.',
                })
              : t('applications.withdrawnBanner', {
                  defaultValue: 'Talent withdrew their application.',
                })}
          </Text>
        </Surface>
      </BarShell>
    );
  }

  // Action buttons. The self-tape request rides directly above the
  // shortlist/book + reject row so the producer's actions read as a single
  // cluster instead of a lone button buried mid-scroll.
  const isSubmitted = app.status === 'SUBMITTED';

  return (
    <BarShell>
      <Stack gap={2}>
        {canRequestTape ? (
          // Highlighted, not primary: the accent outline makes the ask easy
          // to find while Shortlist / Book stays the one filled CTA.
          <Button
            label={t('tape.requestCta')}
            variant="accentOutline"
            size="md"
            fullWidth
            disabled={busy}
            leadingIcon={
              <TapeCameraGlyph color={busy ? theme.text.tertiary : theme.accent} />
            }
            onPress={onRequestTape}
          />
        ) : null}
        {!isSubmitted ? (
          // Only from SHORTLISTED, and quietly: this is the correction for a
          // mis-tapped row. A producer who has actually changed their mind
          // rejects, which tells the talent honestly.
          <Button
            label={t('applications.unshortlistCta')}
            variant="ghost"
            size="sm"
            fullWidth
            disabled={busy}
            onPress={onUnshortlist}
          />
        ) : null}
        <Stack direction="row" gap={2}>
          <View style={{ flex: 1 }}>
            <Button
              label={
                isSubmitted
                  ? t('applications.shortlistCta')
                  : t('bookings.bookCta', { defaultValue: 'Book talent' })
              }
              variant="primary"
              size="md"
              fullWidth
              disabled={busy}
              loading={busy}
              onPress={isSubmitted ? onShortlist : onBook}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              label={t('applications.rejectCta')}
              variant="ghost"
              size="md"
              fullWidth
              disabled={busy}
              onPress={onReject}
            />
          </View>
        </Stack>
      </Stack>
    </BarShell>
  );
}

function BarShell({ children }: { children: React.ReactNode }) {
  return (
    <View
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        paddingHorizontal: space[5],
        paddingBottom: space[6],
        paddingTop: space[3],
      }}
    >
      {children}
    </View>
  );
}

// Shared ON-SET sheet grabber — 36×4 pill in the hairline color, centered
// above the sheet content.
function SheetGrabber() {
  const theme = useTheme();
  return (
    <View
      style={{
        alignSelf: 'center',
        width: 36,
        height: 4,
        borderRadius: radius.pill,
        backgroundColor: theme.border,
        marginBottom: space[3],
      }}
    />
  );
}

// =============================================================================
// BookConfirmSheet — modal with optional note field + Confirm / Cancel.
// Wrapped in KeyboardAvoidingView so the keyboard pushes the buttons up
// instead of hiding them. Mirrors the apply-sheet pattern from /roles/[id].
// =============================================================================
function BookConfirmSheet({
  visible,
  talentName,
  busy,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  talentName: string;
  busy: boolean;
  onConfirm: (note: string) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [note, setNote] = useState('');

  // Reset the draft whenever the sheet closes (cancel, scrim tap, or a
  // successful confirm) so a stale note never leaks into the next open.
  useEffect(() => {
    if (!visible) setNote('');
  }, [visible]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onCancel}
    >
      <View
        style={{
          flex: 1,
          justifyContent: 'flex-end',
        }}
      >
        {/* Scrim — tapping outside the sheet dismisses it. Blocked while a
            mutation is in flight so the sheet can't vanish mid-request. */}
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: color.scrim.strong }]}
          onPress={() => {
            if (!busy) onCancel();
          }}
          accessibilityRole="button"
          accessibilityLabel={t('common.cancel')}
        />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Surface
            padding={5}
            radiusKey="lg"
            variant="outlined"
            bordered={false}
            style={{
              borderBottomLeftRadius: 0,
              borderBottomRightRadius: 0,
              paddingBottom: Platform.OS === 'ios' ? space[8] : space[5],
            }}
          >
            <SheetGrabber />
            <ScrollView keyboardShouldPersistTaps="handled">
              <Stack gap={4}>
                <Stack gap={2}>
                  <Text variant="h2" tone="primary">
                    {t('bookings.confirmTitle', {
                      defaultValue: 'Book this talent?',
                    })}
                  </Text>
                  <Text variant="body" tone="secondary">
                    {t('bookings.confirmBody', {
                      defaultValue:
                        '{{name}} will be notified and can accept or decline. Pay terms snapshot from the role.',
                      name: isolate(talentName),
                    })}
                  </Text>
                </Stack>
                <Input
                  value={note}
                  onChangeText={setNote}
                  placeholder={t('bookings.noteLabel', {
                    defaultValue: 'Optional note (shoot date, pickup info)',
                  })}
                  multiline
                  numberOfLines={3}
                />
                <Stack direction="row" gap={2}>
                  <View style={{ flex: 1 }}>
                    <Button
                      label={t('common.cancel')}
                      variant="ghost"
                      size="md"
                      fullWidth
                      disabled={busy}
                      onPress={onCancel}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      label={t('bookings.confirmCta', {
                        defaultValue: 'Confirm booking',
                      })}
                      variant="primary"
                      size="md"
                      fullWidth
                      disabled={busy}
                      loading={busy}
                      onPress={() => onConfirm(note)}
                    />
                  </View>
                </Stack>
              </Stack>
            </ScrollView>
          </Surface>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}


// =============================================================================
// ApplicantPager — "3 of 24", with arrows.
// -----------------------------------------------------------------------------
// A producer reviewing a shortlist works through it in order; making them
// back out to the list between every applicant is the difference between
// triaging twenty people and giving up after five.
//
// The total is the FOLDER total, not the loaded page, so it does not jump
// when more load. When the queue holds fewer than the total, Next simply
// stops at the end of what is loaded rather than pretending the list ended —
// the producer goes back and loads more, which is where that control lives.
// =============================================================================
function ApplicantPager({
  position,
  busy,
  onGo,
}: {
  position: QueuePosition | null;
  busy: boolean;
  onGo: (applicationId: string) => void;
}) {
  const { t } = useTranslation();

  // No queue means the producer did not arrive from a list — a deep link or
  // a push notification. Inventing a position for them would be a fiction.
  if (!position) return null;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
      <PagerArrow
        direction="back"
        disabled={busy || !position.prevId}
        label={t('applications.pager.previous')}
        onPress={() => position.prevId && onGo(position.prevId)}
      />
      <Text variant="caption" tone="secondary" weight="600">
        {t('applications.pager.position', {
          index: position.index,
          count: position.total,
        })}
      </Text>
      <PagerArrow
        direction="forward"
        disabled={busy || !position.nextId}
        label={t('applications.pager.next')}
        onPress={() => position.nextId && onGo(position.nextId)}
      />
    </View>
  );
}

function PagerArrow({
  direction,
  disabled,
  label,
  onPress,
}: {
  direction: 'back' | 'forward';
  disabled: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={{ opacity: disabled ? 0.3 : 1 }}
    >
      {/* DrillInIcon already mirrors itself in RTL, so "back" stays "toward
          the previous one" in both directions. */}
      <DrillInIcon direction={direction} size={20} tone="secondary" />
    </Pressable>
  );
}

export default withProducerRoute(ProducerApplicationDetailScreen);
