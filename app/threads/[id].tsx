import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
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
  BookingOfferCard,
  Button,
  DrillInIcon,
  Input,
  Stack,
  Surface,
  Tag,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { color, radius, space } from '@/src/design/tokens';
import { rangeSeparator } from '@/src/i18n/glyphs';
import { ApiError } from '@/src/lib/api';
import { ChatQuickBar } from '@/src/screens/messaging/ChatQuickBar';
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
import { parseCompleteTooEarly } from '@/src/lib/booking-error-codes';
import { AR_INTL_LOCALE } from '@/src/lib/intl-locale';
import { BookingStatuses } from '@/src/shared/enums';
import type {
  MessageView,
  SanitizationReport,
  ThreadContextPreview,
  ThreadDetailView,
  ThreadView,
} from '@/src/shared/dto/messaging';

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
// Sender's bubbles: right-aligned, accent fill. Counterparty bubbles:
// left-aligned, neutral surface. SYSTEM messages: full-width centered
// pill with italic text.
//
// Sanitization footnote: when a sent message returns a sanitization
// report, render a one-line caption below that bubble explaining what
// was redacted. Only the sender sees the footnote.
// =============================================================================

const POLL_INTERVAL_MS = 8_000;
const MESSAGE_PAGE_SIZE = 50;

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
  const composerRef = useRef<TextInput>(null);
  const knownIds = useRef<Set<string>>(new Set());
  // Sticky-header fade trigger. Driven by the FlatList's scroll handler
  // and consumed by ThreadHeader to fade in a hairline + soft shadow
  // once the user has scrolled past the topmost (= newest) bubble.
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
        err instanceof ApiError
          ? err.message
          : t('messaging.errors.loadThread', {
              defaultValue: 'Could not load conversation.',
            });
      setThreadLoad({ status: 'error', message });
    }
  }, [id, t]);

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
      if (result.sanitization && result.sanitization.detected.length > 0) {
        // Q1 (P-31, T-23): one sentence for the whole policy. This used to
        // be three differently-worded notices at once — toast "after the
        // booking is accepted", inline "off-platform once booked", footer
        // "shared automatically once a booking is confirmed" — the last of
        // which contradicted the other two outright.
        toast.showInfo(t('messaging.contactRedactionRule'));
      }
    } catch (err) {
      toast.showServerError(
        err instanceof ApiError
          ? err.message
          : t('messaging.errors.sendFailed', {
              defaultValue: 'Could not send message.',
            }),
      );
    } finally {
      setSending(false);
    }
  }, [body, id, sending, t, toast]);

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
  // Resolve "is this MY message" — both sides need to right-align their
  // own bubbles. We do this by checking the message's fromId against
  // counterparty.role: if message.fromId is the counterparty's user,
  // the bubble is theirs. We don't have my own userId in this scope,
  // but the thread.counterparty.role tells us: if a USER message's
  // fromDisplayName matches counterparty.displayName → counterparty.
  //
  // Simpler approach: a message is "mine" when its fromId is NOT the
  // counterparty's user-shape. We don't carry counterparty.userId yet,
  // so use a heuristic: if message.fromDisplayName === counterparty
  // displayName, it's theirs. Edge cases (same name) are vanishingly
  // rare — fix in a future polish pass.
  const counterpartyName = thread.counterparty.displayName;

  // The viewer is whichever side the counterparty is NOT.
  const viewerRole: 'TALENT' | 'PRODUCER' =
    thread.counterparty.role === 'PRODUCER' ? 'TALENT' : 'PRODUCER';

  // ON-SET Phase 9 — inputs to the quick bar, both read off messages we
  // already have rather than a new request.
  //
  // "Has the viewer written anything" is what retires the canned openers.
  // A USER message whose sender label is NOT the counterparty is ours —
  // the same test MessageBubble uses to decide alignment.
  const viewerHasSpoken = messages.some(
    (m) =>
      m.kind === 'USER' &&
      m.fromDisplayName !== null &&
      m.fromDisplayName !== thread.counterparty.displayName,
  );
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
    thread.conversationStatus === 'ARCHIVED' ||
    thread.state === 'CLOSED' ||
    thread.closedAt != null;
  // The only booking ever rendered as an interactive card is the one the
  // backend embedded in the thread payload — no per-message fetch.
  const liveBookingId = thread.booking?.id ?? null;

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
          err instanceof ApiError ? err.message : t(errorKey),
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
        err instanceof ApiError ? err.message : t('offerCard.sendOfferFailed'),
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
        onBack={() => safeBack(router, '/(tabs)/messages')}
        scrollY={scrollY}
      />

      <ThreadContextStrip context={thread.context} lang={lang} />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
        style={{ flex: 1 }}
      >
        <Animated.FlatList
          data={messages}
          inverted
          keyExtractor={(m: MessageItem) => m.id}
          renderItem={({ item }: { item: MessageItem }) => {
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
                counterpartyName={counterpartyName}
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
              <Text variant="body" tone="tertiary" align="center">
                {t('messaging.emptyThread', {
                  defaultValue:
                    'No messages yet. Say hello and get the conversation going.',
                })}
              </Text>
            </View>
          }
          ListFooterComponent={
            loadingOlder ? (
              <View style={{ paddingVertical: space[3] }}>
                <ActivityIndicator color={theme.accent} />
              </View>
            ) : null
          }
        />

        {canSendOffer ? (
          <View
            style={{
              paddingHorizontal: space[4],
              paddingTop: space[2],
            }}
          >
            <Button
              label={t('offerCard.sendOffer')}
              variant="primary"
              size="md"
              fullWidth
              onPress={() => setOfferSheetOpen(true)}
            />
          </View>
        ) : null}

        {/* ON-SET Phase 9 — openers for whoever is waiting, shortcuts for
            whoever can act. A quick reply FILLS the composer; it never
            sends, so the sender reads their own words first. */}
        {!isArchived ? (
          <ChatQuickBar
            replyContext={{
              viewerRole,
              conversationStatus: thread.conversationStatus,
              viewerHasSpoken: viewerHasSpoken,
            }}
            actionContext={{
              viewerRole,
              conversationStatus: thread.conversationStatus,
              hasLiveBooking: !canSendOffer && thread.booking != null,
              hasOpenTapeRequest: hasOpenTapeRequest,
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
              // The tape request lives on the applicant screen — send the
              // producer there rather than duplicating the whole flow here.
              router.push({
                pathname: '/applications/[id]',
                params: { id: thread.context.applicationId },
              } as never);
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
        {!isArchived ? (
          <View style={{ paddingHorizontal: space[5], paddingBottom: space[2] }}>
            <Text variant="caption" tone="tertiary" align="center">
              {contactSharingOpen
                ? t('messaging.contactSharingOpen')
                : t('messaging.contactRedactionRule')}
            </Text>
          </View>
        ) : null}
      </KeyboardAvoidingView>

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
        onClose={() => setOfferSheetOpen(false)}
        onConfirm={handleSendOffer}
      />
      </SafeAreaView>
    </View>
  );
}

// =============================================================================
// ThreadHeader — back button + counterparty + role/project context
// =============================================================================
function ThreadHeader({
  thread,
  lang: _lang,
  onBack,
  scrollY,
}: {
  thread: ThreadView;
  lang: 'en' | 'ar';
  onBack: () => void;
  scrollY: ReturnType<typeof useSharedValue<number>>;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  // Fade in a hairline border + soft shadow as the user scrolls past
  // the topmost (= newest) bubble. 0–24pt scroll range maps to 0–1
  // intensity. Inverted FlatList convention: positive contentOffset.y
  // means "scrolled up away from the newest bubble".
  // No-op style retained for shape consistency — the only visible
  // scroll affordance is now the absolute-positioned hairline below.
  // We dropped the header shadow because it was visually bound to the
  // solid background rectangle, which was removed.
  const fadeStyle = useAnimatedStyle(() => {
    'worklet';
    void scrollY.value;
    return {};
  });
  // Separate animated style for the fade-in hairline line. Keeps the
  // header itself static and gives us a clean opacity anim that works
  // identically on iOS + Android.
  const lineStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, 24], [0, 1], 'clamp'),
  }));

  return (
    <Animated.View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[3],
          paddingHorizontal: space[5],
          paddingTop: space[2],
          paddingBottom: space[3],
          // No solid background — the flat theme.bg canvas shows
          // through, keeping the header tonally aligned with the
          // rest of the screen instead of stamping a hard rectangle.
          // The fade-in hairline below is enough to separate it from
          // the chat list when scrolled.
        },
        fadeStyle,
      ]}
    >
      {/* Animated hairline that fades in as the user scrolls — sits
          flush at the bottom of the header so the chat list dives
          beneath it cleanly. */}
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: StyleSheet.hairlineWidth,
            backgroundColor: theme.border,
          },
          lineStyle,
        ]}
      />
      <Pressable
        onPress={onBack}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel={t('common.back')}
      >
        <DrillInIcon direction="back" size={22} tone="secondary" />
      </Pressable>
      <Avatar
        photoUrl={thread.counterparty.avatarUrl}
        name={thread.counterparty.displayName}
        size={40}
      />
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
            style={{ flex: 1 }}
          >
            {thread.counterparty.displayName}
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
          style={{ letterSpacing: 0.6 }}
        >
          {thread.context.roleTitle.toUpperCase()} · {thread.context.projectTitle}
        </Text>
      </View>
    </Animated.View>
  );
}

// =============================================================================
// ThreadContextStrip — ON-SET Phase 2 shoot logistics under the header.
// -----------------------------------------------------------------------------
// Quiet chip pill with the project's shoot window + city, when known.
// Hidden entirely when the backend has neither (or on pre-Phase-2 cached
// payloads that predate the fields).
// =============================================================================

// UTC-pinned date formatting — render the ISO date's YYYY-MM-DD portion
// so the shoot window never drifts by the viewer's timezone offset (same
// idiom as the project screens' formatDateRange).
function formatShootRange(
  start: string | null,
  end: string | null,
  lang: 'en' | 'ar',
): string | null {
  if (!start && !end) return null;
  const fmt = (iso: string) => {
    const ymd = iso.slice(0, 10);
    const [y, m, d] = ymd.split('-').map(Number);
    if (!y || !m || !d) return ymd;
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(
      lang === 'ar' ? AR_INTL_LOCALE : 'en-GB',
      { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' },
    );
  };
  // RTL-aware separator — '→' in EN, '←' in AR — so the range reads
  // "from … to" in the correct direction in both languages.
  const arrow = rangeSeparator(lang);
  if (start && end) return `${fmt(start)} ${arrow} ${fmt(end)}`;
  if (start) return `${fmt(start)} ${arrow}`;
  return `${arrow} ${fmt(end!)}`;
}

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
  const dates = formatShootRange(
    context.shootStart ?? null,
    context.shootEnd ?? null,
    lang,
  );
  const city = context.projectCity ?? null;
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
  counterpartyName,
  theme,
  lang,
  animateOnMount,
}: {
  message: MessageItem;
  counterpartyName: string;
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
          <Text
            variant="caption"
            tone="tertiary"
            weight="500"
            align="center"
            compact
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
      </Animated.View>
    );
  }

  const isMine =
    message.fromDisplayName !== null &&
    message.fromDisplayName !== counterpartyName;

  // Asymmetric corners — the "tail" corner clips to radius.xs to give the
  // bubble personality and direction. RTL-aware: flip which corner is
  // tightened based on writing direction so the tail always sits on the
  // talker's side.
  const tightCornerStyle = isMine
    ? lang === 'ar'
      ? { borderBottomLeftRadius: radius.xs }
      : { borderBottomRightRadius: radius.xs }
    : lang === 'ar'
    ? { borderBottomRightRadius: radius.xs }
    : { borderBottomLeftRadius: radius.xs };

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
      {/* Sanitization feedback. Only ever shown to the SENDER: pointing the
          recipient at the gap just draws attention to it. A fresh send knows
          which kinds were removed and a reloaded one does not — Q1 (P-31,
          T-23) drops that distinction along with the two extra wordings.
          Naming "phone number, email" told the sender what they could see
          for themselves, and bought a second sentence that disagreed with
          the footer. */}
      {isMine &&
      ((message._localSanitization?.detected.length ?? 0) > 0 || message.flagged) ? (
        <SanitizationNote lang={lang}>
          {t('messaging.contactRedactionRule')}
        </SanitizationNote>
      ) : null}
    </Animated.View>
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
 * The one-line note under a sanitized bubble. Hugs the sender's edge —
 * which is the far edge in LTR and the near one in Arabic.
 */
function SanitizationNote({
  lang,
  children,
}: {
  lang: 'en' | 'ar';
  children: React.ReactNode;
}) {
  return (
    <Text
      variant="caption"
      tone="tertiary"
      style={{
        marginTop: 4,
        paddingHorizontal: space[2],
        textAlign: lang === 'ar' ? 'left' : 'right',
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
  inputRef?: React.RefObject<TextInput | null>;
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
  const { t, i18n } = useTranslation();
  // Mirror the paper-plane in RTL so it points in the sending direction —
  // same scaleX-flip pattern as DrillInIcon.
  const isRtl = i18n.language === 'ar';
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

// Suppress unused import warning when useMemo isn't currently called —
// it's reserved for upcoming sticky-header scroll fade work.
void useMemo;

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
      onRequestClose={onClose}
    >
      <View
        style={{
          flex: 1,
          justifyContent: 'flex-end',
        }}
      >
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
        </KeyboardAvoidingView>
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
  onClose,
  onConfirm,
}: {
  visible: boolean;
  busy: boolean;
  roleTitle: string;
  projectTitle: string;
  onClose: () => void;
  onConfirm: (note: string) => void;
}) {
  const { t } = useTranslation();
  const [note, setNote] = useState('');

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View
        style={{
          flex: 1,
          justifyContent: 'flex-end',
        }}
      >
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
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

export default withAuthRoute(ThreadDetailScreen);
