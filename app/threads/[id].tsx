import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  type TextInputInstance,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';

import {
  BookingOfferCard,
  BookingStatusBadge,
  Button,
  Input,
  KeyboardAvoider,
  NativeHeader,
  Stack,
  Tag,
  Text,
  useConfirmSheet,
  useKeyboardVisible,
  useToast,
} from '@/src/design/components';
import { MoreIcon } from '@/src/design/icons/MoreIcon';
import { applicationStatusTone } from '@/src/design/status-tones';
import { useTheme } from '@/src/design/theme';
import {
  fontFamilyFor,
  MIN_TOUCH_TARGET,
  motion,
  radius,
  size,
  space,
  typography,
} from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { apiErrorAudienceFor, apiErrorCopy } from '@/src/lib/api-error-copy';
import { syncAppBadge } from '@/src/lib/app-badge';
import { isolate } from '@/src/lib/bidi';
import {
  dayBucket,
  withDaySeparators,
  type ChatListEntry,
} from '@/src/lib/chat-time';
import { caretAtEnd } from '@/src/lib/chat-quick-actions';
import { formatDayYear, formatTime } from '@/src/lib/date-format';
import { ChatActionsButton } from '@/src/screens/messaging/ChatActionsButton';
import { ChatQuickBar } from '@/src/screens/messaging/ChatQuickBar';
import { AcceptOfferSheet } from '@/src/screens/booking/AcceptOfferSheet';
import { BookingReasonSheet, type BookingReasonMode } from '@/src/screens/booking/BookingReasonSheet';
import { shootSpan } from '@/src/screens/booking/booking-facts';
import { FormSheet } from '@/src/screens/booking/FormSheet';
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
import { cityLabel } from '@/src/lib/location-labels';
import { BookingStatuses } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';
import type {
  MessageView,
  SanitizationReport,
  ThreadDetailView,
} from '@/src/shared/dto/messaging';
import { inputTextAlign, mirrorForDirection } from '@/src/i18n/direction';
import { useLayoutDirection } from '@/src/i18n/layout-direction-context';
import { useProducerBlock } from '@/src/screens/block/useProducerBlock';

// Which booking mutation is currently in flight — drives the offer card's
// per-button spinner + disabled state. null when idle.
type BookingBusyAction = 'accept' | 'decline' | 'cancel' | 'complete' | null;


// =============================================================================
// Thread detail — Sprint 6 chat screen.
// -----------------------------------------------------------------------------
// FlatList with `inverted` for natural chat scrolling: newest message at
// the bottom, older messages above. Cursor-pagination for scroll-up
// loading. While the screen is open we poll every 8 sec for new
// messages. Mark-as-read fires on focus + when new messages land while
// the user is looking at them.
//
// ON-SET 2: native header (Back, the other side's name, "…"), the context
// bar under it (role · project, shoot days, the one status), then the chat.
// Mine: ink bubbles, end-aligned. Theirs: surface bubbles, start-aligned.
// SYSTEM messages: centred footnote text. "Mine" is decided by
// message.fromId === the session user's id — never by comparing display
// names. Every bubble carries its clock time; a separator marks each local
// calendar day. The send button is the screen's one amber fill.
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
  const [reasonMode, setReasonMode] = useState<BookingReasonMode>(null);
  // T-21: the ticket's Accept opens the confirmation sheet first.
  const [acceptOpen, setAcceptOpen] = useState(false);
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
  // While typing, the policy caption folds away so the message list keeps
  // its height on small phones. The reply chips stay (round 4, E5): the
  // keyboard is exactly when a suggestion helps.
  const keyboardVisible = useKeyboardVisible();
  const entries = useMemo(() => withDaySeparators(messages), [messages]);
  const composerRef = useRef<TextInputInstance>(null);
  const knownIds = useRef<Set<string>>(new Set());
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
      void markThreadRead(id).then(syncAppBadge, () => undefined);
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
        void markThreadRead(id).then(syncAppBadge, () => undefined);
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

  // A quick reply fills the composer with the caret at the END, so the
  // person can carry on typing after the canned line. The selection is set
  // a frame later, once the new text has reached the native field (Android
  // otherwise keeps the old caret, i.e. the start of an empty field).
  const fillComposer = useCallback((text: string) => {
    setBody(text);
    composerRef.current?.focus();
    requestAnimationFrame(() => {
      const caret = caretAtEnd(text);
      composerRef.current?.setSelection(caret.start, caret.end);
    });
  }, []);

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
        <NativeHeader />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      </View>
    );
  }

  if (threadLoad.status === 'error') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <NativeHeader />
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: space[6],
          }}
        >
          <Stack gap={3} style={{ alignItems: 'center' }}>
            <Text variant="headline" align="center">
              {threadLoad.message}
            </Text>
            <Button
              label={t('common.back')}
              variant="secondary"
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
      setAcceptOpen(false);
      await loadInitial();
    } catch (err) {
      // The early-complete refusal is a BOOKING_INVALID_TRANSITION like any
      // other; only `params.shootEnd` tells it apart, and only that turns it
      // into something the producer can act on.
      const tooEarly = parseCompleteTooEarly(err);
      if (tooEarly) {
        toast.showError(
          t('bookings.errors.completeTooEarly', { date: formatDayYear(tooEarly, lang) }),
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
      presentation: 'menu',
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

  const moreButton = () => (
    <Pressable
      onPress={openThreadMenu}
      accessibilityRole="button"
      accessibilityLabel={t('block.moreA11y')}
      style={{
        minWidth: MIN_TOUCH_TARGET,
        minHeight: MIN_TOUCH_TARGET,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <MoreIcon color={theme.text.primary} />
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {/* The platform bar: Back leading (edge swipe kept), the other side's
          name as the title, "…" trailing when there is a menu. */}
      <NativeHeader
        title={thread.counterparty.displayName}
        right={blockableProducerId ? moreButton : undefined}
      />
      <SafeAreaView edges={['bottom']} style={{ flex: 1 }}>
      <ThreadContextBar
        thread={thread}
        lang={lang}
        viewerRole={viewerRole}
        onPress={openCounterparty}
      />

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
                  {/* The context bar above already states the status, so
                      the ticket drops its pill (say each thing once). */}
                  <BookingOfferCard
                    booking={thread.booking}
                    viewerRole={viewerRole}
                    showStatus={false}
                    actionable
                    busyAction={busyAction}
                    onAccept={() => setAcceptOpen(true)}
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
            paddingHorizontal: space[4],
            paddingTop: space[3],
            paddingBottom: space[3],
            // Let the empty state fill + center within the viewport.
            ...(messages.length === 0 ? { flexGrow: 1 } : null),
          }}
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
                <Text variant="callout" tone="secondary" align="center">
                  {t('messaging.emptyThread', {
                    defaultValue:
                      'No messages yet. Say hello and get the conversation going.',
                  })}
                </Text>
                <Text variant="footnote" tone="secondary" align="center">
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
                <ActivityIndicator color={theme.text.secondary} />
              </View>
            ) : undefined
          }
        />

        {/* ON-SET Phase 9 / round 4 E5 — one row of openers attached to
            the input bar. A quick reply FILLS the composer (caret at the
            end); it never sends, so the sender reads their own words
            first. Producer shortcuts live behind the + in the composer. */}
        {!isArchived ? (
          <ChatQuickBar
            replyContext={{
              viewerRole,
              conversationStatus: thread.conversationStatus,
              viewerHasSpoken: viewerHasSpoken,
            }}
            draft={body}
            onPickReply={fillComposer}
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
            leading={
              <ChatActionsButton
                actionContext={{
                  viewerRole,
                  conversationStatus: thread.conversationStatus,
                  canSendOffer,
                  hasOpenTapeRequest: hasOpenTapeRequest,
                  castingClosed,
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
            }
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
          <View style={{ paddingHorizontal: space[6], paddingBottom: space[2] }}>
            <Text variant="footnote" tone="secondary" align="center">
              {contactSharingOpen
                ? t('messaging.contactSharingOpen')
                : t('messaging.contactRedactionRule')}
            </Text>
          </View>
        ) : null}
      </KeyboardAvoider>

      {viewerRole === 'TALENT' && thread.booking?.status === 'ISSUED' ? (
        <AcceptOfferSheet
          visible={acceptOpen}
          booking={thread.booking}
          busy={busyAction === 'accept'}
          producerName={thread.counterparty.displayName}
          onCancel={() => setAcceptOpen(false)}
          onAccept={() => void handleAccept()}
        />
      ) : null}

      <BookingReasonSheet
        mode={reasonMode}
        busy={busyAction === 'decline' || busyAction === 'cancel'}
        onClose={() => setReasonMode(null)}
        onConfirm={(reason) =>
          void (reasonMode === 'decline'
            ? handleDeclineConfirm(reason)
            : handleCancelConfirm(reason))
        }
      />

      <SendOfferSheet
        visible={offerSheetOpen}
        busy={sendingOffer}
        roleTitle={thread.context.roleTitle}
        projectTitle={thread.context.projectTitle}
        pay={offerPay}
        onClose={() => setOfferSheetOpen(false)}
        onConfirm={(note) => void handleSendOffer(note)}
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
// ThreadContextBar — what this conversation is about, under the native bar.
// -----------------------------------------------------------------------------
// "Role · Project" with the shoot days and city under it, and the one status
// of the conversation trailing (the booking's when there is a live one,
// otherwise the application's). Tapping it opens the other side's context:
// the producer gets the applicant, the talent the role.
// =============================================================================

const LIVE_BOOKING_STATUSES = new Set(['ISSUED', 'ACCEPTED', 'COMPLETED']);

function ThreadContextBar({
  thread,
  lang,
  viewerRole,
  onPress,
}: {
  thread: ThreadDetailView;
  lang: 'en' | 'ar';
  viewerRole: 'TALENT' | 'PRODUCER';
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme(lang);
  const { context } = thread;
  // `?? null` tolerates cached payloads that predate the Phase-2 fields.
  // shootSpan writes them the app's one way (date-format.ts).
  const dates = shootSpan(
    {
      shootMode: context.shootMode ?? null,
      shootDays: context.shootDays ?? null,
      shootStart: context.shootStart ?? null,
      shootEnd: context.shootEnd ?? null,
    },
    lang,
    t,
  );
  // N-10: the stored city is the English taxonomy key; show it in the
  // reader's language (cityLabel falls back to the governorate name).
  const rawCity = context.projectCity?.trim() || null;
  const city = rawCity ? cityLabel(rawCity, lang) : null;
  const logistics = [dates, city].filter((part): part is string => part != null).join(' · ');
  const liveBooking =
    thread.booking && LIVE_BOOKING_STATUSES.has(thread.booking.status) ? thread.booking : null;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={
        viewerRole === 'PRODUCER'
          ? t('messaging.openApplicantA11y', { name: isolate(thread.counterparty.displayName) })
          : t('messaging.openRoleA11y', { role: isolate(context.roleTitle) })
      }
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        minHeight: MIN_TOUCH_TARGET,
        paddingHorizontal: space[4],
        paddingVertical: space[2],
        backgroundColor: pressed ? theme.pressedFill : theme.bg,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: theme.border,
      })}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="subhead" numberOfLines={1} uiDirection>
          <Text variant="subhead" weight="600">
            {isolate(context.roleTitle)}
          </Text>
          {` · ${isolate(context.projectTitle)}`}
        </Text>
        {logistics ? (
          <Text variant="footnote" tone="secondary" numberOfLines={1}>
            {logistics}
          </Text>
        ) : null}
      </View>
      {liveBooking ? (
        <BookingStatusBadge status={liveBooking.status} viewer={viewerRole} />
      ) : (
        <Tag
          label={t(`applications.status.${thread.applicationStatus}`)}
          tone={applicationStatusTone(thread.applicationStatus)}
        />
      )}
    </Pressable>
  );
}

// =============================================================================
// MessageBubble — one message.
// -----------------------------------------------------------------------------
// Mine: ink fill with paper text, end-aligned. Theirs: the white surface,
// start-aligned. The corner on the talker's side tightens to mark direction
// (logical corners, so it follows RTL without a language check). Amber stays
// out of the bubbles: it is the send button's fill, the one amber on screen.
// SYSTEM events (applied, shortlisted, booked) read as centred footnote text,
// not pills; the day separator above carries their date.
//
// New bubbles fade and rise in (Reduce Motion: they simply appear).
// Initial-render bubbles skip the animation (tracked by `animateOnMount`).
// =============================================================================

const BUBBLE_RADIUS = 18;
const BUBBLE_TAIL_RADIUS = 6;
const BUBBLE_ARRIVAL_DURATION = 220;
const BUBBLE_ARRIVAL_RISE = 8;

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
  const reduceMotion = useReducedMotion();
  // Only bubbles added after first paint animate; the history never
  // "rains in" when the screen mounts.
  const progress = useSharedValue(animateOnMount && !reduceMotion ? 0 : 1);
  useEffect(() => {
    if (animateOnMount && !reduceMotion) {
      progress.value = withTiming(1, {
        duration: BUBBLE_ARRIVAL_DURATION,
        easing: Easing.bezier(...motion.easing.emphasized),
      });
    }
  }, [animateOnMount, progress, reduceMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * BUBBLE_ARRIVAL_RISE }],
  }));

  const time = formatTime(message.createdAt, lang);

  if (message.kind === 'SYSTEM') {
    return (
      <Animated.View
        style={[{ alignItems: 'center', marginVertical: space[2] }, animatedStyle]}
      >
        {/* Not `compact`: a collapsed line box clips Arabic marks and
            descenders, and long narrations must be free to wrap. */}
        <Text
          variant="footnote"
          tone="secondary"
          align="center"
          style={{ maxWidth: '90%', paddingHorizontal: space[4] }}
        >
          {isolate(message.body)}
        </Text>
      </Animated.View>
    );
  }

  const tailCorner = isMine
    ? { borderBottomEndRadius: BUBBLE_TAIL_RADIUS }
    : { borderBottomStartRadius: BUBBLE_TAIL_RADIUS };

  return (
    <Animated.View
      style={[
        {
          alignItems: isMine ? 'flex-end' : 'flex-start',
          marginVertical: space[1],
          gap: 2,
        },
        animatedStyle,
      ]}
    >
      <View
        style={[
          {
            maxWidth: '78%',
            backgroundColor: isMine ? theme.text.primary : theme.surface,
            borderRadius: BUBBLE_RADIUS,
            paddingHorizontal: space[3],
            paddingVertical: space[2],
          },
          tailCorner,
        ]}
      >
        <Text
          variant="body"
          style={[{ flexShrink: 1 }, isMine ? { color: theme.bg } : null]}
        >
          {/* Typed text keeps its own direction (first-strong isolate). */}
          {isolate(message.body)}
        </Text>
      </View>
      {time ? (
        <Text
          variant="footnote"
          tone="tertiary"
          tabular
          style={{ paddingHorizontal: space[1] }}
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
        <Text
          variant="footnote"
          tone="secondary"
          align="end"
          style={{ maxWidth: '78%', paddingHorizontal: space[1] }}
        >
          {t('messaging.contactRedactionRule')}
        </Text>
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
      : bucket.kind === 'weekday'
      ? bucket.text
      : formatDayYear(iso, lang);
  if (!label) return null;
  return (
    <View style={{ alignItems: 'center', marginVertical: space[3] }}>
      <Text variant="footnote" tone="tertiary" accessibilityRole="header">
        {label}
      </Text>
    </View>
  );
}

// =============================================================================
// ArchivedLockBar — ON-SET Phase 2 read-only state.
// -----------------------------------------------------------------------------
// Replaces the composer entirely when the conversation is archived (or a
// pre-Phase-2 thread is closed): a lock and one line of copy, no input
// affordance to mislead the user.
// =============================================================================

function ArchivedLockBar() {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View style={{ paddingHorizontal: space[4], paddingTop: space[2], paddingBottom: space[3] }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: space[2],
          minHeight: MIN_TOUCH_TARGET,
          backgroundColor: theme.surface,
          borderRadius: radius.lg,
          paddingHorizontal: space[4],
        }}
      >
        <LockGlyph color={theme.text.secondary} size={size.icon - 2} />
        <Text variant="callout" tone="secondary">
          {t('messaging.archivedBar', {
            defaultValue: 'This conversation is archived',
          })}
        </Text>
      </View>
    </View>
  );
}

// Small padlock — shackle arc over a rounded body. Stroke-only so it reads
// at small sizes without filling into a blob.
function LockGlyph({ color: stroke, size: px }: { color: string; size: number }) {
  return (
    <Svg width={px} height={px} viewBox="0 0 24 24" fill="none">
      <Rect x={4.5} y={10.5} width={15} height={10} rx={2.5} stroke={stroke} strokeWidth={1.8} />
      <Path d="M8 10.5 V7 a4 4 0 0 1 8 0 v3.5" stroke={stroke} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

// =============================================================================
// Composer — a pill field (surface, control outline) and the send button.
// The send button is the one amber fill on this screen: amber with an ink
// glyph when there is something to send, the chip neutral when there is not.
// =============================================================================

const COMPOSER_MIN_HEIGHT = 44;
const COMPOSER_MAX_HEIGHT = 120;
const SEND_DISC = 40;

function Composer({
  value,
  onChange,
  onSend,
  sending,
  disabled,
  placeholder,
  inputRef,
  leading,
}: {
  value: string;
  onChange: (s: string) => void;
  onSend: () => void;
  sending: boolean;
  disabled: boolean;
  placeholder: string;
  inputRef?: React.RefObject<TextInputInstance | null>;
  /** Sits at the row's start, before the field (the producer + menu). */
  leading?: React.ReactNode;
}) {
  const { i18n } = useTranslation();
  const locale = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(locale);
  const direction = useLayoutDirection();
  const canSend = !disabled && !sending && value.trim().length > 0;
  const type = typography.scale.callout;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: space[1],
        // Symmetric so the field and the button sit 16 from the edges in
        // both directions (logical start/end did not flip on web).
        paddingHorizontal: space[4],
        paddingTop: space[2],
        paddingBottom: space[2],
        // The reply chips above tuck their lower hit area into this row's
        // top padding; let those taps through to them (E5).
        pointerEvents: 'box-none',
      }}
    >
      {leading}
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          minHeight: COMPOSER_MIN_HEIGHT,
          backgroundColor: theme.surface,
          borderRadius: COMPOSER_MIN_HEIGHT / 2,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: theme.borderControl,
          paddingHorizontal: space[4],
          marginBottom: (MIN_TOUCH_TARGET - COMPOSER_MIN_HEIGHT) / 2,
        }}
      >
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={theme.text.tertiary}
          accessibilityLabel={placeholder}
          multiline
          // react-native-web renders a multiline field as a 2-row textarea;
          // start it at one row like the native field.
          {...(Platform.OS === 'web' ? ({ rows: 1 } as object) : null)}
          editable={!disabled}
          style={{
            maxHeight: COMPOSER_MAX_HEIGHT,
            paddingVertical: space[2],
            color: theme.text.primary,
            fontFamily: fontFamilyFor(locale, type.weight),
            fontSize: type.size,
            lineHeight: locale === 'en' ? type.lineHeight : type.arLineHeight,
            textAlign: inputTextAlign(direction),
            textAlignVertical: 'center',
          }}
        />
      </View>
      <SendButton onPress={onSend} canSend={canSend} sending={sending} />
    </View>
  );
}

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
  const mirror = mirrorForDirection(useLayoutDirection());
  // Disabled is a state swap (chip fill + tertiary ink), never an opacity fade.
  const iconColor = canSend ? theme.accentContrast : theme.text.tertiary;
  return (
    <Pressable
      onPress={onPress}
      disabled={!canSend}
      accessibilityRole="button"
      accessibilityLabel={t('messaging.sendCta', { defaultValue: 'Send' })}
      accessibilityState={{ disabled: !canSend, busy: sending }}
      // The 48 pt target is the Pressable; the 40 pt disc sits inside it.
      style={{
        width: MIN_TOUCH_TARGET,
        height: MIN_TOUCH_TARGET,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {({ pressed }) => (
        <View
          style={{
            width: SEND_DISC,
            height: SEND_DISC,
            borderRadius: SEND_DISC / 2,
            backgroundColor: canSend ? (pressed ? theme.accentPressed : theme.accent) : theme.chip,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {sending ? (
            <ActivityIndicator color={theme.text.secondary} size="small" />
          ) : (
            <Svg
              width={size.icon}
              height={size.icon}
              viewBox="0 0 24 24"
              fill="none"
              style={mirror}
            >
              <Path
                d="M3 11.5 L21 3 L14 21 L11 13 L3 11.5 Z"
                stroke={iconColor}
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          )}
        </View>
      )}
    </Pressable>
  );
}

// =============================================================================
// SendOfferSheet — producer issues a booking offer from inside the thread.
// -----------------------------------------------------------------------------
// Modal grammar: Make an offer keeps one big footer button; Cancel leads the
// sheet's bar. Pay terms are NOT edited here — they come from the role and
// freeze at issue time (said once, under the terms). The producer can attach
// an optional note (e.g. a shoot-date confirmation), matching the "Book
// talent" sheet on the application screen.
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

  return (
    <FormSheet
      visible={visible}
      title={t('offerCard.sendOffer')}
      cancelLabel={t('common.cancel')}
      onCancel={() => {
        setNote('');
        onClose();
      }}
      busy={busy}
      footer={
        <Button
          label={t('offerCard.sendOffer')}
          size="lg"
          fullWidth
          loading={busy}
          disabled={busy}
          onPress={() => {
            onConfirm(note);
            setNote('');
          }}
        />
      }
    >
      <Stack gap={1}>
        <Text variant="title3" uiDirection>
          {roleTitle}
        </Text>
        <Text variant="subhead" tone="secondary" uiDirection>
          {projectTitle}
        </Text>
        <OfferPayLine pay={pay} />
        <Text variant="footnote" tone="secondary">
          {t('offerCard.sendOfferHint')}
        </Text>
      </Stack>
      <Input
        value={note}
        onChangeText={setNote}
        label={t('offerCard.noteLabel')}
        placeholder={t('offerCard.notePlaceholder', {
          defaultValue: 'Optional note (e.g. shoot date)',
        })}
        multiline
        numberOfLines={3}
        editable={!busy}
      />
    </FormSheet>
  );
}

export default withAuthRoute(ThreadDetailScreen);
