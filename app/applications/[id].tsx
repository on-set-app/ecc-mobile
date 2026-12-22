import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image } from 'expo-image';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Avatar,
  Button,
  Input,
  ListGroup,
  ListRow,
  NativeHeader,
  Stack,
  Tag,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { usePayLabel } from '@/src/design/components/PayBadge';
import { MoreIcon } from '@/src/design/icons/MoreIcon';
import { applicationStatusTone } from '@/src/design/status-tones';
import { useTheme } from '@/src/design/theme';
import { color, MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import { API_ERROR_AUDIENCES, apiErrorCopy } from '@/src/lib/api-error-copy';
import { governorateLabel } from '@/src/lib/location-labels';
import { joinList } from '@/src/lib/date-format';
import { withProducerRoute } from '@/src/lib/route-guard';
import { isMinorApplicant } from '@/src/lib/role-fit';
import { skillLabels } from '@/src/lib/skill-labels';
import { useSkillTaxonomy } from '@/src/store/skill-taxonomy';
import { safeBack } from '@/src/lib/safe-back';
import { CONSENT_TICKS_FOR } from '@/src/lib/consent-ticks';
import { ConsentTicks, useConsentTicks } from '@/src/screens/consents/ConsentTicks';
import type { ConsentItem } from '@/src/shared/dto/consent';
import {
  getApplication,
  rejectApplication,
  shortlistApplication,
  unshortlistApplication,
} from '@/src/lib/application-client';
import { isApplicationClosedError } from '@/src/lib/application-error-codes';
import {
  getApplicantQueue,
  leavesFolder,
  positionOf,
  removeFromQueue,
  type QueuePosition,
} from '@/src/lib/applicant-queue';
import {
  attachmentsOf,
  resolveAttachments,
} from '@/src/lib/application-attachments';
import { readApplicantProject } from '@/src/lib/applicant-project';
import { applicantRoleHint, projectAcceptsCastingActions } from '@/src/lib/applicant-role-context';
import { getProducerBooking, issueBooking } from '@/src/lib/booking-client';
import { getTalentPublicProfile } from '@/src/lib/profile-client';
import { talentProfileHref } from '@/src/lib/talent-profile-route';
import { isOutsideRange, rangeFit } from '@/src/lib/role-look';
import { isProjectTeamRefusal, projectAllows } from '@/src/lib/project-team';
import type { OfferPay } from '@/src/screens/booking/OfferPayLine';
import { PagerChevron, VerifiedCheck } from '@/src/screens/casting/CastingBits';
import { FormSheet } from '@/src/screens/casting/FormSheet';
import { MediaViewerModal } from '@/src/screens/talent-profile/MediaViewerModal';
import type { MediaAssetView } from '@/src/shared/dto/media';
import type { ProjectView, RoleView } from '@/src/shared/dto/project';
import type { ApplicationView } from '@/src/shared/dto/application';
import { BookingStatuses, type ApplicationStatus, type BookingStatus } from '@/src/shared/enums';
import { isolate, numberRange } from '@/src/lib/bidi';
import { firstName, noteCountLabel } from '@/src/lib/applicant-notes';
import { onNoteCountChanged } from '@/src/lib/applicant-notes-events';
import { LockGlyph, MessageGlyph } from '@/src/screens/applicant-notes/NoteGlyphs';

// =============================================================================
// Producer application detail — Sprint 5.
// -----------------------------------------------------------------------------
// ON-SET 2 (R-12). Native header with the name and the up/down applicant
// pager; media first, then the deciding facts in one line, the one status;
// "…" (Remove from shortlist, Not this time) sits in the bar beside the
// pager chevrons. One
// primary action in the bottom bar, by status:
//
//   SUBMITTED    → Shortlist
//   SHORTLISTED  → Make an offer (opens the offer sheet, R-15); View offer
//                  → /bookings/:id while an offer is out (the application
//                  stays SHORTLISTED until the talent accepts, and a second
//                  offer is refused: the booking is where it is cancelled)
//   BOOKED       → Open booking → /bookings/:id
//   REJECTED     → no bar; "Not this time" status + a footnote
//   WITHDRAWN    → no bar; a footnote
//
// The offer is gated behind its sheet so a fat-finger on the primary never
// fires a notification + locks the SHORTLISTED app into ISSUED. The producer
// adds an optional note (shoot-date confirmation, pickup details) and sends.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; app: ApplicationView };

/** Height of the comp-card strip at the top of the screen. */
const MEDIA_HEIGHT = 220;
/** Headshot frame, width : height (4:5 portrait). */
const HEADSHOT_RATIO = 4 / 5;
/** Scroll clearance for the bottom bar (52 button + 2×12 padding + hairline). */
const BOTTOM_BAR_CLEARANCE = 96;

function ProducerApplicationDetailScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  // Skill labels follow the admin-managed taxonomy.
  const { index: skillIndex } = useSkillTaxonomy();

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [busy, setBusy] = useState(false);
  const [bookSheetOpen, setBookSheetOpen] = useState(false);
  // Where this applicant sits in the list the producer is walking. Null when
  // they did not arrive from one — a producer following a push notification
  // is not reviewing a queue, and "Applicant 1 of 24" would be a fiction.
  const [position, setPosition] = useState<QueuePosition | null>(() =>
    id ? positionOf(getApplicantQueue(), id) : null,
  );
  // Re-derive when the pager swaps the id in place (adjust-on-change, not an
  // effect, so there is no render with the old applicant's position).
  const [positionFor, setPositionFor] = useState(id);
  if (positionFor !== id) {
    setPositionFor(id);
    setPosition(id ? positionOf(getApplicantQueue(), id) : null);
  }
  // Which role and project this applicant belongs to. The producer's payload
  // carries no role embed, and the role label, the CLOSED-call gate and the
  // caller's permission (UX phase B6) need it. Null until loaded: no gated
  // action shows until then, and a failed read (contextFailed) leaves the
  // screen read-only with a Try again.
  const [context, setContext] = useState<{ project: ProjectView; role: RoleView } | null>(
    null,
  );
  const [contextFailed, setContextFailed] = useState(false);
  // Bumped to read the project again when the server says the caller's
  // permission on it changed (UX phase B6): its myPermission gates the bar.
  const [contextRead, setContextRead] = useState(0);
  // The talent's public gallery, used to turn selectedMediaIds into files
  // until the application payload carries its own signed attachments.
  const [gallery, setGallery] = useState<MediaAssetView[] | null>(null);
  // Decision 14: the talent's height and weight from the same comp-card read,
  // tagged with whose they are so the pager never marks the next applicant
  // with the previous one's numbers.
  const [talentLook, setTalentLook] = useState<{
    talentId: string;
    heightCm: number | null;
    weightKg: number | null;
  } | null>(null);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const confirmSheet = useConfirmSheet();
  // R-16: the producer's private-note count, kept apart from `load` because
  // write responses (shortlist, reject, …) do not carry it. Tagged with the
  // application id so the pager never shows the previous applicant's count.
  const [notes, setNotes] = useState<{ id: string; count: number | null } | null>(null);
  // The status of the booking a SHORTLISTED application points at, tagged
  // with its id. activeBookingId stays on a CANCELLED booking until a new
  // offer is issued, so only a booking known to be over brings back "Make an
  // offer"; until it is known (or when the read fails) the bar says "View
  // offer" and the booking screen is the authority.
  const [offerStatus, setOfferStatus] = useState<{ id: string; status: BookingStatus } | null>(null);

  const roleId = load.status === 'ready' ? load.app.roleId : null;
  const offerBookingId =
    load.status === 'ready' && load.app.status === 'SHORTLISTED' ? load.app.activeBookingId : null;
  const talentId = load.status === 'ready' ? load.app.talentId : null;
  const needsGallery =
    load.status === 'ready' &&
    load.app.selectedMediaIds.length > 0 &&
    attachmentsOf(load.app) === null;
  // The role asks for a height or weight range: the comp card says whether
  // this applicant sits inside it (the application preview carries neither).
  const contextRole = context?.role ?? null;
  const roleHasLook =
    contextRole !== null &&
    [
      contextRole.heightMinCm,
      contextRole.heightMaxCm,
      contextRole.weightMinKg,
      contextRole.weightMaxKg,
    ].some((bound) => bound !== null);
  const needsProfile = needsGallery || roleHasLook;

  // Back from a deep link (push, shared link) has no history. The talent
  // Applications tab is not a producer's (its guard sends them home); go to the
  // applicant's project board when known, else the producer's projects.
  const queueProjectIdForBack = getApplicantQueue()?.projectId ?? null;
  const backProjectId = context?.project.id ?? queueProjectIdForBack;
  const backFallback = (backProjectId ? `/projects/${backProjectId}` : '/(tabs)/projects') as Href;

  useEffect(() => {
    if (!roleId) return;
    let cancelled = false;
    readApplicantProject(roleId, getApplicantQueue()?.projectId ?? null)
      .then((found) => {
        if (cancelled) return;
        setContext(found);
        setContextFailed(found === null);
      })
      .catch(() => {
        if (cancelled) return;
        // The old project (and its permission) no longer gates anything.
        setContext(null);
        setContextFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [roleId, contextRead]);

  useEffect(() => {
    if (!offerBookingId) return;
    let cancelled = false;
    void getProducerBooking(offerBookingId)
      .then((booking) => {
        if (!cancelled) setOfferStatus({ id: booking.id, status: booking.status });
      })
      .catch(() => {
        // Unknown: the bar keeps "View offer", which opens the booking.
      });
    return () => {
      cancelled = true;
    };
  }, [offerBookingId]);

  useEffect(() => {
    if (!talentId || !needsProfile) return;
    let cancelled = false;
    void getTalentPublicProfile(talentId)
      .then((profile) => {
        if (cancelled) return;
        setGallery(profile.media);
        setTalentLook({ talentId, heightCm: profile.heightCm, weightKg: profile.weightKg });
      })
      .catch((err: unknown) => {
        // The look marking is an enhancement; the gallery falls back to none.
        // Dev only: TALENT_PROFILE_UNAVAILABLE or NOT_FOUND (profile-load-error).
        if (__DEV__) {
          const { status, code } = (err ?? {}) as { status?: number; code?: string };
          console.warn('[applicant-profile] public profile read failed:', status, code);
        }
        if (!cancelled) setGallery([]);
      });
    return () => {
      cancelled = true;
    };
  }, [talentId, needsProfile]);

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

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      const app = await getApplication(id);
      setLoad({ status: 'ready', app });
      setNotes({ id, count: app.noteCount ?? null });
    } catch (err) {
      const message =
        apiErrorCopy(err, t, {
          fallbackKey: 'applications.errors.load',
          audience: API_ERROR_AUDIENCES.PRODUCER,
        });
      setLoad({ status: 'error', message });
    }
  }, [id, t]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  // A delete in the notes sheet is sent when its Undo window closes, which
  // can be after the refocus refetch above; the sheet publishes the count.
  useEffect(
    () =>
      onNoteCountChanged((applicationId, count) => {
        setNotes((prev) => (prev && prev.id === applicationId ? { id: applicationId, count } : prev));
      }),
    [],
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
      // A block closed it: "This application is closed.", then re-read.
      if (isApplicationClosedError(err)) void refresh();
      if (isProjectTeamRefusal(err)) setContextRead((n) => n + 1);
      toast.showServerError(
        apiErrorCopy(err, t, {
          fallbackKey: 'applications.errors.shortlistFailed',
          audience: API_ERROR_AUDIENCES.PRODUCER,
        }),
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
      if (isApplicationClosedError(err)) void refresh();
      if (isProjectTeamRefusal(err)) setContextRead((n) => n + 1);
      toast.showServerError(
        apiErrorCopy(err, t, {
          fallbackKey: 'applications.errors.unshortlistFailed',
          audience: API_ERROR_AUDIENCES.PRODUCER,
        }),
      );
    } finally {
      setBusy(false);
    }
  };

  // Pass tells the talent they are out, and there is no way back from it, so
  // it asks first. Shortlist stays one tap: Remove-from-shortlist undoes it.
  const onReject = () => {
    if (busy || !id) return;
    const name = load.status === 'ready' ? load.app.talent?.displayName ?? '' : '';
    confirmSheet.show({
      title: t('applications.rejectConfirmTitle', { name: isolate(name) }),
      message: t('applications.rejectConfirmBody'),
      actions: [
        {
          label: t('applications.rejectCta'),
          variant: 'destructive',
          onPress: () => void doReject(),
        },
      ],
      cancelLabel: t('common.cancel'),
    });
  };

  const doReject = async () => {
    if (busy || !id) return;
    setBusy(true);
    try {
      const updated = await rejectApplication(id);
      setLoad({ status: 'ready', app: updated });
      reconcileQueue(id, updated.status);
      toast.showInfo(t('applications.rejectSuccess'));
    } catch (err) {
      if (isApplicationClosedError(err)) void refresh();
      if (isProjectTeamRefusal(err)) setContextRead((n) => n + 1);
      toast.showServerError(
        apiErrorCopy(err, t, {
          fallbackKey: 'applications.errors.rejectFailed',
          audience: API_ERROR_AUDIENCES.PRODUCER,
        }),
      );
    } finally {
      setBusy(false);
    }
  };

  const onBookConfirm = async (note: string, consents: ConsentItem[] | undefined) => {
    if (busy || !id) return;
    setBusy(true);
    try {
      const booking = await issueBooking(id, { note: note.trim() || undefined, consents });
      setBookSheetOpen(false);
      toast.showSuccess(t('bookings.issuedSuccess'));
      // Navigate into the new booking detail so the producer sees the
      // booked state immediately + can cancel/complete from there.
      router.replace({
        pathname: '/bookings/[id]',
        params: { id: booking.id },
      } as never);
    } catch (err) {
      if (isProjectTeamRefusal(err)) {
        setBookSheetOpen(false);
        setContextRead((n) => n + 1);
      }
      toast.showServerError(
        apiErrorCopy(err, t, {
          fallbackKey: 'bookings.errors.issueFailed',
          audience: API_ERROR_AUDIENCES.PRODUCER,
        }),
      );
    } finally {
      setBusy(false);
    }
  };

  if (load.status === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <NativeHeader title="" />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      </View>
    );
  }

  if (load.status === 'error') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <NativeHeader title="" />
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: space[6],
          }}
        >
          <Stack gap={4} style={{ alignItems: 'center' }}>
            <Stack gap={1} style={{ alignItems: 'center' }}>
              <Text variant="headline" align="center">
                {t('applications.errors.load')}
              </Text>
              <Text variant="subhead" tone="secondary" align="center">
                {load.message}
              </Text>
            </Stack>
            <Button
              label={t('common.back')}
              variant="secondary"
              size="md"
              onPress={() => safeBack(router, backFallback)}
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
        <NativeHeader title="" />
      </View>
    );
  }
  const { talent } = app;

  const castingOpen = projectAcceptsCastingActions(context?.project ?? null);
  const roleHint = context ? applicantRoleHint(talent, context.role) : null;
  const attachments = resolveAttachments(
    app.selectedMediaIds,
    attachmentsOf(app),
    gallery,
  );
  const attachmentsLoading =
    app.selectedMediaIds.length > 0 && attachmentsOf(app) === null && gallery === null;

  // UX phase B6: the caller's permission on the project. Until the project
  // is read nothing gated is offered.
  const can = (action: Parameters<typeof projectAllows>[1]) => projectAllows(context?.project, action);
  const isLive = app.status === 'SUBMITTED' || app.status === 'SHORTLISTED';
  // "…" holds Remove from shortlist and Not this time: both decide.
  const showMore = isLive && can('APPLICANT_DECIDE');
  // Null when the server predates notes: then the row is left out.
  const notesSubtitle = notes && notes.id === id ? noteCountLabel(notes.count, t) : null;
  const openNotes = () =>
    router.push({
      pathname: '/applications/[id]/notes',
      params: {
        id: app.id,
        name: firstName(talent.displayName),
        // A hint only: the sheet reads the project (and permission) itself.
        ...(context ? { projectId: context.project.id } : {}),
      },
    } as never);
  const openProfile = () =>
    // ApplicationTalentPreview.id is the TalentProfile id (ecc-backend #33).
    router.push(talentProfileHref(talent.id) as never);

  // "…": the corrections and the decline. Shortlist / Make an offer stay the
  // one primary in the bottom bar.
  const openMoreMenu = () => {
    confirmSheet.show({
      presentation: 'menu',
      title: talent.displayName,
      actions: [
        ...(app.status === 'SHORTLISTED'
          ? [
              {
                label: t('applications.unshortlistCta'),
                variant: 'secondary' as const,
                onPress: () => void onUnshortlist(),
              },
            ]
          : []),
        {
          label: t('applications.rejectCta'),
          variant: 'destructive' as const,
          onPress: onReject,
        },
      ],
      cancelLabel: t('common.cancel'),
    });
  };

  // An offer is out unless its booking is known to be over (declined or
  // cancelled): then the producer may offer again.
  const offerClosed =
    offerStatus !== null &&
    offerStatus.id === app.activeBookingId &&
    (offerStatus.status === BookingStatuses.CANCELLED || offerStatus.status === BookingStatuses.DECLINED);
  const openBooking = () => {
    if (app.activeBookingId) {
      router.push({
        pathname: '/bookings/[id]',
        params: { id: app.activeBookingId },
      } as never);
    }
  };

  // One primary in the bottom bar; none once the application is closed.
  const primary =
    app.status === 'SUBMITTED' && can('APPLICANT_SHORTLIST')
      ? {
          label: t('applications.shortlistCta'),
          onPress: () => void onShortlist(),
          disabled: busy || !castingOpen,
        }
      : app.status === 'SHORTLISTED' && app.activeBookingId && !offerClosed
        ? {
            label: t('applications.producer.viewOfferCta'),
            onPress: openBooking,
            disabled: busy,
          }
        : app.status === 'SHORTLISTED' && can('OFFER_SEND')
          ? {
              label: t('applications.producer.makeOfferCta'),
              onPress: () => setBookSheetOpen(true),
              disabled: busy,
            }
          : app.status === 'BOOKED'
            ? {
                label: t('bookings.openBookingCta', { defaultValue: 'Open booking' }),
                onPress: openBooking,
                disabled: !app.activeBookingId,
              }
            : null;

  const meta = [
    talent.gender
      ? t(`projects.role.genderOptions.${talent.gender}`, {
          defaultValue: talent.gender,
        })
      : null,
    talent.ageYears !== null ? `${talent.ageYears}` : null,
    // The place in the UI language only (stored cities are often Arabic).
    talent.governorate ? isolate(governorateLabel(talent.governorate, lang)) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const outsideAge = roleHint?.ageFit === 'below' || roleHint?.ageFit === 'above';
  // Same advisory as age, for the look ranges: only an outside value is
  // named; a missing one is a gap in the comp card, not a mismatch.
  const look = talentLook?.talentId === talent.id ? talentLook : null;
  const outsideHeight =
    look !== null &&
    context !== null &&
    isOutsideRange(rangeFit(look.heightCm, context.role.heightMinCm, context.role.heightMaxCm));
  const outsideWeight =
    look !== null &&
    context !== null &&
    isOutsideRange(rangeFit(look.weightKg, context.role.weightMinKg, context.role.weightMaxKg));
  const statusLabel =
    app.status === 'REJECTED'
      ? t('applications.folderNo')
      : t(`applications.status.${app.status}`, { defaultValue: app.status });
  const closedNote =
    app.status === 'REJECTED'
      ? t('applications.rejectedBanner')
      : app.status === 'WITHDRAWN'
        ? t('applications.withdrawnBanner')
        : !castingOpen && app.status === 'SUBMITTED'
          ? t('applications.closedProjectHint')
          : null;

  // Lists use the locale's comma ("، " in Arabic).
  const categories = joinList(
    talent.categories.map((c) => t(`projects.role.categoryOptions.${c}`, { defaultValue: c })),
    lang,
  );
  const skills = joinList(skillLabels(skillIndex, talent.highlightSkills, lang), lang);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {/* Next / previous applicant: up and down chevrons in the bar (Mail
          idiom), only when the producer arrived from an applicant list. */}
      <NativeHeader
        title={talent.displayName}
        right={
          position || showMore
            ? () => (
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  {position ? (
                    <ApplicantPager position={position} busy={busy} onGo={goTo} />
                  ) : null}
                  {showMore ? (
                    <Pressable
                      onPress={openMoreMenu}
                      disabled={busy}
                      accessibilityRole="button"
                      accessibilityLabel={t('applications.producer.moreActionsA11y')}
                      style={{
                        minWidth: MIN_TOUCH_TARGET,
                        minHeight: MIN_TOUCH_TARGET,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <MoreIcon color={busy ? theme.text.tertiary : theme.text.primary} size={22} />
                    </Pressable>
                  ) : null}
                </View>
              )
            : undefined
        }
      />

      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[3],
          paddingBottom: primary ? BOTTOM_BAR_CLEARANCE + insets.bottom : space[16],
          gap: space[8],
        }}
      >
        {/* Faces lead: the comp-card picks for this application, else the
            headshot. Tap opens the full-screen viewer. */}
        <Stack gap={2}>
          <MediaStrip
            items={attachments.items}
            loading={attachmentsLoading}
            fallbackPhotoUrl={talent.primaryPhotoUrl}
            name={talent.displayName}
            onOpen={(index) => setViewerIndex(index)}
          />
          {!attachmentsLoading && attachments.unresolvedCount > 0 ? (
            <Text variant="footnote" tone="secondary">
              {t('applications.attachmentsUnavailable', {
                count: attachments.unresolvedCount,
              })}
            </Text>
          ) : null}
        </Stack>

        {/* Identity: name with the verified check, the deciding facts in
            one line, the role, then the one status. */}
        <Stack gap={3}>
          <Stack gap={1}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
              <Text variant="title2" style={{ flexShrink: 1 }}>
                {talent.displayName}
              </Text>
              {talent.verifiedAt ? <VerifiedCheck size={20} /> : null}
            </View>
            <Text variant="subhead" tone="secondary">
              {/* Q1 (P-27): a minor is flagged where the age is read. */}
              {isMinorApplicant(talent) ? (
                <Text variant="subhead" tone="danger">
                  {`${t('applications.minor', { defaultValue: 'Minor' })} · `}
                </Text>
              ) : null}
              {meta}
            </Text>
            {roleHint ? (
              <Text variant="subhead" tone="secondary">
                {t('applications.appliedFor', { role: isolate(roleHint.roleTitle) })}
                {roleHint.ageMin !== null || roleHint.ageMax !== null
                  ? ` · ${t('applications.roleAgeRange', {
                      range: numberRange(roleHint.ageMin ?? '–', roleHint.ageMax ?? '–'),
                    })}`
                  : ''}
                {/* Advisory: words, not a colour alarm (casting is their call). */}
                {outsideAge ? ` · ${t('applications.outsideAgeRange')}` : ''}
                {outsideHeight ? ` · ${t('applications.outsideHeightRange')}` : ''}
                {outsideWeight ? ` · ${t('applications.outsideWeightRange')}` : ''}
              </Text>
            ) : null}
          </Stack>
          <Tag label={statusLabel} tone={applicationStatusTone(app.status)} alignSelf="flex-start" />
          {closedNote ? (
            <Text variant="footnote" tone="secondary">
              {closedNote}
            </Text>
          ) : null}
        </Stack>

        {/* Secondary facts as text rows. Values are lists that wrap, so the
            label sits above the value, both leading-aligned. */}
        {categories || skills ? (
          <ListGroup>
            {categories ? (
              <StackedFact
                label={t('talent.categoriesLabel', { defaultValue: 'Categories' })}
                value={categories}
              />
            ) : null}
            {skills ? (
              <StackedFact
                label={t('talent.skillsLabel', { defaultValue: 'Skills' })}
                value={skills}
              />
            ) : null}
          </ListGroup>
        ) : null}

        {app.note ? (
          <Stack gap={2}>
            <Text variant="headline" accessibilityRole="header">
              {t('applications.coverNoteLabel', { defaultValue: 'Cover note' })}
            </Text>
            <Text variant="body">{app.note}</Text>
          </Stack>
        ) : null}

        {contextFailed ? (
          <View accessibilityLiveRegion="polite" style={{ gap: space[2], alignItems: 'flex-start' }}>
            <Text variant="footnote" tone="secondary">
              {t('applications.producer.contextFailed')}
            </Text>
            <Button
              label={t('common.retry')}
              variant="secondary"
              size="sm"
              onPress={() => {
                setContextFailed(false);
                setContextRead((n) => n + 1);
              }}
            />
          </View>
        ) : null}

        <ListGroup>
          {app.threadId && can('MESSAGE') ? (
            <ListRow
              title={t('applications.producer.messageCta', { name: isolate(firstName(talent.displayName)) })}
              leading={<MessageGlyph size={20} color={theme.text.secondary} />}
              onPress={() =>
                router.push({ pathname: '/threads/[id]', params: { id: app.threadId as string } } as never)
              }
            />
          ) : null}
          {notesSubtitle ? (
            <ListRow
              title={t('applicantNotes.rowTitle')}
              subtitle={notesSubtitle}
              leading={<LockGlyph size={20} color={theme.text.secondary} />}
              onPress={openNotes}
            />
          ) : null}
          <ListRow
            title={t('applications.producer.viewFullProfile')}
            onPress={openProfile}
            accessibilityLabel={t('profile.openTalentProfile', {
              defaultValue: 'View {{name}}',
              name: isolate(talent.displayName),
            })}
          />
        </ListGroup>
      </ScrollView>

      {primary ? (
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            paddingHorizontal: space[4],
            paddingTop: space[3],
            paddingBottom: insets.bottom + space[3],
            backgroundColor: theme.bg,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: theme.border,
          }}
        >
          <Button
            label={primary.label}
            variant="primary"
            size="lg"
            fullWidth
            disabled={primary.disabled}
            loading={busy && app.status === 'SUBMITTED'}
            onPress={primary.onPress}
          />
        </View>
      ) : null}

      <MediaViewerModal
        media={[...attachments.items]}
        initialIndex={viewerIndex ?? 0}
        visible={viewerIndex !== null}
        onClose={() => setViewerIndex(null)}
      />

      {/* Make an offer (R-15) */}
      <OfferSheet
        visible={bookSheetOpen}
        talentName={talent.displayName}
        talentPhotoUrl={talent.primaryPhotoUrl}
        roleLine={
          context ? [context.role.title, context.project.title].join(' · ') : null
        }
        pay={
          context
            ? { payStatus: context.role.payStatus, payAmountEgp: context.role.payAmountEgp }
            : null
        }
        busy={busy}
        onConfirm={onBookConfirm}
        onCancel={() => setBookSheetOpen(false)}
      />
    </View>
  );
}

// =============================================================================
// MediaStrip — the application's comp-card picks as a horizontal strip of
// 4:5 frames (radius 12). With no picks, the headshot alone.
// =============================================================================
function MediaStrip({
  items,
  loading,
  fallbackPhotoUrl,
  name,
  onOpen,
}: {
  items: readonly MediaAssetView[];
  loading: boolean;
  fallbackPhotoUrl: string | null;
  name: string;
  onOpen: (index: number) => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const frame = {
    height: MEDIA_HEIGHT,
    aspectRatio: HEADSHOT_RATIO,
    borderRadius: radius.md,
    overflow: 'hidden' as const,
    backgroundColor: theme.chip,
  };

  if (loading) return <View style={frame} />;

  if (items.length === 0) {
    return (
      <View style={[frame, { alignItems: 'center', justifyContent: 'center' }]}>
        {fallbackPhotoUrl ? (
          <Image
            source={{ uri: fallbackPhotoUrl }}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
            accessibilityLabel={t('applications.producer.headshotA11y', { name })}
          />
        ) : (
          <Avatar name={name} size={96} />
        )}
      </View>
    );
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -space[4] }}
      contentContainerStyle={{ paddingHorizontal: space[4], gap: space[2] }}
    >
      {items.map((media, index) => (
        <Pressable
          key={media.id}
          onPress={() => onOpen(index)}
          accessibilityRole="imagebutton"
          accessibilityLabel={t(
            media.kind === 'VIDEO'
              ? 'applications.attachmentVideoA11y'
              : 'applications.attachmentPhotoA11y',
            { index: index + 1 },
          )}
          style={frame}
        >
          <Image
            source={{ uri: media.thumbUrl ?? media.url }}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
          />
          {media.kind === 'VIDEO' ? (
            <View
              style={{
                position: 'absolute',
                bottom: space[2],
                end: space[2],
                paddingHorizontal: space[2],
                paddingVertical: 2,
                borderRadius: radius.pill,
                backgroundColor: color.scrim.overlay,
              }}
            >
              <Text variant="caption" compact style={{ color: color.onMedia.primary }}>
                {t('applications.attachmentVideoBadge')}
              </Text>
            </View>
          ) : null}
        </Pressable>
      ))}
    </ScrollView>
  );
}

// =============================================================================
// OfferSheet — "Make an offer" (R-15). The modal grammar keeps one big footer
// button here ("Send offer") and Cancel in the sheet header. A fat-finger on
// the bar's primary never fires the offer: this sheet is the confirmation.
// The pay is the role's, shown before sending (QA 2026-11-02).
// =============================================================================
function OfferSheet({
  visible,
  talentName,
  talentPhotoUrl,
  roleLine,
  pay,
  busy,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  talentName: string;
  talentPhotoUrl: string | null;
  roleLine: string | null;
  pay: OfferPay | null;
  busy: boolean;
  onConfirm: (note: string, consents: ConsentItem[] | undefined) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [note, setNote] = useState('');
  // Contract B5: "ON-SET does not handle payments or contracts"; Send waits for it.
  const offerTick = useConsentTicks(CONSENT_TICKS_FOR.offer);

  // Reset the draft whenever the sheet closes (cancel, scrim tap, or a
  // successful confirm) so a stale note or tick never leaks into the next open.
  const [wasVisible, setWasVisible] = useState(visible);
  if (wasVisible !== visible) {
    setWasVisible(visible);
    if (!visible) {
      setNote('');
      offerTick.reset();
    }
  }

  return (
    <FormSheet
      visible={visible}
      title={t('applications.producer.makeOfferCta')}
      onCancel={onCancel}
      scrimLabel={t('common.cancel')}
      locked={busy}
      footer={
        <Button
          label={t('applications.producer.sendOfferCta')}
          variant="primary"
          size="lg"
          fullWidth
          disabled={busy || !offerTick.complete}
          loading={busy}
          accessibilityHint={offerTick.complete ? undefined : t('consents.tickToContinue')}
          onPress={() => onConfirm(note, offerTick.consents())}
        />
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
        <Avatar name={talentName} photoUrl={talentPhotoUrl} size={48} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="headline" numberOfLines={1}>
            {talentName}
          </Text>
          {roleLine ? (
            <Text variant="subhead" tone="secondary" numberOfLines={1} uiDirection>
              {roleLine}
            </Text>
          ) : null}
        </View>
      </View>

      <ListGroup
        footer={t('applications.producer.offerFooter', { name: isolate(talentName) })}
      >
        {pay ? <OfferPayRow pay={pay} /> : null}
      </ListGroup>

      <Input
        label={t('applications.producer.offerNoteLabel')}
        value={note}
        onChangeText={setNote}
        placeholder={t('bookings.noteLabel', {
          defaultValue: 'Optional note (shoot date, pickup info)',
        })}
        multiline
        numberOfLines={3}
      />

      <ConsentTicks ticks={offerTick} disabled={busy} />
    </FormSheet>
  );
}

function OfferPayRow({ pay }: { pay: OfferPay }) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const { label, a11y } = usePayLabel(pay.payStatus, pay.payAmountEgp, lang);
  return (
    <ListRow
      kind="fact"
      title={t('applications.producer.payLabel')}
      value={label}
      accessibilityLabel={a11y}
    />
  );
}

/** A list-group fact whose value can wrap: label above, value below. */
function StackedFact({ label, value }: { label: string; value: string }) {
  return (
    <View
      accessible
      accessibilityLabel={`${label}, ${value}`}
      style={{ paddingHorizontal: space[4], paddingVertical: space[3], gap: 2 }}
    >
      <Text variant="subhead" tone="secondary">
        {label}
      </Text>
      <Text variant="callout">{value}</Text>
    </View>
  );
}

// =============================================================================
// ApplicantPager — previous / next applicant as up and down chevrons in the
// navigation bar (the Mail idiom), so stepping never reads as Back.
// -----------------------------------------------------------------------------
// A producer reviewing a shortlist works through it in order; making them
// back out to the list between every applicant is the difference between
// triaging twenty people and giving up after five. When the queue holds
// fewer than the folder total, Next simply stops at the end of what is
// loaded — the producer goes back and loads more, where that control lives.
// =============================================================================
function ApplicantPager({
  position,
  busy,
  onGo,
}: {
  position: QueuePosition;
  busy: boolean;
  onGo: (applicationId: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center' }}
      accessibilityLabel={t('applications.pager.position', {
        index: position.index,
        count: position.total,
      })}
    >
      <PagerButton
        direction="up"
        disabled={busy || !position.prevId}
        label={t('applications.pager.previous')}
        onPress={() => position.prevId && onGo(position.prevId)}
      />
      <PagerButton
        direction="down"
        disabled={busy || !position.nextId}
        label={t('applications.pager.next')}
        onPress={() => position.nextId && onGo(position.nextId)}
      />
    </View>
  );
}

function PagerButton({
  direction,
  disabled,
  label,
  onPress,
}: {
  direction: 'up' | 'down';
  disabled: boolean;
  label: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={{
        minWidth: MIN_TOUCH_TARGET,
        minHeight: MIN_TOUCH_TARGET,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <PagerChevron
        direction={direction}
        color={disabled ? theme.text.tertiary : theme.text.primary}
      />
    </Pressable>
  );
}

export default withProducerRoute(ProducerApplicationDetailScreen);
