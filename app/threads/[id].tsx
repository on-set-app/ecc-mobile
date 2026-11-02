import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  type TextInputInstance,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';

import {
  Avatar,
  BackLink,
  BookingOfferCard,
  Button,
  Input,
  KeyboardAvoider,
  Stack,
  Surface,
  Tag,
  Text,
  useConfirmSheet,
  useKeyboardVisible,
  useSheetBottomPadding,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { color, MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import { MoreIcon } from '@/src/design/icons/MoreIcon';
import { rangeSeparator } from '@/src/i18n/glyphs';
import { ApiError } from '@/src/lib/api';
import { apiErrorAudienceFor, apiErrorCopy } from '@/src/lib/api-error-copy';
import { isolate } from '@/src/lib/bidi';
import {
  dayBucket,
  formatMessageTime,
  withDaySeparators,
  type ChatListEntry,
} from '@/src/lib/chat-time';
import { ChatQuickBar } from '@/src/screens/messaging/ChatQuickBar';
import { OfferPayLine, type OfferPay } from '@/src/screens/booking/OfferPayLine';
import { TapeRequestSheet } from '@/src/screens/tape/TapeRequestSheet';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import {
  acceptBooking,
  cancelBooking,
  completeBooking,
  declineBooking,
  issueBooking,
} from '@/src/lib/booking-client';
import {
  getThread,
  listThreadMessages,
  markThreadRead,
  sendThreadMessage,
} from '@/src/lib/messaging-client';
import { projectAcceptsCastingActions } from '@/src/lib/applicant-role-context';
import { parseCompleteTooEarly } from '@/src/lib/booking-error-codes';
import { getProject } from '@/src/lib/project-client';
import { AR_INTL_LOCALE } from '@/src/lib/intl-locale';
import { formatShootWindow } from '@/src/lib/shoot-window';
import { cityLabel } from '@/src/lib/location-labels';
import { BookingStatuses } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';
import type {
  MessageView,
  SanitizationReport,
  ThreadContextPreview,
  ThreadDetailView,
} from '@/src/shared/dto/messaging';
import { isLayoutRtl } from '@/src/i18n';
import { useProducerBlock } from '@/src/screens/block/useProducerBlock';

// Which booking mutation is currently in flight — drives the offer card's
// per-button spinner + disabled state. null when idle.
type BookingBusyAction = 'accept' | 'decline' | 'cancel' | 'complete' | null;

// Reason-capture modal mode for the two actions that require a reason.
type ReasonMode = 'decline' | 'cancel' | null;

// =============================================================================
// Thread detail — Sprint 6 chat screen.
// -----------------------------------------------------------------------------
// FlatList with `inverted` for natural chat scrolling: newest message at
// the bottom, older messages above. Cursor-pagination for scroll-up
// loading. While the screen is open we poll every 8 sec for new
// messages. Mark-as-read fires on focus + when new messages land while
// the user is looking at them.
//
// Sender's bubbles: end-aligned (right in LTR, left in RTL), accent fill.
// Counterparty bubbles: start-aligned, neutral surface. SYSTEM messages:
// centered pill. "Mine" is decided by message.fromId === the session
// user's id — never by comparing display names. Every bubble carries its
// clock time; a separator marks each local calendar day.
//
// Sanitization footnote: when a sent message returns a sanitization
// report, render a one-line caption below that bubble explaining what
// was redacted. Only the sender sees the footnote.
// =============================================================================

const POLL_INTERVAL_MS = 8_000;
const MESSAGE_PAGE_SIZE = 50;

/** 403 on send: one side blocked the other, so the thread is closed. */
const THREAD_BLOCKED_CODE = 'THREAD_BLOCKED';
/** Delay before the second reload after an unblock (see useProducerBlock). */
const UNBLOCK_REOPEN_REFRESH_MS = 1200;

type ThreadLoad =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; thread: ThreadDetailView };

interface MessageItem extends MessageView {
  // Local-only override for sanitization feedback. Server response
  // travels with the message via SendMessageResult and is held here
  // for the lifetime of the screen so the sender sees their footnote.
  _localSanitization?: SanitizationReport;
}

function ThreadDetailScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [threadLoad, setThreadLoad] = useState<ThreadLoad>({ status: 'loading' });
  // Talent-only: block the producer on the other side. Needs the producer's
  // profile id on the thread (optional until the server sends it).
  const blockableProducerId =
    threadLoad.status === 'ready' && threadLoad.thread.counterparty.role === 'PRODUCER'
      ? threadLoad.thread.counterparty.profileId
      : undefined;
  // N-3: a block closes the conversation and an unblock reopens it on the
  // server. Lock the composer the moment the block lands, then reload so
  // the lock bar (or the reopened thread) carries the server's state.
  // The server reopens threads just after it answers the unblock, so a
  // second reload a moment later picks up the reopened state.
  const loadInitialRef = useRef<() => Promise<void>>(async () => undefined);
  const reopenRefreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (reopenRefreshTimer.current) clearTimeout(reopenRefreshTimer.current);
    },
    [],
  );
  const producerBlock = useProducerBlock(blockableProducerId, blockableProducerId !== undefined, {
    onChange: (nowBlocked) => {
      if (nowBlocked) {
        setThreadLoad((prev) =>
          prev.status === 'ready'
            ? { ...prev, thread: { ...prev.thread, state: 'CLOSED' as const } }
            : prev,
        );
      }
      void loadInitialRef.current();
      if (!nowBlocked) {
        if (reopenRefreshTimer.current) clearTimeout(reopenRefreshTimer.current);
        reopenRefreshTimer.current = setTimeout(
          () => void loadInitialRef.current(),
          UNBLOCK_REOPEN_REFRESH_MS,
        );
      }
    },
  });
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [olderCursor, setOlderCursor] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  // Inline booking-action state: which mutation is in flight, and whether
  // the reason-capture modal is open (decline/cancel both need a reason).
  const [busyAction, setBusyAction] = useState<BookingBusyAction>(null);
  const [reasonMode, setReasonMode] = useState<ReasonMode>(null);
  // Producer "send booking offer" sheet.
  const [offerSheetOpen, setOfferSheetOpen] = useState(false);
  const [sendingOffer, setSendingOffer] = useState(false);
  // Producer "Ask for a self-tape" quick action opens the request sheet in
  // place (production round 1) instead of bouncing to the applicant screen.
  const [tapeSheetOpen, setTapeSheetOpen] = useState(false);
  // The signed-in user's id — the ONLY reliable "is this bubble mine" test.
  // MessageView.fromId is the sender's user id (null for SYSTEM).
  const session = useSession();
  const myUserId = session.status === 'signed-in' ? session.pair.user.id : null;
  // Producers read the 409 codes in their own words (offers, blocks).
  const errorAudience = apiErrorAudienceFor(
    session.status === 'signed-in' ? session.pair.user.role : undefined,
  );
  // While typing, the quick bar + policy caption fold away so the message
  // list keeps its height on small phones.
  const keyboardVisible = useKeyboardVisible();
  const entries = useMemo(() => withDaySeparators(messages), [messages]);
  const composerRef = useRef<TextInputInstance>(null);
  const knownIds = useRef<Set<string>>(new Set());
  // Header hairline trigger. Driven by the FlatList's scroll handler and
  // consumed by ThreadHeader to fade in a hairline once the user has
  // scrolled away from the newest bubble.
  const scrollY = useSharedValue(0);
  const onScrollAnim = useAnimatedScrollHandler({
    onScroll: (event) => {
      'worklet';
      scrollY.value = event.contentOffset.y;
    },
  });
  // Sprint 6 polish: only animate bubbles that arrive AFTER first paint —
  // not the entire history when the screen mounts. We seed this set with
  // the initial fetch and check membership in the renderItem callback.
  const initialIdsRef = useRef<Set<string>>(new Set());

  // ---------------------------------------------------------------------------
  // Initial load + poll
  // ---------------------------------------------------------------------------

  const loadInitial = useCallback(async () => {
    if (!id) return;
    try {
      const [thread, msgs] = await Promise.all([
        getThread(id),
        listThreadMessages(id, { limit: MESSAGE_PAGE_SIZE }),
      ]);
      setThreadLoad({ status: 'ready', thread });
      setMessages(msgs.items);
      setOlderCursor(msgs.nextCursor);
      knownIds.current = new Set(msgs.items.map((m) => m.id));
      // Snapshot the ids that exist at first paint so they render
      // without arrival animation. Anything added later (poll +
      // own-send) animates in.
      initialIdsRef.current = new Set(msgs.items.map((m) => m.id));
      // Mark caller's side read on entry (best-effort; ignore errors)
      void markThreadRead(id).catch(() => undefined);
    } catch (err) {
      const message =
        apiErrorCopy(err, t, { fallbackKey: 'messaging.errors.loadThread', audience: errorAudience });
      setThreadLoad({ status: 'error', message });
    }
  }, [errorAudience, id, t]);
  useEffect(() => {
    loadInitialRef.current = loadInitial;
  }, [loadInitial]);

  const pollNewMessages = useCallback(async () => {
    if (!id) return;
    try {
      const result = await listThreadMessages(id, { limit: 20 });
      // Merge any messages we don't already know about. listThreadMessages
      // returns newest-first, so we prepend new entries (FlatList is
      // inverted so prepend = visually-bottom new bubble).
      const fresh: MessageItem[] = [];
      for (const m of result.items) {
        if (!knownIds.current.has(m.id)) {
          fresh.push(m);
          knownIds.current.add(m.id);
        }
      }
      if (fresh.length > 0) {
        setMessages((prev) => [...fresh, ...prev]);
        // Also re-mark read since the user is actively viewing
        void markThreadRead(id).catch(() => undefined);
        // A booking lifecycle narration means the thread's embedded
        // booking changed (issued / accepted / declined / …). Refetch the
        // thread so the interactive offer card appears or updates live —
        // without this, a freshly-issued offer renders as a plain SYSTEM
        // bubble until the screen is reopened. Guarded to booking events
        // only, so ordinary chat polling stays a single request.
        if (
          fresh.some(
            (m) =>
              m.kind === 'SYSTEM' && m.systemEventType?.startsWith('booking.'),
          )
        ) {
          const thread = await getThread(id);
          setThreadLoad({ status: 'ready', thread });
        }
      }
    } catch {
      // Silent — polling failures are not user-facing
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void loadInitial();
    }, [loadInitial]),
  );

  useEffect(() => {
    if (threadLoad.status !== 'ready') return;
    const interval = setInterval(() => void pollNewMessages(), POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [threadLoad.status, pollNewMessages]);

  // ---------------------------------------------------------------------------
  // Older-message pagination — triggered when the user scrolls to the
  // top (visually = scrolling up in the inverted list, which onEndReached
  // handles naturally).
  // ---------------------------------------------------------------------------

  const loadOlder = useCallback(async () => {
    if (!id || !olderCursor || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const result = await listThreadMessages(id, {
        cursor: olderCursor,
        limit: MESSAGE_PAGE_SIZE,
      });
      const novel = result.items.filter((m) => !knownIds.current.has(m.id));
      novel.forEach((m) => knownIds.current.add(m.id));
      setMessages((prev) => [...prev, ...novel]);
      setOlderCursor(result.nextCursor);
    } catch {
      // Silent — user can pull to refresh / re-trigger
    } finally {
      setLoadingOlder(false);
    }
  }, [id, olderCursor, loadingOlder]);

  // ---------------------------------------------------------------------------
  // Send
  // ---------------------------------------------------------------------------

  const onSend = useCallback(async () => {
    if (!id || sending) return;
    const trimmed = body.trim();
    if (trimmed.length === 0) return;
    setSending(true);
    try {
      const result = await sendThreadMessage(id, { body: trimmed });
      const newMsg: MessageItem = {
        ...result.message,
        _localSanitization: result.sanitization ?? undefined,
      };
      setMessages((prev) => [newMsg, ...prev]);
      knownIds.current.add(newMsg.id);
      setBody('');
      // QA 2026-11-02: a redacted send raises no toast. The note under the
      // newest redacted bubble says it once; toast + footnote + footer used
      // to state the same rule three times at once.
    } catch (err) {
      // A block between the two sides closes the conversation: show it the
      // way a closed thread reads rather than as a failed send, then reload
      // so the lock bar carries the server's reason.
      if (err instanceof ApiError && err.code === THREAD_BLOCKED_CODE) {
        setThreadLoad((prev) =>
          prev.status === 'ready'
            ? { ...prev, thread: { ...prev.thread, state: 'CLOSED' as const } }
            : prev,
        );
        void loadInitial();
      }
      // MESSAGE_ONLY_CONTACT keeps the typed text so it can be reworded.
      toast.showServerError(
        apiErrorCopy(err, t, { fallbackKey: 'messaging.errors.sendFailed', audience: errorAudience }),
      );
    } finally {
      setSending(false);
    }
  }, [body, errorAudience, id, loadInitial, sending, t, toast]);

  // Producer side: whether the project has CLOSED, so a tape ask is not
  // offered on a call that has finished casting. Best-effort; the server
  // refuses either way.
  const projectIdForGate =
    threadLoad.status === 'ready' &&
    threadLoad.thread.counterparty.role === 'TALENT'
      ? threadLoad.thread.context.projectId
      : null;
  const [castingClosed, setCastingClosed] = useState(false);
  // The role's pay, shown on the send-offer sheet (the booking snapshots it).
  const [offerPay, setOfferPay] = useState<OfferPay | null>(null);
  const roleIdForPay =
    threadLoad.status === 'ready' ? threadLoad.thread.context.roleId : null;
  useEffect(() => {
    if (!projectIdForGate) return;
    let cancelled = false;
    void getProject(projectIdForGate)
      .then((project) => {
        if (cancelled) return;
        setCastingClosed(!projectAcceptsCastingActions(project));
        const role = project.roles.find((r) => r.id === roleIdForPay);
        setOfferPay(role ? { payStatus: role.payStatus, payAmountEgp: role.payAmountEgp } : null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [projectIdForGate, roleIdForPay]);

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  if (threadLoad.status === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </View>
    );
  }

  if (threadLoad.status === 'error') {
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
          <Stack gap={3} style={{ alignItems: 'center' }}>
            <Text variant="h3" tone="primary" align="center">
              {threadLoad.message}
            </Text>
            <Button
              label={t('common.back')}
              variant="secondary"
              size="md"
              onPress={() => safeBack(router, '/(tabs)/messages')}
            />
          </Stack>
        </View>
      </View>
    );
  }

  const { thread } = threadLoad;
  const isMine = (m: MessageView) =>
    m.kind === 'USER' && myUserId !== null && m.fromId === myUserId;

  // The viewer is whichever side the counterparty is NOT.
  const viewerRole: 'TALENT' | 'PRODUCER' =
    thread.counterparty.role === 'PRODUCER' ? 'TALENT' : 'PRODUCER';

  // ON-SET Phase 9 — inputs to the quick bar, both read off messages we
  // already have rather than a new request.
  //
  // "Has the viewer written anything" is what retires the canned openers —
  // the same fromId test MessageBubble uses to decide alignment.
  const viewerHasSpoken = messages.some(isMine);
  // A tape request is outstanding when the last tape narration in the
  // thread is the ask itself. Submitted / declined / cancelled all close it.
  const hasOpenTapeRequest =
    [...messages]
      .reverse()
      .find((m) => m.systemEventType?.startsWith('tape_request.'))
      ?.systemEventType === 'tape_request.created';
  // ON-SET Phase 2: archived threads are read-only — the composer gives
  // way to a single lock bar. `conversationStatus` is the canonical
  // signal; state/closedAt keep pre-Phase-2 closed threads locked too
  // (one bar, one copy — never both).
  const isArchived =
    producerBlock.blocked ||
    thread.conversationStatus === 'ARCHIVED' ||
    thread.state === 'CLOSED' ||
    thread.closedAt != null;
  // The only booking ever rendered as an interactive card is the one the
  // backend embedded in the thread payload — no per-message fetch.
  const liveBookingId = thread.booking?.id ?? null;
  // The redaction note renders under the newest redacted message the viewer
  // sent, and only there; the footer stays quiet while it is on screen.
  const newestRedactedMineId =
    messages.find(
      (m) =>
        isMine(m) &&
        ((m._localSanitization?.detected.length ?? 0) > 0 || m.flagged),
    )?.id ?? null;

  // Shared runner for the four booking mutations: guard, flag busy, call
  // the API, refetch the thread + messages on success (re-embeds the
  // updated booking and pulls the freshly-narrated SYSTEM message), and
  // surface a toast on failure.
  const runBookingAction = async (
    action: Exclude<BookingBusyAction, null>,
    fn: (bookingId: string) => Promise<unknown>,
    errorKey: string,
  ) => {
    if (!liveBookingId || busyAction) return;
    setBusyAction(action);
    try {
      await fn(liveBookingId);
      setReasonMode(null);
      await loadInitial();
    } catch (err) {
      // The early-complete refusal is a BOOKING_INVALID_TRANSITION like any
      // other; only `params.shootEnd` tells it apart, and only that turns it
      // into something the producer can act on.
      const tooEarly = parseCompleteTooEarly(err);
      if (tooEarly) {
        toast.showError(
          t('bookings.errors.completeTooEarly', {
            date: new Date(tooEarly).toLocaleDateString(
              lang === 'ar' ? AR_INTL_LOCALE : 'en-GB',
              { day: 'numeric', month: 'short', year: 'numeric' },
            ),
          }),
        );
      } else {
        toast.showServerError(
          apiErrorCopy(err, t, { fallbackKey: errorKey }),
        );
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleAccept = () =>
    runBookingAction(
      'accept',
      (bookingId) => acceptBooking(bookingId),
      'bookings.errors.acceptFailed',
    );
  // Q1 (P-34): the same confirm + same "you can do this after <date>" as the
  // booking detail screen. Completing from the chat card was the faster of
  // the two mis-taps, and it unlocks ratings and paid-on-time either way.
  const handleComplete = () =>
    confirmSheet.show({
      title: t('bookings.completeConfirm.title'),
      message: t('bookings.completeConfirm.message'),
      actions: [
        {
          label: t('bookings.completeConfirm.cta'),
          variant: 'primary',
          onPress: () =>
            void runBookingAction(
              'complete',
              (bookingId) => completeBooking(bookingId),
              'bookings.errors.completeFailed',
            ),
        },
      ],
      cancelLabel: t('common.cancel'),
    });
  const handleDeclineConfirm = (reason: string) =>
    runBookingAction(
      'decline',
      (bookingId) => declineBooking(bookingId, { reason: reason.trim() || undefined }),
      'bookings.errors.declineFailed',
    );
  const handleCancelConfirm = (reason: string) =>
    runBookingAction(
      'cancel',
      (bookingId) => cancelBooking(bookingId, { reason: reason.trim() || undefined }),
      'bookings.errors.cancelFailed',
    );
  // "Request changes" is a lightweight nudge — prefill the composer with a
  // lead-in and focus it so the producer/talent can type what they want
  // adjusted. No structured counter-offer (by design).
  const handleRequestChanges = () => {
    setBody(t('offerCard.requestChangesPrefill'));
    composerRef.current?.focus();
  };

  // Q1 (P-37): redaction lifts with the booking, so the footer has to know.
  // ACCEPTED and COMPLETED are both "this shoot is really happening"; ISSUED
  // is still an offer nobody has taken.
  const contactSharingOpen =
    thread.booking != null &&
    (thread.booking.status === BookingStatuses.ACCEPTED ||
      thread.booking.status === BookingStatuses.COMPLETED);

  // The producer may send (or re-send) a booking offer while the
  // application is shortlisted and there is no live offer — i.e. no
  // booking yet, or the last one was declined/cancelled (the backend
  // reverts the application to SHORTLISTED in exactly those cases).
  const canSendOffer =
    viewerRole === 'PRODUCER' &&
    thread.applicationStatus === 'SHORTLISTED' &&
    (thread.booking == null ||
      thread.booking.status === 'DECLINED' ||
      thread.booking.status === 'CANCELLED');

  // Tapping the header name/avatar opens the other side's context: the
  // producer gets the applicant (profile, tapes, actions); the talent gets
  // the role they applied to.
  const openThreadMenu = () => {
    confirmSheet.show({
      title: t('block.menuTitle'),
      cancelLabel: t('common.cancel'),
      actions: [
        {
          label: producerBlock.blocked ? t('block.unblockCta') : t('block.blockCta'),
          variant: 'destructive',
          onPress: () => producerBlock.requestToggle(thread.counterparty.displayName),
        },
      ],
    });
  };

  const openCounterparty = () => {
    if (viewerRole === 'PRODUCER') {
      router.push({
        pathname: '/applications/[id]',
        params: { id: thread.context.applicationId },
      } as never);
    } else {
      router.push({
        pathname: '/roles/[id]',
        params: { id: thread.context.roleId },
      } as never);
    }
  };

  const handleSendOffer = async (note: string) => {
    if (sendingOffer) return;
    setSendingOffer(true);
    try {
      await issueBooking(thread.context.applicationId, {
        note: note.trim() || undefined,
      });
      setOfferSheetOpen(false);
      await loadInitial();
    } catch (err) {
      toast.showServerError(
        apiErrorCopy(err, t, { fallbackKey: 'offerCard.sendOfferFailed', audience: errorAudience }),
      );
    } finally {
      setSendingOffer(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
      <ThreadHeader
        thread={thread}
        lang={lang}
        viewerRole={viewerRole}
        onBack={() => safeBack(router, '/(tabs)/messages')}
        onOpenCounterparty={openCounterparty}
        onOpenMenu={blockableProducerId ? openThreadMenu : undefined}
        scrollY={scrollY}
      />

      <ThreadContextStrip context={thread.context} lang={lang} />

      {/* One keyboard strategy for both platforms — see KeyboardAvoider.
          The offset is measured, not guessed; the SafeAreaView's bottom
          inset sits under the keyboard while it is open, so there is no
          double gap above the composer. */}
      <KeyboardAvoider>
        <Animated.FlatList
          data={entries}
          inverted
          keyExtractor={(entry: ChatListEntry<MessageItem>) => entry.key}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          renderItem={({ item: entry }: { item: ChatListEntry<MessageItem> }) => {
            if (entry.type === 'day') {
              return <DaySeparator iso={entry.iso} lang={lang} />;
            }
            const item = entry.message;
            // The issued-booking narration for the CURRENTLY-embedded
            // booking renders as an interactive offer card. Older or
            // superseded booking narrations fall through to the normal
            // SYSTEM bubble — only thread.booking is ever a live card.
            const isLiveOffer =
              item.kind === 'SYSTEM' &&
              item.systemEventType === 'booking.issued' &&
              item.bookingId != null &&
              thread.booking != null &&
              item.bookingId === thread.booking.id;
            if (isLiveOffer && thread.booking) {
              return (
                <View style={{ marginVertical: space[3] }}>
                  <BookingOfferCard
                    booking={thread.booking}
                    viewerRole={viewerRole}
                    actionable
                    busyAction={busyAction}
                    onAccept={handleAccept}
                    onDecline={() => setReasonMode('decline')}
                    onRequestChanges={handleRequestChanges}
                    onCancel={() => setReasonMode('cancel')}
                    onComplete={handleComplete}
                  />
                </View>
              );
            }
            return (
              <MessageBubble
                message={item}
                isMine={isMine(item)}
                showRedactionNote={item.id === newestRedactedMineId}
                theme={theme}
                lang={lang}
                animateOnMount={!initialIdsRef.current.has(item.id)}
              />
            );
          }}
          contentContainerStyle={{
            paddingHorizontal: space[5],
            paddingTop: space[3],
            paddingBottom: space[3],
            // Let the empty state fill + center within the viewport.
            ...(messages.length === 0 ? { flexGrow: 1 } : null),
          }}
          onScroll={onScrollAnim}
          scrollEventThrottle={16}
          onEndReached={loadOlder}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={
            // Inverted lists render their empty component upside down —
            // the scaleY flip un-mirrors it.
            <View
              style={{
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: space[6],
                paddingVertical: space[8],
                transform: [{ scaleY: -1 }],
              }}
            >
              <Stack gap={2} style={{ alignItems: 'center' }}>
                <Text variant="body" tone="tertiary" align="center">
                  {t('messaging.emptyThread', {
                    defaultValue:
                      'No messages yet. Say hello and get the conversation going.',
                  })}
                </Text>
                <Text variant="bodySm" tone="tertiary" align="center">
                  {viewerRole === 'PRODUCER'
                    ? t('messaging.emptyThreadHintProducer')
                    : t('messaging.emptyThreadHintTalent')}
                </Text>
              </Stack>
            </View>
          }
          ListFooterComponent={
            loadingOlder ? (
              <View style={{ paddingVertical: space[3] }}>
                <ActivityIndicator color={theme.accent} />
              </View>
            ) : undefined
          }
        />

        {/* ON-SET Phase 9 — openers for whoever is waiting, shortcuts for
            whoever can act. A quick reply FILLS the composer; it never
            sends, so the sender reads their own words first. */}
        {!isArchived && !keyboardVisible ? (
          <ChatQuickBar
            replyContext={{
              viewerRole,
              conversationStatus: thread.conversationStatus,
              viewerHasSpoken: viewerHasSpoken,
            }}
            actionContext={{
              viewerRole,
              conversationStatus: thread.conversationStatus,
              canSendOffer,
              hasOpenTapeRequest: hasOpenTapeRequest,
              castingClosed,
            }}
            onPickReply={(text) => {
              setBody(text);
              composerRef.current?.focus();
            }}
            onPickAction={(key) => {
              if (key === 'sendOffer') {
                setOfferSheetOpen(true);
                return;
              }
              // Same sheet as the applicant screen, same per-application
              // draft — so a brief started in either place is waiting in
              // the other.
              setTapeSheetOpen(true);
            }}
          />
        ) : null}

        {isArchived ? (
          <ArchivedLockBar />
        ) : (
          <Composer
            value={body}
            onChange={setBody}
            onSend={onSend}
            sending={sending}
            disabled={false}
            inputRef={composerRef}
            placeholder={t('messaging.composerPlaceholder', {
              defaultValue: 'Type a message…',
            })}
          />
        )}

        {/* Persistent, upfront framing of the contact-masking policy — the
            same sentence the toast and the inline note use, so the thread
            states the rule once.

            Q1 (P-37): it used to promise that "contact details are shared
            automatically once a booking is confirmed", and still said so
            after the booking WAS confirmed. Nothing is shared automatically;
            the two of them have to type. Once the booking is accepted the
            footer says the masking has lifted instead. */}
        {!isArchived && !keyboardVisible && (contactSharingOpen || !newestRedactedMineId) ? (
          <View style={{ paddingHorizontal: space[5], paddingBottom: space[2] }}>
            <Text variant="caption" tone="tertiary" align="center">
              {contactSharingOpen
                ? t('messaging.contactSharingOpen')
                : t('messaging.contactRedactionRule')}
            </Text>
          </View>
        ) : null}
      </KeyboardAvoider>

      <BookingReasonSheet
        mode={reasonMode}
        busy={busyAction === 'decline' || busyAction === 'cancel'}
        onClose={() => setReasonMode(null)}
        onConfirm={(reason) =>
          reasonMode === 'decline'
            ? handleDeclineConfirm(reason)
            : handleCancelConfirm(reason)
        }
      />

      <SendOfferSheet
        visible={offerSheetOpen}
        busy={sendingOffer}
        roleTitle={thread.context.roleTitle}
        projectTitle={thread.context.projectTitle}
        pay={offerPay}
        onClose={() => setOfferSheetOpen(false)}
        onConfirm={handleSendOffer}
      />

      {viewerRole === 'PRODUCER' ? (
        <TapeRequestSheet
          visible={tapeSheetOpen}
          applicationId={thread.context.applicationId}
          talentName={thread.counterparty.displayName}
          roleId={thread.context.roleId}
          onClose={() => setTapeSheetOpen(false)}
          // The tape_request.created narration arrives on the next poll and
          // retires the chip; pull it now so the thread updates at once.
          onCreated={() => void pollNewMessages()}
          onAlreadyExists={() => void pollNewMessages()}
        />
      ) : null}
      </SafeAreaView>
    </View>
  );
}

// =============================================================================
// ThreadHeader — back button + counterparty + role/project context
// =============================================================================
function ThreadHeader({
  thread,
  lang,
  viewerRole,
  onBack,
  onOpenCounterparty,
  onOpenMenu,
  scrollY,
}: {
  thread: ThreadDetailView;
  lang: 'en' | 'ar';
  viewerRole: 'TALENT' | 'PRODUCER';
  onBack: () => void;
  onOpenCounterparty: () => void;
  /** Overflow menu (talent: Block/Unblock). Hidden when undefined. */
  onOpenMenu?: () => void;
  scrollY: ReturnType<typeof useSharedValue<number>>;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  // Hairline fades in over the first 24pt of scroll. Inverted FlatList:
  // positive contentOffset.y = scrolled up away from the newest bubble.
  const lineStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, 24], [0, 1], 'clamp'),
  }));
  // Uppercase + tracking is a Latin small-caps idiom; letterSpacing breaks
  // Arabic letter joining, so Arabic keeps the role title as typed.
  const roleTitle =
    lang === 'ar' ? thread.context.roleTitle : thread.context.roleTitle.toUpperCase();
  const name = thread.counterparty.displayName;

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        paddingHorizontal: space[5],
        paddingTop: space[2],
        paddingBottom: space[3],
        // Solid canvas: bubbles scrolling under the header must not show
        // through it.
        backgroundColor: theme.bg,
        zIndex: 1,
      }}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            start: 0,
            end: 0,
            bottom: 0,
            height: StyleSheet.hairlineWidth,
            backgroundColor: theme.border,
          },
          lineStyle,
        ]}
      />
      <BackLink onPress={onBack} />
      <Pressable
        onPress={onOpenCounterparty}
        accessibilityRole="button"
        accessibilityLabel={
          viewerRole === 'PRODUCER'
            ? t('messaging.openApplicantA11y', { name: isolate(name) })
            : t('messaging.openRoleA11y', { role: isolate(thread.context.roleTitle) })
        }
        style={({ pressed }) => ({
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[3],
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Avatar photoUrl={thread.counterparty.avatarUrl} name={name} size={40} />
        <View style={{ flex: 1 }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: space[2],
            }}
          >
            <Text
              variant="label"
              tone="primary"
              weight="600"
              numberOfLines={1}
              style={{ flexShrink: 1 }}
            >
              {isolate(name)}
            </Text>
            {thread.counterparty.verified ? (
              <Tag
                label={t('explore.verified', { defaultValue: 'Verified' })}
                tone="success"
                size="sm"
              />
            ) : null}
          </View>
          <Text
            variant="caption"
            tone="tertiary"
            weight="600"
            numberOfLines={1}
            style={lang === 'ar' ? undefined : { letterSpacing: 0.6 }}
          >
            {`${isolate(roleTitle)} · ${isolate(thread.context.projectTitle)}`}
          </Text>
        </View>
      </Pressable>
      {onOpenMenu ? (
        <Pressable
          onPress={onOpenMenu}
          accessibilityRole="button"
          accessibilityLabel={t('block.moreA11y')}
          style={{
            minWidth: MIN_TOUCH_TARGET,
            minHeight: MIN_TOUCH_TARGET,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <MoreIcon color={theme.text.secondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

// =============================================================================
// ThreadContextStrip — ON-SET Phase 2 shoot logistics under the header.
// -----------------------------------------------------------------------------
// Quiet chip pill with the project's shoot window + city, when known.
// Hidden entirely when the backend has neither (or on pre-Phase-2 cached
// payloads that predate the fields).
// =============================================================================

function ThreadContextStrip({
  context,
  lang,
}: {
  context: ThreadContextPreview;
  lang: 'en' | 'ar';
}) {
  const { t } = useTranslation();
  const theme = useTheme(lang);
  // `?? null` tolerates cached payloads that predate the Phase-2 fields.
  // formatShootWindow pins days to UTC and reads DAYS shoots as their listed
  // days, never as one continuous range.
  const dates = formatShootWindow(
    {
      shootMode: context.shootMode ?? null,
      shootDays: context.shootDays ?? null,
      shootStart: context.shootStart ?? null,
      shootEnd: context.shootEnd ?? null,
    },
    lang,
    {
      year: 'always',
      separator: rangeSeparator(lang),
      daysCount: (count) => t('roles.shootDaysCount', { count }),
    },
  );
  // N-10: the stored city is the English taxonomy key; show it in the
  // reader's language (cityLabel falls back to the governorate name).
  const rawCity = context.projectCity?.trim() || null;
  const city = rawCity ? cityLabel(rawCity, lang) : null;
  if (!dates && !city) return null;
  const parts = [
    dates
      ? t('messaging.shootDates', { defaultValue: 'Shoot {{dates}}', dates })
      : null,
    city,
  ].filter((part): part is string => part != null);
  return (
    <View style={{ paddingHorizontal: space[5], paddingBottom: space[2] }}>
      <View
        style={{
          alignSelf: 'flex-start',
          backgroundColor: theme.chip,
          borderRadius: radius.pill,
          paddingVertical: space[1],
          paddingHorizontal: space[3],
        }}
      >
        <Text variant="caption" tone="secondary" weight="600" compact>
          {parts.join(' · ')}
        </Text>
      </View>
    </View>
  );
}

// =============================================================================
// MessageBubble — single bubble. Outgoing = solid accent + asymmetric corner
// (iMessage-style tail-corner clipped to radius.xs); incoming = solid surface
// + mirrored asymmetric corner; SYSTEM = quiet chip pill + slim accent
// underline.
//
// New bubbles slide in from below + fade up over 280ms via Reanimated.
// Initial-render bubbles skip the animation (tracked by `animateOnMount`).
// =============================================================================

// Punchier arrival — opacity tweens fast (180ms) so the bubble appears
// quickly, while a spring drives translateY + scale so it lands with a
// bit of bounce instead of a flat slide. Damping/stiffness picked for
// "snappy but not jiggly" — visible spring but settles in <300ms.
const BUBBLE_OPACITY_DURATION = 180;
const SPRING_CONFIG = {
  damping: 14,
  stiffness: 220,
  mass: 0.5,
  overshootClamping: false,
} as const;

function MessageBubble({
  message,
  isMine,
  showRedactionNote,
  theme,
  lang,
  animateOnMount,
}: {
  message: MessageItem;
  isMine: boolean;
  showRedactionNote: boolean;
  theme: ReturnType<typeof useTheme>;
  lang: 'en' | 'ar';
  animateOnMount: boolean;
}) {
  const { t } = useTranslation();
  // Reanimated arrival: only animate if this bubble was added after first
  // paint. Prevents the entire chat history from "raining in" on screen
  // mount, which would feel chaotic on long threads.
  const progress = useSharedValue(animateOnMount ? 0 : 1);
  const spring = useSharedValue(animateOnMount ? 0 : 1);
  useEffect(() => {
    if (animateOnMount) {
      progress.value = withTiming(1, {
        duration: BUBBLE_OPACITY_DURATION,
        easing: Easing.out(Easing.cubic),
      });
      spring.value = withSpring(1, SPRING_CONFIG);
    }
  }, [animateOnMount, progress, spring]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [
      // Slide up from below + scale from 0.92 → 1. Both driven by the
      // spring so they land together with the same bounce.
      { translateY: (1 - spring.value) * 14 },
      { scale: 0.92 + spring.value * 0.08 },
    ],
  }));

  const time = formatMessageTime(message.createdAt, lang);

  if (message.kind === 'SYSTEM') {
    // ON-SET Phase 2: the contact-reveal narration (booking accepted →
    // phone numbers unlock) gets a phone glyph so the moment reads at a
    // glance. Other system events keep the plain pill.
    const isContactReveal = message.systemEventType === 'contact.revealed';
    // ON-SET Phase 9 — tape narration gets its own mark so a producer
    // scrolling back can find the ask without reading every pill.
    const isTape = message.systemEventType?.startsWith('tape_request.') === true;
    return (
      <Animated.View
        style={[
          {
            alignItems: 'center',
            marginVertical: space[3],
          },
          animatedStyle,
        ]}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            backgroundColor: theme.chip,
            borderRadius: radius.pill,
            paddingVertical: space[2],
            paddingHorizontal: space[4],
            maxWidth: '88%',
          }}
        >
          {isContactReveal ? (
            <PhoneGlyph color={theme.successInk} size={12} />
          ) : null}
          {isTape ? <TapeGlyph color={theme.accent} size={12} /> : null}
          {/* Not `compact`: a collapsed line box clips Arabic marks and
              descenders, and long narrations must be free to wrap. */}
          <Text
            variant="caption"
            tone="tertiary"
            weight="500"
            align="center"
            style={{ flexShrink: 1 }}
          >
            {message.body}
          </Text>
        </View>
        {/* Slim accent underline reinforces "platform event" without italic */}
        <View
          style={{
            width: 28,
            height: 1,
            backgroundColor: theme.accent,
            opacity: 0.4,
            marginTop: 6,
            borderRadius: 0.5,
          }}
        />
        {time ? (
          <Text variant="caption" tone="tertiary" style={{ marginTop: 4 }}>
            {time}
          </Text>
        ) : null}
      </Animated.View>
    );
  }

  // Asymmetric corners — the "tail" corner clips to radius.xs to give the
  // bubble personality and direction. Logical start/end corners follow the
  // layout direction (I18nManager), so the tail sits on the talker's side
  // in both LTR and RTL without a language check.
  const tightCornerStyle = isMine
    ? { borderBottomEndRadius: radius.xs }
    : { borderBottomStartRadius: radius.xs };

  return (
    <Animated.View
      style={[
        {
          alignItems: isMine ? 'flex-end' : 'flex-start',
          marginVertical: space[1],
        },
        animatedStyle,
      ]}
    >
      <View
        style={[
          {
            maxWidth: '76%',
            backgroundColor: isMine ? theme.accent : theme.surface,
            borderRadius: radius.lg,
            paddingHorizontal: space[4],
            paddingVertical: space[3],
            borderWidth: isMine ? 0 : StyleSheet.hairlineWidth,
            borderColor: theme.border,
            // Soft drop shadow on outgoing only — gives the accent weight
            ...(isMine
              ? {
                  shadowColor: '#000',
                  shadowOpacity: 0.18,
                  shadowRadius: 8,
                  shadowOffset: { width: 0, height: 2 },
                  elevation: 3,
                }
              : null),
          },
          tightCornerStyle,
        ]}
      >
        <Text
          variant="body"
          tone={isMine ? 'onAccent' : 'primary'}
          style={{ flexShrink: 1 }}
        >
          {message.body}
        </Text>
      </View>
      {time ? (
        <Text
          variant="caption"
          tone="tertiary"
          style={{ marginTop: 2, paddingHorizontal: space[1] }}
        >
          {time}
        </Text>
      ) : null}
      {/* Sanitization feedback. Only ever shown to the SENDER: pointing the
          recipient at the gap just draws attention to it. A fresh send knows
          which kinds were removed and a reloaded one does not — Q1 (P-31,
          T-23) drops that distinction along with the two extra wordings.
          Naming "phone number, email" told the sender what they could see
          for themselves, and bought a second sentence that disagreed with
          the footer. */}
      {showRedactionNote ? (
        <SanitizationNote>
          {t('messaging.contactRedactionRule')}
        </SanitizationNote>
      ) : null}
    </Animated.View>
  );
}

// =============================================================================
// DaySeparator — "Today" / "Yesterday" / weekday / date between days.
// =============================================================================

function DaySeparator({ iso, lang }: { iso: string; lang: 'en' | 'ar' }) {
  const { t } = useTranslation();
  const bucket = dayBucket(iso, lang);
  const label =
    bucket.kind === 'today'
      ? t('messaging.today')
      : bucket.kind === 'yesterday'
      ? t('messaging.yesterday')
      : bucket.text;
  if (!label) return null;
  return (
    <View style={{ alignItems: 'center', marginVertical: space[3] }}>
      <Text variant="caption" tone="tertiary" weight="600">
        {label}
      </Text>
    </View>
  );
}

// =============================================================================
// ArchivedLockBar — ON-SET Phase 2 read-only state.
// -----------------------------------------------------------------------------
// Replaces the composer entirely when the conversation is archived (or a
// pre-Phase-2 thread is closed). Chip-filled bar, small lock glyph, one
// line of copy — no input affordance to mislead the user.
// =============================================================================

function ArchivedLockBar() {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View
      style={{
        paddingHorizontal: space[4],
        paddingTop: space[2],
        paddingBottom: space[3],
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: space[2],
          backgroundColor: theme.chip,
          borderRadius: radius.xl,
          paddingVertical: space[3],
          paddingHorizontal: space[4],
        }}
      >
        <LockGlyph color={theme.text.tertiary} size={14} />
        <Text variant="bodySm" tone="tertiary" weight="600" compact>
          {t('messaging.archivedBar', {
            defaultValue: 'This conversation is archived',
          })}
        </Text>
      </View>
    </View>
  );
}

// Small padlock — shackle arc over a rounded body. Stroke-only so it
// reads at 14pt without filling into a blob.
function LockGlyph({ color, size }: { color: string; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect
        x={4.5}
        y={10.5}
        width={15}
        height={10}
        rx={2.5}
        stroke={color}
        strokeWidth={1.8}
      />
      <Path
        d="M8 10.5 V7 a4 4 0 0 1 8 0 v3.5"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
      />
    </Svg>
  );
}

// Classic handset outline — marks the contact-reveal SYSTEM narration.
/** ON-SET Phase 9 — a clapperboard, for self-tape narration. */
function TapeGlyph({ color, size }: { color: string; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3 8.5h18v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <Path
        d="M3.6 8.5 5.9 3.6l3.5 1.6L7.1 8.5M9.4 5.2l3.5 1.6-2.3 1.7"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/**
 * The one-line note under a sanitized bubble. Hugs the sender's (end)
 * edge. React Native swaps textAlign left/right under I18nManager RTL, so
 * 'right' already means "end" in both directions.
 */
function SanitizationNote({ children }: { children: React.ReactNode }) {
  return (
    <Text
      variant="caption"
      tone="tertiary"
      style={{
        marginTop: 4,
        paddingHorizontal: space[2],
        textAlign: 'right',
      }}
    >
      {children}
    </Text>
  );
}

function PhoneGlyph({ color, size }: { color: string; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

// =============================================================================
// Composer — Sprint 6 polish.
// -----------------------------------------------------------------------------
// Flat surface pill floating above the message list. Transparent TextInput
// sits inside the pill — no inner border to compete with the hairline.
// Send button is a 40pt circular accent pill with an SVG paper-plane
// glyph; states: disabled (50% opacity), ready (full accent + press scale),
// sending (greyed during the network call).
// =============================================================================

function Composer({
  value,
  onChange,
  onSend,
  sending,
  disabled,
  placeholder,
  inputRef,
}: {
  value: string;
  onChange: (s: string) => void;
  onSend: () => void;
  sending: boolean;
  disabled: boolean;
  placeholder: string;
  inputRef?: React.RefObject<TextInputInstance | null>;
}) {
  const theme = useTheme();
  const canSend = !disabled && !sending && value.trim().length > 0;
  return (
    <View
      style={{
        paddingHorizontal: space[4],
        paddingTop: space[2],
        paddingBottom: space[3],
      }}
    >
      <View
        style={{
          backgroundColor: theme.surface,
          borderRadius: radius.xl,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: theme.border,
        }}
      >
        {/* Center-align so the input and send button sit on the same
            baseline. */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space[2],
            paddingHorizontal: space[3],
            paddingVertical: space[2],
          }}
        >
          <TextInput
            ref={inputRef}
            value={value}
            onChangeText={onChange}
            placeholder={placeholder}
            placeholderTextColor={theme.text.tertiary}
            multiline
            editable={!disabled}
            style={{
              flex: 1,
              minHeight: 40,
              maxHeight: 120,
              paddingHorizontal: space[2],
              paddingVertical: space[2],
              backgroundColor: 'transparent',
              color: theme.text.primary,
              fontFamily: 'Cairo_400Regular',
              fontSize: 16,
              textAlignVertical: 'center',
            }}
          />
          <SendButton onPress={onSend} canSend={canSend} sending={sending} />
        </View>
      </View>
    </View>
  );
}

// =============================================================================
// SendButton — 40pt circular accent pill with SVG paper-plane glyph.
// =============================================================================
function SendButton({
  onPress,
  canSend,
  sending,
}: {
  onPress: () => void;
  canSend: boolean;
  sending: boolean;
}) {
  const theme = useTheme();
  const { t } = useTranslation();
  // Mirror the paper-plane in RTL so it points in the sending direction —
  // same scaleX-flip pattern as DrillInIcon, keyed off the layout direction.
  const isRtl = isLayoutRtl();
  // ON-SET disabled state: chip fill + tertiary ink (no opacity dimming).
  const bgColor = canSend ? theme.accent : theme.chip;
  const iconColor = canSend ? theme.accentContrast : theme.text.tertiary;
  return (
    <Pressable
      onPress={onPress}
      disabled={!canSend}
      accessibilityRole="button"
      accessibilityLabel={t('messaging.sendCta', { defaultValue: 'Send' })}
      accessibilityState={{ disabled: !canSend }}
      style={({ pressed }) => ({
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: bgColor,
        justifyContent: 'center',
        alignItems: 'center',
        transform: [{ scale: pressed && canSend ? 0.94 : 1 }],
        ...(canSend
          ? {
              shadowColor: '#000',
              shadowOpacity: 0.2,
              shadowRadius: 6,
              shadowOffset: { width: 0, height: 2 },
              elevation: 4,
            }
          : null),
      })}
    >
      {sending ? (
        <ActivityIndicator color={iconColor} size="small" />
      ) : (
        // Stylized paper-plane glyph drawn as an SVG path. 18×18 fits the
        // 40pt button with breathing room and stays crisp at any DPR.
        <Svg
          width={18}
          height={18}
          viewBox="0 0 24 24"
          fill="none"
          style={{ transform: [{ scaleX: isRtl ? -1 : 1 }] }}
        >
          <Path
            d="M3 11.5 L21 3 L14 21 L11 13 L3 11.5 Z"
            stroke={iconColor}
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill={canSend ? iconColor : 'none'}
            fillOpacity={canSend ? 0.18 : 0}
          />
        </Svg>
      )}
    </Pressable>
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
// BookingReasonSheet — reason-capture modal for decline / cancel.
// -----------------------------------------------------------------------------
// Mirrors the sheet in app/bookings/[id].tsx so the two entry points feel
// identical. Decline (talent) and cancel (producer) both take an optional
// reason that surfaces to the counterparty as their paper trail.
// =============================================================================

function BookingReasonSheet({
  mode,
  busy,
  onClose,
  onConfirm,
}: {
  mode: ReasonMode;
  busy: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  const bottomPadding = useSheetBottomPadding();

  const visible = mode !== null;
  const titleKey =
    mode === 'cancel'
      ? 'bookings.cancelSheetTitle'
      : 'bookings.declineSheetTitle';
  const titleDefault =
    mode === 'cancel' ? 'Cancel this booking?' : 'Decline this booking?';
  const ctaKey = mode === 'cancel' ? 'bookings.cancelCta' : 'bookings.declineCta';
  const ctaDefault = mode === 'cancel' ? 'Cancel booking' : 'Decline';

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={{ flex: 1 }}>
        {/* Scrim — tapping outside the sheet dismisses it (standard
            bottom-sheet behavior). Blocked while a mutation is in
            flight so the sheet can't vanish mid-request. */}
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: color.scrim.strong }]}
          onPress={() => {
            if (busy) return;
            setReason('');
            onClose();
          }}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
        />
        <KeyboardAvoider style={{ justifyContent: 'flex-end' }}>
          <Surface
            padding={5}
            radiusKey="lg"
            variant="outlined"
            bordered={false}
            style={{
              borderBottomLeftRadius: 0,
              borderBottomRightRadius: 0,
              paddingBottom: space[3] + bottomPadding,
            }}
          >
            <SheetGrabber />
            <ScrollView keyboardShouldPersistTaps="handled">
              <Stack gap={4}>
                <Text variant="h2" tone="primary">
                  {t(titleKey, { defaultValue: titleDefault })}
                </Text>
                <Input
                  value={reason}
                  onChangeText={setReason}
                  placeholder={t('bookings.reasonPlaceholder', {
                    defaultValue: 'Optional reason',
                  })}
                  multiline
                  numberOfLines={3}
                />
                <Stack direction="row" gap={2}>
                  <View style={{ flex: 1 }}>
                    <Button
                      label={t('common.back')}
                      variant="ghost"
                      size="md"
                      fullWidth
                      disabled={busy}
                      onPress={() => {
                        setReason('');
                        onClose();
                      }}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      label={t(ctaKey, { defaultValue: ctaDefault })}
                      variant="primary"
                      size="md"
                      fullWidth
                      disabled={busy}
                      loading={busy}
                      onPress={() => {
                        onConfirm(reason);
                        setReason('');
                      }}
                    />
                  </View>
                </Stack>
              </Stack>
            </ScrollView>
          </Surface>
        </KeyboardAvoider>
      </View>
    </Modal>
  );
}

// =============================================================================
// SendOfferSheet — producer issues a booking offer from inside the thread.
// -----------------------------------------------------------------------------
// Pay terms are NOT edited here — they come from the role and freeze at
// issue time (see the hint). The producer can attach an optional note
// (e.g. a shoot-date confirmation), matching the "Book talent" sheet on
// the application screen.
// =============================================================================

function SendOfferSheet({
  visible,
  busy,
  roleTitle,
  projectTitle,
  pay,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  busy: boolean;
  roleTitle: string;
  projectTitle: string;
  pay: OfferPay | null;
  onClose: () => void;
  onConfirm: (note: string) => void;
}) {
  const { t } = useTranslation();
  const [note, setNote] = useState('');
  const bottomPadding = useSheetBottomPadding();

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={{ flex: 1 }}>
        {/* Scrim — tap outside to dismiss, blocked while sending. */}
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: color.scrim.strong }]}
          onPress={() => {
            if (busy) return;
            setNote('');
            onClose();
          }}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
        />
        <KeyboardAvoider style={{ justifyContent: 'flex-end' }}>
          <Surface
            padding={5}
            radiusKey="lg"
            variant="outlined"
            bordered={false}
            style={{
              borderBottomLeftRadius: 0,
              borderBottomRightRadius: 0,
              paddingBottom: space[3] + bottomPadding,
            }}
          >
            <SheetGrabber />
            <ScrollView keyboardShouldPersistTaps="handled">
              <Stack gap={4}>
                <Stack gap={1}>
                  <Text variant="h2" tone="primary">
                    {t('offerCard.sendOffer')}
                  </Text>
                  <Text variant="body" tone="primary">
                    {roleTitle}
                  </Text>
                  <Text variant="bodySm" tone="secondary">
                    {projectTitle}
                  </Text>
                  <OfferPayLine pay={pay} />
                </Stack>
                <Text variant="bodySm" tone="secondary">
                  {t('offerCard.sendOfferHint')}
                </Text>
                <Input
                  value={note}
                  onChangeText={setNote}
                  placeholder={t('offerCard.notePlaceholder', {
                    defaultValue: 'Optional note (e.g. shoot date)',
                  })}
                  multiline
                  numberOfLines={3}
                />
                <Stack direction="row" gap={2}>
                  <View style={{ flex: 1 }}>
                    <Button
                      label={t('common.back')}
                      variant="ghost"
                      size="md"
                      fullWidth
                      disabled={busy}
                      onPress={() => {
                        setNote('');
                        onClose();
                      }}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      label={t('offerCard.sendOffer')}
                      variant="primary"
                      size="md"
                      fullWidth
                      disabled={busy}
                      loading={busy}
                      onPress={() => {
                        onConfirm(note);
                        setNote('');
                      }}
                    />
                  </View>
                </Stack>
              </Stack>
            </ScrollView>
          </Surface>
        </KeyboardAvoider>
      </View>
    </Modal>
  );
}

export default withAuthRoute(ThreadDetailScreen);
