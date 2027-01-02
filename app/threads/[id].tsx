import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  type LayoutChangeEvent,
  type TextInputInstance,
  useWindowDimensions,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';

import { IconSymbol } from '@/components/ui/icon-symbol';
import {
  Avatar,
  BookingOfferCard,
  Button,
  ComposerCapsule,
  DisclosureChevron,
  EmptyState,
  Input,
  KeyboardAvoider,
  NativeHeader,
  NavBarInset,
  Notice,
  OFFER_COMPLETE_ANCHOR,
  SendButton,
  Stack,
  Surface,
  Text,
  useConfirmSheet,
  useToast,
  VerifiedMark,
  type ConfirmSheetAction,
} from '@/src/design/components';
import { ReplyGlyph } from '@/src/design/icons/glyphs';
import { MoreIcon } from '@/src/design/icons/MoreIcon';
import { useMotionAllowed } from '@/hooks/use-motion-allowed';
import { useTheme } from '@/src/design/theme';
import {
  fontFamilyFor,
  latinItalicFontFamily,
  MIN_TOUCH_TARGET,
  motion,
  radius,
  size,
  space,
  typography,
} from '@/src/design/tokens';
import {
  isProjectTeamRefusal,
  messagePlacement,
  projectAllows,
  threadPinAllowed,
  type MessagePlacement,
} from '@/src/lib/project-team';
import { apiErrorAudienceFor, apiErrorCopy } from '@/src/lib/api-error-copy';
import { afterThreadRead } from '@/src/lib/notification-sync';
import { isolate } from '@/src/lib/bidi';
import {
  dayBucket,
  withDaySeparators,
  type ChatListEntry,
} from '@/src/lib/chat-time';
import { caretAtEnd, quickActionKeys } from '@/src/lib/chat-quick-actions';
import { formatDayYear, formatTime } from '@/src/lib/date-format';
import { counterpartyGuardianName } from '@/src/lib/guardian-minors';
import { ChatQuickBar } from '@/src/screens/messaging/ChatQuickBar';
import {
  COMPOSER_MIN_HEIGHT,
  COMPOSER_PADDING,
  COMPOSER_RADIUS,
  COMPOSER_SIDE_INSET,
} from '@/src/screens/messaging/composer-metrics';
import { AcceptOfferSheet } from '@/src/screens/booking/AcceptOfferSheet';
import { BookingReasonSheet, type BookingReasonMode } from '@/src/screens/booking/BookingReasonSheet';
import { FormSheet } from '@/src/screens/booking/FormSheet';
import { OfferPayLine, type OfferPay } from '@/src/screens/booking/OfferPayLine';
import { UsageTermsField } from '@/src/screens/booking/UsageTermsField';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { CONSENT_TICKS_FOR } from '@/src/lib/consent-ticks';
import { ConsentTicks, useConsentTicks } from '@/src/screens/consents/ConsentTicks';
import type { ConsentItem } from '@/src/shared/dto/consent';
import {
  acceptBooking,
  cancelBooking,
  completeBooking,
  declineBooking,
  issueBooking,
} from '@/src/lib/booking-client';
import { pinFields } from '@/src/lib/inbox';
import {
  admitPolled,
  chatItemKey,
  mergePolled,
  newClientKey,
  optimisticMessage,
  settleSent,
  syncOutgoing,
  withOutgoing,
  type ChatItem,
} from '@/src/lib/chat-outbox';
import {
  newClientMessageId,
  outgoingFor,
  refusalPlan,
  removeChatMessage,
  retryChatMessage,
  sendChatMessage,
  settleChatMessage,
  subscribeChatSends,
  type SendsChange,
} from '@/src/store/chat-sends';
import { quoteOf, replyRefusalCopyKey } from '@/src/lib/message-reply';
import {
  bubbleActions,
  bubbleNeedsMenu,
  editRefusalEndsEditing,
  isDeletedMessage,
  isEditedMessage,
  isEditRouteMissing,
  mergeChangedMessages,
  MESSAGE_EDIT_COPY_KEYS,
  nextChangedSince,
  quoteLine,
  supportsMessageChanges,
  type BubbleAction,
} from '@/src/lib/message-edit';
import {
  issueBookingBody,
  offerFieldErrors,
  usageTermsIssue,
  type UsageTermsIssue,
} from '@/src/lib/offer-extras';
import {
  deleteThreadMessage,
  editThreadMessage,
  getThread,
  listChangedMessages,
  listThreadMessages,
  markThreadRead,
  pinThread,
  unpinThread,
} from '@/src/lib/messaging-client';
import { parseCompleteTooEarly } from '@/src/lib/booking-error-codes';
import { getProject } from '@/src/lib/project-client';
import { BookingStatuses, type ProjectPermission } from '@/src/shared/enums';
import { useGuardianMinors } from '@/src/store/public-features';
import { useSession } from '@/src/store/session';
import type { MessageQuote, MessageView, ThreadDetailView } from '@/src/shared/dto/messaging';
import { inputTextAlign, mirrorForDirection } from '@/src/i18n/direction';
import { useLayoutDirection } from '@/src/i18n/layout-direction-context';
import { ReportSheet } from '@/src/screens/ReportSheet';
import type { ReportSubjectType } from '@/src/shared/dto/report';
import { BlockProducerSheet } from '@/src/screens/block/BlockProducerSheet';
import { useProducerBlock } from '@/src/screens/block/useProducerBlock';
import {
  THREAD_LOCK_COPY_KEYS,
  bookingActionsAllowed,
  isBookingClosedError,
  isThreadClosed,
  threadLockKey,
} from '@/src/lib/booking-closed';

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
// The design's chat: the native bar (ChatHeader: system Back, the other
// side's photo and name as the title, the "…" Conversation menu: Pin /
// Unpin, Project details, Send an offer for the producer, Report
// conversation, then Block / Unblock last for the talent), then the project
// bar (a card with "Project · Role" in gold; it opens the role for the
// talent, the project for the producer), then the chat, then one composer
// capsule floating over it, holding the reply being quoted, the text and
// the gold send disc. A
// long press on a USER message (or the screen reader's Reply action) quotes
// it in the composer; the reply carries the quote, drawn above its text.
// Mine: amber bubbles with dark ink, end-aligned. Theirs: surface bubbles,
// start-aligned. Each bubble carries its time (and a tick on mine).
// SYSTEM messages: centred footnote text. "Mine" is decided by
// message.fromId === the session user's id — never by comparing display
// names. A teammate's message (UX phase B6: fromSide is the viewer's side,
// fromId someone else's) sits on the viewer's side too, with their company
// name over it (src/lib/project-team.ts messagePlacement). Every bubble
// carries its clock time; a separator marks each local calendar day. The
// live offer or booking is the design's booking card inside the log. Reply
// chips show only above an empty composer.
//
// Editing and deleting (server #84, src/lib/message-edit.ts): a long press on
// the viewer's own message opens the message menu: Reply, Edit (only while
// the server's editableUntil is ahead, so never on an older server) and
// Delete (asks first, destructive). The other side's message still quotes
// at once on a long press. Edit puts the text in the composer under an
// "Editing message" strip with Cancel; Send saves it. A deleted message is
// the muted "This message was deleted" bubble with no actions, an edited
// one says "Edited" by its time. The poll also asks for the messages
// changed since the last it saw (changedSince), once the server has shown
// it knows the fields.
//
// Sanitization footnote: when a sent message returns a sanitization
// report, render a one-line caption below that bubble explaining what
// was redacted. Only the sender sees the footnote. The contact rule itself
// is one Notice at the start of the conversation.
// =============================================================================

const POLL_INTERVAL_MS = 8_000;
const MESSAGE_PAGE_SIZE = 50;

/** Delay before the second reload after an unblock (see useProducerBlock). */
const UNBLOCK_REOPEN_REFRESH_MS = 1200;

type ThreadLoad =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; thread: ThreadDetailView };

/** A message as the chat holds it: the server's, or one only on this device yet (src/lib/chat-outbox.ts). */
type MessageItem = ChatItem;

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
  // N-3: a block closes the conversation. Lock the composer the moment the
  // block lands, then reload so the lock bar carries the server's state.
  // Simplification step 2: an unblock reopens nothing (the thread and any
  // booking stay as the block left them); the reloads after it only pick
  // up whatever the server now says.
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
  // One draft per thread: the same screen can take another thread's id, and
  // a draft (or a refused message coming back) never crosses to it.
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const body = id ? (drafts[id] ?? '') : '';
  const setDraft = useCallback((threadId: string, text: string) => {
    setDrafts((prev) => (prev[threadId] === text ? prev : { ...prev, [threadId]: text }));
  }, []);
  const setBody = useCallback((text: string) => {
    if (id) setDraft(id, text);
  }, [id, setDraft]);
  // As of now, for a send's outcome that arrives later.
  const draftsRef = useRef(drafts);
  useEffect(() => {
    draftsRef.current = drafts;
  }, [drafts]);
  // The message being replied to, shown above the composer until sent.
  // Held with the thread it belongs to, so opening another thread (the same
  // screen with a new id) never carries a quote across.
  const [reply, setReply] = useState<{ threadId: string; quote: MessageQuote } | null>(null);
  const quote = reply !== null && reply.threadId === id ? reply.quote : null;
  /** Clear the quote, but only if it is still the one with this id (a newer pick stays). */
  const clearQuote = useCallback((quoteId?: string) => {
    setReply((prev) => (prev === null || quoteId === undefined || prev.quote.id === quoteId ? null : prev));
  }, []);
  // The viewer's own message being edited in the composer, with its new
  // text. Held with its thread like the quote. The draft stays as it was
  // and comes back when editing ends.
  const [editDraft, setEditDraft] = useState<{ threadId: string; messageId: string; text: string } | null>(null);
  const editing = editDraft !== null && editDraft.threadId === id ? editDraft : null;
  const [savingEdit, setSavingEdit] = useState(false);
  // Inline booking-action state: which mutation is in flight, and whether
  // the reason-capture modal is open (decline/cancel both need a reason).
  const [busyAction, setBusyAction] = useState<BookingBusyAction>(null);
  const [reasonMode, setReasonMode] = useState<BookingReasonMode>(null);
  // T-21: the ticket's Accept opens the confirmation sheet first.
  const [acceptOpen, setAcceptOpen] = useState(false);
  // Producer "send booking offer" sheet.
  const [offerSheetOpen, setOfferSheetOpen] = useState(false);
  const [sendingOffer, setSendingOffer] = useState(false);
  // The server's refusal of the usage rights, under the field until edited.
  const [offerUsageError, setOfferUsageError] = useState<UsageTermsIssue | null>(null);
  // The signed-in user's id — the ONLY reliable "is this bubble mine" test.
  // MessageView.fromId is the sender's user id (null for SYSTEM).
  const session = useSession();
  const myUserId = session.status === 'signed-in' ? session.pair.user.id : null;
  // Producers read the 409 codes in their own words (offers, blocks).
  const errorAudience = apiErrorAudienceFor(
    session.status === 'signed-in' ? session.pair.user.role : undefined,
  );
  // The Conversation sheet's Report conversation.
  const [reportOpen, setReportOpen] = useState(false);
  const entries = useMemo(() => withDaySeparators(messages), [messages]);
  const composerRef = useRef<TextInputInstance>(null);
  const knownIds = useRef<Set<string>>(new Set());
  // Sprint 6 polish: only animate bubbles that arrive AFTER first paint —
  // not the entire history when the screen mounts. We seed this set with
  // the initial fetch and check membership in the renderItem callback.
  const initialIdsRef = useRef<Set<string>>(new Set());
  // Edit and delete: the poll asks for the messages changed since this
  // server time, once the server has shown it knows the fields (an older
  // server never does, and gets no extra request).
  const changesSinceRef = useRef<string | null>(null);
  const changesSupportedRef = useRef(false);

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
      // Bubbles still only on this device (sending, failed) stay; one whose
      // stored copy is listed now (a lost answer) is sent.
      const reloaded = withOutgoing(msgs.items, outgoingFor(myUserId, id), id, myUserId);
      setMessages(reloaded.list);
      if (myUserId) {
        for (const copy of reloaded.claimed) settleChatMessage(myUserId, id, copy.clientKey, copy.message);
      }
      setOlderCursor(msgs.nextCursor);
      knownIds.current = new Set(msgs.items.map((m) => m.id));
      changesSinceRef.current = nextChangedSince(null, msgs.items);
      changesSupportedRef.current = supportsMessageChanges(msgs.items);
      // Snapshot the ids that exist at first paint so they render
      // without arrival animation. Anything added later (poll +
      // own-send) animates in.
      // Bubbles left sending or failed from an earlier visit are there already.
      initialIdsRef.current = new Set([
        ...msgs.items.map((m) => m.id),
        ...outgoingFor(myUserId, id).map((m) => m.id),
      ]);
      // Mark caller's side read on entry (best-effort; ignore errors). The
      // server marks this chat's notifications read too: the bell, the
      // notifications list and the app badge catch up.
      void markThreadRead(id).then(afterThreadRead, () => undefined);
    } catch (err) {
      const message =
        apiErrorCopy(err, t, { fallbackKey: 'messaging.errors.loadThread', audience: errorAudience });
      setThreadLoad({ status: 'error', message });
    }
  }, [errorAudience, id, myUserId, t]);
  useEffect(() => {
    loadInitialRef.current = loadInitial;
  }, [loadInitial]);

  const pollNewMessages = useCallback(async () => {
    if (!id) return;
    try {
      // Piggybacked on the same tick: the bubbles edited or deleted since the
      // last change seen. Its failure never stops the new messages.
      const since = changesSupportedRef.current ? changesSinceRef.current : null;
      const [result, changes] = await Promise.all([
        listThreadMessages(id, { limit: 20 }),
        since ? listChangedMessages(id, since).catch(() => null) : Promise.resolve(null),
      ]);
      if (!changesSupportedRef.current && supportsMessageChanges(result.items)) {
        changesSupportedRef.current = true;
        changesSinceRef.current = nextChangedSince(changesSinceRef.current, result.items);
      }
      if (changes && changes.items.length > 0) {
        // Only the changes move the cursor: a new message's time could pass
        // an edit this request did not see yet.
        changesSinceRef.current = nextChangedSince(changesSinceRef.current, changes.items);
        setMessages((prev) => mergeChangedMessages(prev, changes.items));
        // The message being edited was deleted (on another device): stop.
        const gone = new Set(changes.items.filter(isDeletedMessage).map((m) => m.id));
        setEditDraft((prev) => (prev !== null && gone.has(prev.messageId) ? null : prev));
      }
      // Merge any messages we don't already know about. listThreadMessages
      // returns newest-first, so we prepend new entries (FlatList is
      // inverted so prepend = visually-bottom new bubble). A bubble's stored
      // copy (by its clientMessageId) turns that bubble into the sent
      // message in place, so it never shows twice (chat-outbox.ts,
      // admitPolled).
      const { admitted: fresh, claimed } = admitPolled(
        result.items,
        knownIds.current,
        myUserId,
        outgoingFor(myUserId, id),
      );
      fresh.forEach((m) => knownIds.current.add(m.id));
      claimed.forEach((copy) => knownIds.current.add(copy.message.id));
      if (myUserId) {
        for (const copy of claimed) settleChatMessage(myUserId, id, copy.clientKey, copy.message);
      }
      if (fresh.length > 0) {
        setMessages((prev) => mergePolled(prev, fresh));
        // Also re-mark read since the user is actively viewing
        void markThreadRead(id).then(afterThreadRead, () => undefined);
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
  }, [id, myUserId]);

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
  }, [setBody]);

  // The floating band (reply chips and composer): its height pads the
  // list's newest end, so the last message rests above the composer and
  // the rest scroll beneath its glass. A one-line composer until measured.
  const [composerBandHeight, setComposerBandHeight] = useState(
    COMPOSER_MIN_HEIGHT + 2 * COMPOSER_PADDING + COMPOSER_BAND_PADDING_TOP + COMPOSER_BAND_PADDING_BOTTOM,
  );
  const onComposerBandLayout = useCallback((e: LayoutChangeEvent) => {
    const next = Math.round(e.nativeEvent.layout.height);
    setComposerBandHeight((prev) => (prev === next ? prev : next));
  }, []);

  // Sends live in src/store/chat-sends.ts, per account and thread, so they go
  // on after this screen is left and a failed one is here on return. This
  // screen shows the thread's bubbles and, while it shows that thread, hears
  // how each send ended. Refs: an outcome can land after the screen moved to
  // another thread.
  const shownThreadRef = useRef(id);
  useEffect(() => {
    shownThreadRef.current = id;
  }, [id]);
  const outcomeDeps = useRef({ t, toast, errorAudience, setDraft });
  useEffect(() => {
    outcomeDeps.current = { t, toast, errorAudience, setDraft };
  }, [errorAudience, setDraft, t, toast]);

  useEffect(() => {
    if (!myUserId) return undefined;
    const onChange = (change: SendsChange) => {
      const threadId = shownThreadRef.current;
      if (!threadId) return;
      if (change.userId !== null && (change.userId !== myUserId || change.threadId !== threadId)) return;
      const outcome = change.outcome;
      if (outcome?.type === 'sent') knownIds.current.add(outcome.message.id);
      setMessages((prev) =>
        syncOutgoing(
          outcome?.type === 'sent' ? settleSent(prev, outcome.clientKey, outcome.message) : prev,
          outgoingFor(myUserId, threadId),
        ),
      );
      // A refusal touches only its own thread, and only while it is the one
      // on screen (refusalPlan); otherwise the bubble stays failed there.
      const plan = refusalPlan(change, threadId, (thread) => draftsRef.current[thread] ?? '');
      if (plan.kind === 'none' || outcome?.type !== 'failed' || !outcome.refusal) return;
      const { t: tr, toast: toaster, errorAudience: audience, setDraft: putDraft } = outcomeDeps.current;
      const sent = outgoingFor(myUserId, threadId).find((m) => m._clientKey === outcome.clientKey)?._outgoing;
      if (plan.kind === 'to-composer' && sent) {
        // The words come back to be reworded: without the quote when the
        // quote was what was refused (another thread's, or a SYSTEM line).
        removeChatMessage(myUserId, threadId, outcome.clientKey);
        putDraft(threadId, sent.body);
        const quoteBack = sent.quote;
        if (plan.keepQuote && quoteBack) {
          setReply((prev) => (prev !== null && prev.threadId === threadId ? prev : { threadId, quote: quoteBack }));
        }
      }
      if (plan.kind === 'close') {
        // A block between the two sides closes the conversation: show it the
        // way a closed thread reads rather than as a failed send, then reload
        // so the lock bar carries the server's reason. The bubble goes: it
        // can never be sent here.
        removeChatMessage(myUserId, threadId, outcome.clientKey);
        setThreadLoad((prev) =>
          prev.status === 'ready' && prev.thread.id === threadId
            ? { ...prev, thread: { ...prev.thread, state: 'CLOSED' as const } }
            : prev,
        );
        void loadInitialRef.current();
      }
      // Say why (MESSAGE_ONLY_CONTACT, the block, the quote).
      if (outcome.refusal.kind === 'reply-target') {
        toaster.showError(tr(replyRefusalCopyKey(outcome.refusal.reason)));
      } else {
        toaster.showServerError(
          apiErrorCopy(outcome.error, tr, { fallbackKey: 'messaging.errors.sendFailed', audience }),
        );
      }
    };
    return subscribeChatSends(onChange);
  }, [myUserId]);

  // Send: the bubble shows at once and the composer (and the quote) clear,
  // so the next message can be typed straight away. QA 2026-11-02: a
  // redacted send raises no toast; the note under the bubble says it once.
  const onSend = useCallback(() => {
    if (!id || !myUserId || threadLoad.status !== 'ready') return;
    const trimmed = body.trim();
    if (trimmed.length === 0) return;
    const sentQuote = quote;
    const clientKey = newClientKey();
    const fromSide = threadLoad.thread.counterparty.role === 'PRODUCER' ? 'TALENT' : 'PRODUCER';
    setDraft(id, '');
    if (sentQuote) clearQuote(sentQuote.id);
    sendChatMessage(
      myUserId,
      optimisticMessage({
        clientKey,
        threadId: id,
        body: trimmed,
        quote: sentQuote,
        fromId: myUserId,
        fromSide,
        // Made once, here, and sent with every try.
        clientMessageId: newClientMessageId(),
      }),
    );
  }, [body, clearQuote, id, myUserId, quote, setDraft, threadLoad]);

  // Try again sends the same words (and quote) once more; Remove drops the
  // bubble. Both only for a bubble that never reached the server.
  const retrySend = useCallback(
    (item: MessageItem) => {
      if (myUserId && item._clientKey) retryChatMessage(myUserId, item.threadId, item._clientKey);
    },
    [myUserId],
  );
  const removeFailed = useCallback(
    (item: MessageItem) => {
      if (myUserId && item._clientKey) removeChatMessage(myUserId, item.threadId, item._clientKey);
    },
    [myUserId],
  );

  // ---------------------------------------------------------------------------
  // Edit and delete the viewer's own message (src/lib/message-edit.ts)
  // ---------------------------------------------------------------------------

  // Edit: the message's text goes into the composer, caret at the end, under
  // the "Editing message" strip. The draft waits until editing ends.
  const startEdit = useCallback(
    (message: MessageItem) => {
      if (!id) return;
      setEditDraft({ threadId: id, messageId: message.id, text: message.body });
      composerRef.current?.focus();
      requestAnimationFrame(() => {
        const caret = caretAtEnd(message.body);
        composerRef.current?.setSelection(caret.start, caret.end);
      });
    },
    [id],
  );
  const setEditText = useCallback((text: string) => {
    setEditDraft((prev) => (prev === null ? prev : { ...prev, text }));
  }, []);
  const cancelEdit = useCallback(() => setEditDraft(null), []);
  /** Stop offering Edit on a message the server will no longer let be edited. */
  const closeEditWindow = useCallback((messageId: string) => {
    setMessages((prev) => prev.map((m) => (m.id === messageId && m.editableUntil ? { ...m, editableUntil: null } : m)));
  }, []);

  // Send while editing saves the edit. The composer keeps the words until
  // the server has them; a refusal that can never go through (the window
  // closed, the message is gone) ends editing, anything else keeps the
  // words to try again.
  const saveEdit = useCallback(async () => {
    if (!editing || savingEdit) return;
    const trimmed = editing.text.trim();
    if (trimmed.length === 0) return;
    const { threadId, messageId } = editing;
    const held = messages.find((m) => m.id === messageId);
    if (held && held.body === trimmed) {
      setEditDraft(null);
      return;
    }
    setSavingEdit(true);
    try {
      const updated = await editThreadMessage(threadId, messageId, { body: trimmed });
      if (shownThreadRef.current === threadId) setMessages((prev) => mergeChangedMessages(prev, [updated]));
      setEditDraft((prev) => (prev !== null && prev.messageId === messageId ? null : prev));
    } catch (err) {
      if (isEditRouteMissing(err)) {
        toast.showInfo(t(MESSAGE_EDIT_COPY_KEYS.notAvailable));
      } else {
        toast.showError(apiErrorCopy(err, t, { fallbackKey: 'messaging.edit.errors.editFailed', audience: errorAudience }));
      }
      if (editRefusalEndsEditing(err)) {
        setEditDraft((prev) => (prev !== null && prev.messageId === messageId ? null : prev));
        closeEditWindow(messageId);
      }
    } finally {
      setSavingEdit(false);
    }
  }, [closeEditWindow, editing, errorAudience, messages, savingEdit, t, toast]);

  // Delete: no time limit, also in a closed chat. On an older server (no
  // route) it says "not available yet" and changes nothing.
  const deleteMessage = useCallback(
    async (message: MessageItem) => {
      try {
        const deleted = await deleteThreadMessage(message.threadId, message.id);
        if (shownThreadRef.current === message.threadId) setMessages((prev) => mergeChangedMessages(prev, [deleted]));
        setEditDraft((prev) => (prev !== null && prev.messageId === message.id ? null : prev));
        clearQuote(message.id);
      } catch (err) {
        if (isEditRouteMissing(err)) {
          toast.showInfo(t(MESSAGE_EDIT_COPY_KEYS.notAvailable));
        } else {
          toast.showError(
            apiErrorCopy(err, t, { fallbackKey: 'messaging.edit.errors.deleteFailed', audience: errorAudience }),
          );
        }
      }
    },
    [clearQuote, errorAudience, t, toast],
  );
  // Asks first: the other side sees "This message was deleted" too. The
  // question follows a long press or a menu, so on iOS it rises from the
  // bottom centre (DESIGN.md, Materials).
  const confirmDelete = useCallback(
    (message: MessageItem) => {
      confirmSheet.show({
        title: t('messaging.edit.deleteConfirm.title'),
        message: t('messaging.edit.deleteConfirm.message'),
        actions: [
          {
            label: t('messaging.edit.deleteConfirm.cta'),
            variant: 'destructive',
            onPress: () => void deleteMessage(message),
          },
        ],
        cancelLabel: t('common.cancel'),
      });
    },
    [confirmSheet, deleteMessage, t],
  );

  // Pin / unpin from the options sheet: the header's state flips at once and
  // goes back, with a toast, if the server refuses.
  const togglePin = useCallback(async () => {
    if (!id || threadLoad.status !== 'ready') return;
    const before = threadLoad.thread;
    const pin = before.pinned !== true;
    const setPin = (source: Pick<ThreadDetailView, 'pinned' | 'pinnedAt'>) =>
      setThreadLoad((prev) =>
        prev.status === 'ready'
          ? { ...prev, thread: { ...prev.thread, pinned: source.pinned, pinnedAt: source.pinnedAt } }
          : prev,
      );
    setPin(pinFields(before, pin, new Date().toISOString()));
    try {
      setPin(pin ? await pinThread(id) : await unpinThread(id));
    } catch (err) {
      setPin(before);
      toast.showError(
        apiErrorCopy(err, t, {
          fallbackKey: pin ? 'messaging.pin.errors.pin' : 'messaging.pin.errors.unpin',
          audience: errorAudience,
        }),
      );
    }
  }, [errorAudience, id, t, threadLoad, toast]);

  // Producer side: the project, read for the role's pay on the offer sheet
  // and the viewer's permission on it (UX phase B6: only the owner pins).
  // Best-effort.
  const projectIdForPay =
    threadLoad.status === 'ready' &&
    threadLoad.thread.counterparty.role === 'TALENT'
      ? threadLoad.thread.context.projectId
      : null;
  // The role's pay, shown on the send-offer sheet (the booking snapshots it).
  const [offerPay, setOfferPay] = useState<OfferPay | null>(null);
  // The viewer's permission on the project, tagged with the project's id.
  const [projectAccess, setProjectAccess] = useState<{
    projectId: string;
    myPermission?: ProjectPermission;
  } | null>(null);
  // Bumped to read the project (and the permission) again after a refusal.
  const [projectRead, setProjectRead] = useState(0);
  const roleIdForPay =
    threadLoad.status === 'ready' ? threadLoad.thread.context.roleId : null;
  useEffect(() => {
    if (!projectIdForPay) return;
    let cancelled = false;
    void getProject(projectIdForPay)
      .then((project) => {
        if (cancelled) return;
        setProjectAccess({ projectId: projectIdForPay, myPermission: project.myPermission });
        const role = project.roles.find((r) => r.id === roleIdForPay);
        setOfferPay(role ? { payStatus: role.payStatus, payAmountEgp: role.payAmountEgp } : null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [projectIdForPay, roleIdForPay, projectRead]);

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  const goBack = () => safeBack(router, '/(tabs)/messages');

  if (threadLoad.status === 'loading') {
    return (
      <NavBarInset>
        <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: theme.bg }}>
          <ChatHeader />
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color={theme.text.secondary} />
          </View>
        </SafeAreaView>
      </NavBarInset>
    );
  }

  if (threadLoad.status === 'error') {
    return (
      <NavBarInset>
        <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: theme.bg }}>
          <ChatHeader />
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
                onPress={goBack}
              />
            </Stack>
          </View>
        </SafeAreaView>
      </NavBarInset>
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
  // "Has the viewer's side written anything" is what retires the canned
  // openers: a teammate's message counts too (UX phase B6), the same test
  // MessageBubble uses to decide alignment.
  const viewerHasSpoken = messages.some((m) => messagePlacement(m, viewerRole, myUserId).onViewerSide);
  // ON-SET Phase 2: archived threads are read-only — the composer gives
  // way to a single lock bar. `conversationStatus` is the canonical
  // signal; state/closedAt keep pre-Phase-2 closed threads locked too
  // (one bar, one copy — never both).
  // Simplification step 2: the talent who blocked reads "You blocked this
  // producer"; the producer only ever "This conversation is closed". A
  // closed thread offers no booking action and no way to the other side.
  const closeContext = { viewer: viewerRole, blockedByViewer: producerBlock.blocked };
  const lockKey = threadLockKey(thread, closeContext);
  const isArchived = lockKey !== null;
  const threadClosed = isThreadClosed(thread, closeContext);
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
      // A block closed the booking: say so, and re-read so its actions go.
      if (isBookingClosedError(err)) {
        setReasonMode(null);
        setAcceptOpen(false);
        void loadInitial();
      }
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
      anchor: OFFER_COMPLETE_ANCHOR,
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
  // UX phase B6: a teammate sends one only where their permission allows
  // it (OFFER_SEND). Without the project read there is nothing to gate on
  // and the server stays the judge, as for the pin below; a project without
  // myPermission is the owner's.
  const threadProject = projectAccess?.projectId === thread.context.projectId ? projectAccess : null;
  const canSendOffer =
    viewerRole === 'PRODUCER' &&
    (threadProject === null || projectAllows(threadProject, 'OFFER_SEND')) &&
    thread.applicationStatus === 'SHORTLISTED' &&
    (thread.booking == null ||
      thread.booking.status === 'DECLINED' ||
      thread.booking.status === 'CANCELLED');

  // A closed thread offers no way to the other side (Simplification step 2).
  const canOpenOtherSide = bookingActionsAllowed(thread.booking, threadClosed);

  // The header's avatar and name open the other side: the producer gets the
  // applicant, the talent the producer's profile (when the server sent it).
  const producerProfileId = thread.counterparty.role === 'PRODUCER' ? thread.counterparty.profileId : undefined;
  const openCounterparty = !canOpenOtherSide
    ? undefined
    : viewerRole === 'PRODUCER'
    ? () =>
        router.push({
          pathname: '/applications/[id]',
          params: { id: thread.context.applicationId },
        } as never)
    : producerProfileId
    ? () =>
        router.push({
          pathname: '/profiles/producer/[id]',
          params: { id: producerProfileId },
        } as never)
    : undefined;

  // The project bar opens what the conversation is about: the role for the
  // talent (the producer's page, so not from a closed thread), the project
  // for the producer (their own).
  const openContext =
    viewerRole === 'PRODUCER'
      ? () =>
          router.push({
            pathname: '/projects/[id]',
            params: { id: thread.context.projectId },
          } as never)
      : canOpenOtherSide
      ? () =>
          router.push({
            pathname: '/roles/[id]',
            params: { id: thread.context.roleId },
          } as never)
      : undefined;

  // What Report conversation names: the other side's profile when the
  // server sent its id, else their newest message. Without either there is
  // nothing to report and the row is left out.
  const newestTheirs = messages.find(
    (m) => m.kind === 'USER' && !messagePlacement(m, viewerRole, myUserId).onViewerSide,
  );
  const reportSubject: { type: ReportSubjectType; id: string } | null = thread.counterparty.profileId
    ? {
        type: thread.counterparty.role === 'PRODUCER' ? 'PRODUCER_PROFILE' : 'TALENT_PROFILE',
        id: thread.counterparty.profileId,
      }
    : newestTheirs
    ? { type: 'MESSAGE', id: newestTheirs.id }
    : null;

  // The Conversation sheet (the design's "…" menu): Pin / Unpin for the
  // talent and the project's owner (a teammate's pin is the owner's inbox
  // state, so they get none); Project details; the producer's Send an offer
  // (it used to sit behind a + in the composer); Report conversation; and,
  // last, Block / Unblock for the talent when the server sent the
  // producer's profile id.
  const pinAllowed = threadPinAllowed(viewerRole, threadProject);
  const contextLine = [isolate(thread.context.projectTitle), isolate(thread.context.roleTitle)].join(' · ');
  const offerActions = isArchived
    ? []
    : quickActionKeys({ viewerRole, conversationStatus: thread.conversationStatus, canSendOffer });
  const menuActions: ConfirmSheetAction[] = [
    ...(pinAllowed
      ? [
          {
            label: thread.pinned ? t('messaging.pin.unpin') : t('messaging.pin.pin'),
            icon: 'pin' as const,
            onPress: () => void togglePin(),
          },
        ]
      : []),
    ...(openContext
      ? [{ label: t('messaging.menu.projectDetails'), detail: contextLine, icon: 'folder' as const, onPress: openContext }]
      : []),
    ...offerActions.map((key) => ({
      label: t(`messaging.quickAction.${key}`),
      icon: 'paperplane' as const,
      onPress: () => setOfferSheetOpen(true),
    })),
    ...(reportSubject
      ? [{ label: t('messaging.menu.report'), icon: 'flag' as const, onPress: () => setReportOpen(true) }]
      : []),
    ...(blockableProducerId
      ? [
          {
            label: producerBlock.blocked ? t('block.unblockCta') : t('block.blockCta'),
            icon: 'hand.raised' as const,
            variant: 'destructive' as const,
            onPress: () => producerBlock.requestToggle(thread.counterparty.displayName),
          },
        ]
      : []),
  ];
  // The menu grows from the header's "…" button. Each choice puts the
  // keyboard away first: it would otherwise sit over the sheet it opens.
  const threadMenuActions = menuActions.map((action) => ({
    ...action,
    onPress: () => {
      Keyboard.dismiss();
      action.onPress?.();
    },
  }));

  // Long press (or the screen reader's Reply) on a USER message quotes it
  // above the composer. SYSTEM lines and a locked thread offer no reply.
  const startReply = (message: MessageItem) => {
    // A teammate's message is the viewer's side too (UX phase B6).
    const side = messagePlacement(message, viewerRole, myUserId).onViewerSide
      ? viewerRole
      : thread.counterparty.role;
    const next = quoteOf(message, side);
    if (!next) return;
    // A reply is a new message: it ends an edit in progress.
    setEditDraft(null);
    setReply({ threadId: thread.id, quote: next });
    void Haptics.selectionAsync().catch(() => undefined);
    composerRef.current?.focus();
  };

  // A long press on a bubble, or the screen reader's action on it. The
  // other side's message offers only Reply, so it quotes at once as before;
  // the viewer's own opens the message menu (Reply, Edit while the server
  // allows it, Delete) on the bottom-sheet menu the chat's other long-press
  // menus use.
  const runBubbleAction = (action: BubbleAction, message: MessageItem) => {
    if (action === 'reply') startReply(message);
    else if (action === 'edit') startEdit(message);
    else confirmDelete(message);
  };
  const bubbleActionLabel = (action: BubbleAction) =>
    action === 'reply'
      ? t('messaging.reply.action')
      : action === 'edit'
        ? t('messaging.edit.edit')
        : t('messaging.edit.delete');
  const openBubbleMenu = (message: MessageItem) => {
    // Read now, so Edit goes once the 15 minutes have passed.
    const actions = bubbleActions(message, { myUserId, chatOpen: !isArchived });
    const [only] = actions;
    if (only === undefined) return;
    if (!bubbleNeedsMenu(actions)) {
      runBubbleAction(only, message);
      return;
    }
    void Haptics.selectionAsync().catch(() => undefined);
    confirmSheet.show({
      presentation: 'menu',
      title: t('messaging.edit.menuTitle'),
      cancelLabel: t('common.cancel'),
      actions: actions.map((action) => ({
        label: bubbleActionLabel(action),
        icon: BUBBLE_ACTION_ICONS[action],
        ...(action === 'delete' ? { variant: 'destructive' as const } : null),
        onPress: () => runBubbleAction(action, message),
      })),
    });
  };

  // The quote in the composer reads "deleted" once its message is deleted.
  const quotedNowDeleted = (q: MessageQuote): MessageQuote => {
    const held = messages.find((m) => m.id === q.id);
    return held && isDeletedMessage(held) && q.deleted !== true ? { ...q, deleted: true } : q;
  };

  const closeOfferSheet = () => {
    setOfferSheetOpen(false);
    setOfferUsageError(null);
  };

  // B8: the thread's offer takes usage rights but no Reply by day; each key
  // is sent only when set (offer-extras.ts), the B5 offer tick with them.
  const handleSendOffer = async (offer: { note: string; usageTerms: string; consents: ConsentItem[] | undefined }) => {
    if (sendingOffer) return;
    setSendingOffer(true);
    try {
      await issueBooking(
        thread.context.applicationId,
        issueBookingBody({ note: offer.note, replyBy: null, usageTerms: offer.usageTerms, consents: offer.consents }),
      );
      closeOfferSheet();
      await loadInitial();
    } catch (err) {
      const usageIssue = offerFieldErrors(err)?.usageTerms;
      if (usageIssue) {
        setOfferUsageError(usageIssue);
        return;
      }
      // B6: the permission changed under the sheet; close it and read again.
      if (isProjectTeamRefusal(err)) {
        closeOfferSheet();
        setProjectRead((n) => n + 1);
      }
      toast.showServerError(
        apiErrorCopy(err, t, { fallbackKey: 'offerCard.sendOfferFailed', audience: errorAudience }),
      );
    } finally {
      setSendingOffer(false);
    }
  };

  return (
    <NavBarInset>
      <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: theme.bg }}>
        {/* The native bar: the system Back (the edge swipe stays), the other
            side's photo and name as its title, the options menu trailing. */}
        <ChatHeader
          thread={thread}
          viewerRole={viewerRole}
          onOpenCounterparty={openCounterparty}
          // No button when the menu would be empty.
          menu={menuActions.length > 0 ? { title: t('messaging.menu.title'), actions: threadMenuActions } : undefined}
        />
        <ThreadContextBar thread={thread} viewerRole={viewerRole} onPress={openContext} />

        {/* The keyboard rule (DESIGN.md, Keyboard): the area shrinks above
            the keyboard and the composer, floating at its bottom over the
            list, rides on it. The SafeAreaView's bottom inset sits under the
            keyboard while it is open, so there is no double gap above the
            composer. */}
        <KeyboardAvoider>
          <View style={{ flex: 1 }}>
            <Animated.FlatList
              data={entries}
              inverted
              // The messages are a log region (ARIA `log`): assistive tech reads
              // what lands at its end as it arrives.
              role="log"
              accessibilityLabel={t('messaging.title')}
              // A sent bubble keeps its first key once it is the server's copy,
              // so it never remounts (or animates in a second time).
              keyExtractor={(entry: ChatListEntry<MessageItem>) =>
                entry.type === 'message' ? chatItemKey(entry.message) : entry.key
              }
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
                      {/* The design's booking card: the one place the chat
                          states the offer's or booking's status. */}
                      <BookingOfferCard
                        booking={thread.booking}
                        viewerRole={viewerRole}
                        actionable={!threadClosed}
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
                    placement={messagePlacement(item, viewerRole, myUserId)}
                    showRedactionNote={item.id === newestRedactedMineId}
                    theme={theme}
                    lang={lang}
                    animateOnMount={!initialIdsRef.current.has(item.id)}
                    // Only a message the server has can be quoted, edited or
                    // deleted; a deleted one offers nothing.
                    actions={bubbleActions(item, { myUserId, chatOpen: !isArchived }).map((action) => ({
                      name: action,
                      label: bubbleActionLabel(action),
                    }))}
                    onLongPress={() => openBubbleMenu(item)}
                    onAction={(action) => runBubbleAction(action, item)}
                    onRetry={item._outgoing?.status === 'failed' && !isArchived ? () => retrySend(item) : undefined}
                    onRemove={item._outgoing?.status === 'failed' ? () => removeFailed(item) : undefined}
                  />
                );
              }}
              contentContainerStyle={{
                paddingHorizontal: space[4],
                // Inverted: the top padding is the newest end, under the
                // floating composer, so the last message rests above it.
                paddingTop: space[3] + (isArchived ? 0 : composerBandHeight),
                paddingBottom: space[3],
                // Let the empty state fill + center within the viewport.
                ...(messages.length === 0 ? { flexGrow: 1 } : null),
              }}
              onEndReached={loadOlder}
              onEndReachedThreshold={0.4}
              ListEmptyComponent={
                // Inverted lists render their empty component upside down —
                // the scaleY flip un-mirrors it.
                <View style={{ flex: 1, justifyContent: 'center', transform: [{ scaleY: -1 }] }}>
                  <EmptyState variant="inline" message={t('messaging.startConversation')} />
                </View>
              }
              // The start of the conversation (the top of the inverted log):
              // older pages loading, or, once all is loaded, the contact rule
              // as the screen's one Notice. Q1 (P-37): once the booking is
              // accepted it says the masking has lifted instead.
              ListFooterComponent={
                loadingOlder ? (
                  <View style={{ paddingVertical: space[3] }}>
                    <ActivityIndicator color={theme.text.secondary} />
                  </View>
                ) : olderCursor === null && !isArchived ? (
                  <Notice
                    style={{ marginBottom: space[3] }}
                    message={
                      contactSharingOpen ? t('messaging.contactSharingOpen') : t('messaging.contactRedactionRule')
                    }
                  />
                ) : undefined
              }
            />

            {/* The floating band: the reply chips and the composer, over the
                list's newest end. ON-SET Phase 9: the reply chips show only
                above an empty composer (the design). A quick reply FILLS the
                composer (caret at the end) and the chips go; it never sends, so
                the sender reads their own words first. */}
            {!isArchived ? (
              <View
                pointerEvents="box-none"
                onLayout={onComposerBandLayout}
                style={{ position: 'absolute', start: 0, end: 0, bottom: 0 }}
              >
                {/* No reply chips while editing: the chips start a new message. */}
                {editing ? null : (
                  <ChatQuickBar
                    replyContext={{
                      viewerRole,
                      conversationStatus: thread.conversationStatus,
                      viewerHasSpoken: viewerHasSpoken,
                    }}
                    draft={body}
                    onPickReply={fillComposer}
                  />
                )}
                {/* While editing, the composer holds the message's new text
                    under the "Editing message" strip, and Send saves it; the
                    draft and the quote come back when editing ends. */}
                <Composer
                  value={editing ? editing.text : body}
                  onChange={editing ? setEditText : setBody}
                  onSend={editing ? () => void saveEdit() : onSend}
                  disabled={false}
                  sending={editing !== null && savingEdit}
                  sendLabel={editing ? t('messaging.edit.save') : undefined}
                  inputRef={composerRef}
                  quoting={
                    editing ? (
                      <EditStrip
                        original={messages.find((m) => m.id === editing.messageId)?.body ?? ''}
                        onCancel={cancelEdit}
                      />
                    ) : quote ? (
                      <ReplyStrip
                        quote={quotedNowDeleted(quote)}
                        name={quote.fromId !== null && quote.fromId === myUserId ? null : thread.counterparty.displayName}
                        onCancel={() => clearQuote()}
                      />
                    ) : null
                  }
                  placeholder={t('messaging.composerPlaceholder')}
                />
              </View>
            ) : null}
          </View>

          {isArchived ? <ArchivedLockBar copyKey={lockKey ?? THREAD_LOCK_COPY_KEYS.archived} /> : null}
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
          usageServerIssue={offerUsageError}
          onUsageEdited={() => setOfferUsageError(null)}
          onClose={closeOfferSheet}
          onConfirm={(offer) => void handleSendOffer(offer)}
        />

        {reportSubject ? (
          <ReportSheet
            visible={reportOpen}
            subjectType={reportSubject.type}
            subjectId={reportSubject.id}
            subjectLabel={t('messaging.menu.reportLabel', { name: isolate(thread.counterparty.displayName) })}
            onClose={() => setReportOpen(false)}
          />
        ) : null}

        {blockableProducerId !== undefined ? <BlockProducerSheet {...producerBlock.sheetProps} /> : null}
      </SafeAreaView>
    </NavBarInset>
  );
}

// =============================================================================
// ChatHeader — the native bar (DESIGN.md, Navigation rules), as every pushed
// screen has: the system Back (Liquid Glass on iOS 26+, the solid Material
// header on Android), the "…" options menu trailing, and in the title's
// place the other side's photo and name. When their page can be opened the
// photo is that button (announced on its own); the name is the screen's
// header, never inside a button, so screen readers find it by heading.
// While the thread loads only Back shows. B7 (guardian switch on): with a
// guardian-managed child, the producer reads under the name who they are
// writing to: "Guardian-managed · via Mona". The child is never contacted.
// =============================================================================

const HEADER_AVATAR_SIZE = 32;
/** The photo's button fits the bar's height, still a full touch target. */
const HEADER_AVATAR_BOX = 44;
/** Room the title leaves for Back and the menu on each side of the bar. */
const HEADER_SIDE_ROOM = 96;
const HEADER_GLYPH_SIZE = 22;

function ChatHeader({
  thread,
  viewerRole,
  onOpenCounterparty,
  menu,
}: {
  thread?: ThreadDetailView;
  viewerRole?: 'TALENT' | 'PRODUCER';
  onOpenCounterparty?: () => void;
  menu?: { title: string; actions: ConfirmSheetAction[] };
}) {
  const { t } = useTranslation();
  const guardianMinors = useGuardianMinors();
  const guardianName =
    thread && viewerRole === 'PRODUCER' ? counterpartyGuardianName(thread.counterparty, guardianMinors) : null;
  const guardianLine = guardianName
    ? `${t('guardian.mark')} · ${t('guardian.via', { name: isolate(guardianName) })}`
    : null;
  const name = thread ? isolate(thread.counterparty.displayName) : '';
  const titleView = thread
    ? {
        key: [
          thread.id,
          name,
          thread.counterparty.avatarUrl ?? '',
          thread.counterparty.verified ? 1 : 0,
          guardianLine ?? '',
          onOpenCounterparty ? 1 : 0,
        ].join('§'),
        element: (
          <ChatTitle
            thread={thread}
            name={name}
            guardianLine={guardianLine}
            onOpenCounterparty={onOpenCounterparty}
          />
        ),
      }
    : undefined;
  return (
    <NativeHeader
      title={name}
      backFallback="/(tabs)/messages"
      titleView={titleView}
      items={[
        menu && {
          type: 'menu',
          label: t('block.moreA11y'),
          sf: 'ellipsis',
          glyph: (color) => <MoreIcon size={HEADER_GLYPH_SIZE} color={color} />,
          title: menu.title,
          actions: menu.actions,
        },
      ]}
    />
  );
}

/** The bar's title: the other side's photo (their page's button) and name. */
function ChatTitle({
  thread,
  name,
  guardianLine,
  onOpenCounterparty,
}: {
  thread: ThreadDetailView;
  name: string;
  guardianLine: string | null;
  onOpenCounterparty?: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const window = useWindowDimensions();
  const avatar = (
    <Avatar photoUrl={thread.counterparty.avatarUrl} name={thread.counterparty.displayName} size={HEADER_AVATAR_SIZE} />
  );
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[1],
        maxWidth: Math.max(0, window.width - 2 * HEADER_SIDE_ROOM),
      }}
    >
      {onOpenCounterparty ? (
        <Pressable
          onPress={onOpenCounterparty}
          accessibilityRole="button"
          accessibilityLabel={
            thread.counterparty.role === 'TALENT'
              ? [t('messaging.openApplicantA11y', { name }), guardianLine].filter(Boolean).join(', ')
              : t('messaging.openProducerA11y', { name })
          }
          style={({ pressed }) => ({
            width: HEADER_AVATAR_BOX,
            height: HEADER_AVATAR_BOX,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: HEADER_AVATAR_BOX / 2,
            backgroundColor: pressed ? theme.pressedFill : undefined,
          })}
        >
          {avatar}
        </Pressable>
      ) : (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {avatar}
        </View>
      )}
      <View style={{ flexShrink: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
          <Text variant="headline" numberOfLines={1} accessibilityRole="header" style={{ flexShrink: 1 }}>
            {name}
          </Text>
          {thread.counterparty.verified ? <VerifiedMark label={t('explore.verified')} /> : null}
        </View>
        {guardianLine ? (
          <Text variant="footnote" tone="secondary" compact numberOfLines={1}>
            {guardianLine}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

// =============================================================================
// ThreadContextBar — the project bar: what this conversation is about.
// -----------------------------------------------------------------------------
// The design's bar: a card under the header with a gold folder mark and
// "Project · Role" in bold gold ink on one line, ending with the drill-in
// chevron (mirrored in Arabic) when it leads somewhere: the role for the
// talent, the project for the producer. The status lives on the booking card
// in the log, said once.
// =============================================================================

const CONTEXT_BAR_RADIUS = 17;
const CONTEXT_BAR_INSET = 14;
const CONTEXT_ICON_SIZE = 18;

function ThreadContextBar({
  thread,
  viewerRole,
  onPress,
}: {
  thread: ThreadDetailView;
  viewerRole: 'TALENT' | 'PRODUCER';
  /** Opens the role (talent) or the project (producer); left out when there is nowhere to go. */
  onPress?: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { context } = thread;
  return (
    <Surface padding={0} cornerRadius={CONTEXT_BAR_RADIUS} style={{ marginHorizontal: CONTEXT_BAR_INSET }}>
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={
          !onPress
            ? undefined
            : viewerRole === 'PRODUCER'
            ? t('messaging.openProjectA11y', { project: isolate(context.projectTitle) })
            : t('messaging.openRoleA11y', { role: isolate(context.roleTitle) })
        }
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[3],
          minHeight: MIN_TOUCH_TARGET,
          paddingHorizontal: CONTEXT_BAR_INSET,
          paddingVertical: space[2],
          borderRadius: CONTEXT_BAR_RADIUS,
          backgroundColor: pressed ? theme.pressedFill : undefined,
        })}
      >
        <IconSymbol name="folder" size={CONTEXT_ICON_SIZE} color={theme.accentText} />
        <Text variant="subhead" weight="700" tone="accent" numberOfLines={1} uiDirection style={{ flex: 1 }}>
          {`${isolate(context.projectTitle)} · ${isolate(context.roleTitle)}`}
        </Text>
        {onPress ? <DisclosureChevron /> : null}
      </Pressable>
    </Surface>
  );
}

// =============================================================================
// MessageBubble — one message.
// -----------------------------------------------------------------------------
// The design's bubbles. Mine: amber with dark ink (the same in both themes),
// end-aligned. Theirs: the surface, start-aligned. The corner at the
// talker's end of the bottom edge tightens to mark direction (logical
// corners, so it follows RTL without a language check). The time sits inside
// the bubble at its end, with a tick on mine. SYSTEM events (applied,
// shortlisted, booked) read as centred footnote text, not pills; the day
// separator above carries their date.
//
// New bubbles fade and rise in (with Reduce Motion on they simply appear).
// Initial-render bubbles skip the animation (tracked by `animateOnMount`).
//
// UX B2: a reply draws its quote above its text (the excerpt on a faint
// wash with a gold rule on the start side). A long press on a USER bubble,
// or the screen reader's Reply action, quotes it in the composer.
// =============================================================================

const BUBBLE_RADIUS = 19;
const BUBBLE_TAIL_RADIUS = 5;
const BUBBLE_MAX_WIDTH = '84%';
const BUBBLE_ARRIVAL_DURATION = 220;
const BUBBLE_ARRIVAL_RISE = 8;
const QUOTE_RULE_WIDTH = 3;
const QUOTE_RADIUS = 5;
const SENT_TICK_SIZE = 11;
// The bubble's pressed fill waits this long after touch down, so scrolling
// the chat past a bubble never flashes it; a long press still shows it.
const BUBBLE_PRESS_DELAY_MS = 130;
const QUOTE_MAX_LINES = 3;
/** The message menu's icons (SF Symbols; Material on Android). */
const BUBBLE_ACTION_ICONS = { reply: 'arrow.uturn.backward', edit: 'pencil', delete: 'trash' } as const;

function MessageBubble({
  message,
  placement,
  showRedactionNote,
  theme,
  lang,
  animateOnMount,
  actions,
  onLongPress,
  onAction,
  onRetry,
  onRemove,
}: {
  message: MessageItem;
  placement: MessagePlacement;
  showRedactionNote: boolean;
  theme: ReturnType<typeof useTheme>;
  lang: 'en' | 'ar';
  animateOnMount: boolean;
  /** What the message offers (Reply, Edit, Delete), also as screen reader actions; empty for none. */
  actions: readonly { name: BubbleAction; label: string }[];
  /** A long press: Reply at once, or the message menu. Only used when there are actions. */
  onLongPress: () => void;
  /** The screen reader's action on the message. */
  onAction: (action: BubbleAction) => void;
  /** Send a failed message again. */
  onRetry?: () => void;
  /** Remove a failed message. */
  onRemove?: () => void;
}) {
  const { t } = useTranslation();
  // The system Reduce Motion setting stills it.
  const motionAllowed = useMotionAllowed();
  // Only bubbles added after first paint animate; the history never
  // "rains in" when the screen mounts.
  const arrives = animateOnMount && motionAllowed;
  const progress = useSharedValue(arrives ? 0 : 1);
  useEffect(() => {
    if (arrives) {
      progress.value = withTiming(1, {
        duration: BUBBLE_ARRIVAL_DURATION,
        easing: Easing.bezier(...motion.easing.emphasized),
      });
    }
  }, [arrives, progress]);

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

  // The viewer's side: their own messages and their teammates'.
  const isMine = placement.onViewerSide;
  const pressable = actions.length > 0;
  // Deleted: the app's own words, muted on the plain bubble, italic in
  // English (Arabic has no italic), with no quote and no actions.
  const deleted = isDeletedMessage(message);
  const edited = isEditedMessage(message);
  const bodyText = deleted ? t(MESSAGE_EDIT_COPY_KEYS.deleted) : message.body;
  const quoteText = message.replyTo && !deleted ? quoteLine(message.replyTo, t) : null;
  const mutedFace = lang === 'en' ? { fontFamily: latinItalicFontFamily() } : null;
  const editedLabel = edited ? t(MESSAGE_EDIT_COPY_KEYS.edited) : null;
  const tailCorner = isMine
    ? { borderBottomEndRadius: BUBBLE_TAIL_RADIUS }
    : { borderBottomStartRadius: BUBBLE_TAIL_RADIUS };
  const ink = deleted ? theme.text.secondary : isMine ? theme.bubbleMineInk : theme.text.primary;
  const timeInk = isMine && !deleted ? theme.bubbleMineInk : theme.text.secondary;
  // A message sent from this screen that the server does not have yet.
  const outgoing = message._outgoing?.status ?? null;
  const statusLabel =
    outgoing === 'sending'
      ? t('messaging.outgoing.sending')
      : outgoing === 'failed'
      ? t('messaging.outgoing.failed')
      : null;

  return (
    <Animated.View
      style={[
        {
          alignItems: isMine ? 'flex-end' : 'flex-start',
          marginVertical: space[1] + 2,
          gap: space[1],
        },
        animatedStyle,
      ]}
    >
      {placement.teammateName ? (
        <Text
          variant="footnote"
          tone="secondary"
          numberOfLines={1}
          style={{ maxWidth: BUBBLE_MAX_WIDTH, paddingHorizontal: space[1] }}
        >
          {isolate(placement.teammateName)}
        </Text>
      ) : null}
      <Pressable
        onLongPress={pressable ? onLongPress : undefined}
        unstable_pressDelay={BUBBLE_PRESS_DELAY_MS}
        accessible
        accessibilityLabel={[
          quoteText !== null ? t('messaging.reply.quoteA11y', { excerpt: isolate(quoteText) }) : null,
          isolate(bodyText),
          editedLabel,
          time,
          statusLabel,
        ]
          .filter(Boolean)
          .join('. ')}
        accessibilityActions={pressable ? actions.map(({ name, label }) => ({ name, label })) : undefined}
        onAccessibilityAction={(e) => {
          const picked = actions.find((action) => action.name === e.nativeEvent.actionName);
          if (picked) onAction(picked.name);
        }}
        // Pressed (a long press starting): the pressed fill, with ink text on
        // either side's bubble so the words stay readable.
        style={({ pressed }) => [
          {
            maxWidth: BUBBLE_MAX_WIDTH,
            backgroundColor:
              pressed && pressable
                ? theme.pressedFill
                : isMine && !deleted
                  ? theme.bubbleMine
                  : theme.surface,
            borderRadius: BUBBLE_RADIUS,
            paddingHorizontal: space[3] + 2,
            paddingTop: space[3] - 1,
            paddingBottom: space[2] - 1,
          },
          tailCorner,
        ]}
      >
        {({ pressed }) => {
          const textInk = pressed && pressable ? theme.text.primary : ink;
          const stampInk = pressed && pressable ? theme.text.secondary : timeInk;
          return (
            <>
              {message.replyTo && quoteText !== null ? (
                <View
                  style={{
                    marginBottom: space[2] - 1,
                    paddingVertical: space[1] + 2,
                    paddingHorizontal: space[2] + 1,
                    borderRadius: QUOTE_RADIUS,
                    backgroundColor: theme.bubbleQuote,
                    borderStartWidth: QUOTE_RULE_WIDTH,
                    borderStartColor: theme.accent,
                  }}
                >
                  <Text
                    variant="footnote"
                    numberOfLines={QUOTE_MAX_LINES}
                    style={[{ color: textInk }, message.replyTo.deleted === true ? mutedFace : null]}
                  >
                    {isolate(quoteText)}
                  </Text>
                </View>
              ) : null}
              <Text
                variant="body"
                style={[{ flexShrink: 1, color: textInk }, deleted ? mutedFace : null]}
                testID={deleted ? 'chat-message-deleted' : undefined}
              >
                {/* Typed text keeps its own direction (first-strong isolate). */}
                {isolate(bodyText)}
              </Text>
              {time ? (
                <View
                  // Read with the bubble above.
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    alignSelf: 'flex-end',
                    gap: 3,
                    marginTop: space[1],
                  }}
                >
                  {/* "Edited" by the time, in the time's ink. */}
                  {editedLabel ? (
                    <Text variant="footnote" style={{ color: stampInk }} testID="chat-message-edited">
                      {editedLabel}
                    </Text>
                  ) : null}
                  <Text variant="footnote" tabular style={{ color: stampInk }}>
                    {time}
                  </Text>
                  {/* Sending: a clock where the tick goes. Failed: neither;
                      the line under the bubble says so. A deleted message
                      has no tick. */}
                  {outgoing === 'sending' ? (
                    <SendingClock color={timeInk} />
                  ) : outgoing === null && isMine && !deleted ? (
                    <SentTick color={stampInk} />
                  ) : null}
                </View>
              ) : null}
            </>
          );
        }}
      </Pressable>
      {/* Sanitization feedback. Only ever shown to the SENDER: pointing the
          recipient at the gap just draws attention to it. A fresh send knows
          which kinds were removed and a reloaded one does not — Q1 (P-31,
          T-23) drops that distinction along with the two extra wordings.
          Naming "phone number, email" told the sender what they could see
          for themselves, and bought a second sentence that disagreed with
          the footer. */}
      {outgoing === 'failed' ? <FailedSendLine onRetry={onRetry} onRemove={onRemove} /> : null}
      {showRedactionNote ? (
        <Text
          variant="footnote"
          tone="secondary"
          align="end"
          style={{ maxWidth: BUBBLE_MAX_WIDTH, paddingHorizontal: space[1] }}
        >
          {t('messaging.contactRedactionRule')}
        </Text>
      ) : null}
    </Animated.View>
  );
}

/** While a message sends: a small clock where its sent tick will be. */
function SendingClock({ color: stroke }: { color: string }) {
  return (
    <Svg width={SENT_TICK_SIZE} height={SENT_TICK_SIZE} viewBox="0 0 24 24" fill="none">
      <Path d="M12 3.5a8.5 8.5 0 1 0 0 17a8.5 8.5 0 1 0 0-17z" stroke={stroke} strokeWidth={2.2} />
      <Path d="M12 7.5V12l3 2" stroke={stroke} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

// Each action's text is small; its touch area reaches 44 pt.
const FAILED_ACTION_SLOP = { top: 12, bottom: 12, left: 8, right: 8 };

/**
 * Under a message that did not send: "Not sent" in the error colour, then
 * Try again and Remove (the person's own bubble, so at its end).
 */
function FailedSendLine({ onRetry, onRemove }: { onRetry?: () => void; onRemove?: () => void }) {
  const { t } = useTranslation();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        justifyContent: 'flex-end',
        gap: space[3],
        maxWidth: BUBBLE_MAX_WIDTH,
        paddingHorizontal: space[1],
      }}
    >
      <Text variant="footnote" tone="danger" testID="chat-send-failed">
        {t('messaging.outgoing.failed')}
      </Text>
      {onRetry ? (
        <Pressable
          onPress={onRetry}
          hitSlop={FAILED_ACTION_SLOP}
          accessibilityRole="button"
          testID="chat-send-retry"
        >
          <Text variant="footnote" tone="accent" weight="600">
            {t('messaging.outgoing.retry')}
          </Text>
        </Pressable>
      ) : null}
      {onRemove ? (
        <Pressable
          onPress={onRemove}
          hitSlop={FAILED_ACTION_SLOP}
          accessibilityRole="button"
          testID="chat-send-remove"
        >
          <Text variant="footnote" tone="secondary" weight="600">
            {t('messaging.outgoing.remove')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** The sent tick after the time on the viewer's own bubble. */
function SentTick({ color: stroke }: { color: string }) {
  return (
    <Svg width={SENT_TICK_SIZE} height={SENT_TICK_SIZE} viewBox="0 0 24 24" fill="none">
      <Path d="M5 12.5l4.5 4.5L19 7.5" stroke={stroke} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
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

function ArchivedLockBar({ copyKey }: { copyKey: string }) {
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
          {t(copyKey)}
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
// ReplyStrip — the message being replied to, at the top of the composer pill.
// -----------------------------------------------------------------------------
// A reply arrow (mirrored in Arabic), who is quoted and the one-line excerpt,
// and "Cancel reply" (a 44 pt target), over a hairline that parts it from the
// text line below, inside the same pill (the design's quoting strip).
// =============================================================================

const REPLY_GLYPH_SIZE = 18;
const CANCEL_GLYPH_SIZE = 20;

function ReplyStrip({
  quote,
  name,
  onCancel,
}: {
  quote: MessageQuote;
  /** The other side's name; null when quoting the viewer's own message. */
  name: string | null;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const direction = useLayoutDirection();
  const who = name
    ? t('messaging.reply.toThem', { name: isolate(name) })
    : t('messaging.reply.toYou');
  const excerpt = quoteLine(quote, t);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[2],
        paddingStart: space[3],
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: theme.border,
      }}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={mirrorForDirection(direction)}
      >
        <ReplyGlyph size={REPLY_GLYPH_SIZE} color={theme.accentText} />
      </View>
      <View
        accessible
        accessibilityLabel={`${who}: ${isolate(excerpt)}`}
        style={{ flex: 1 }}
      >
        <Text variant="footnote" weight="600" tone="secondary" numberOfLines={1}>
          {who}
        </Text>
        <Text variant="footnote" tone="secondary" numberOfLines={1}>
          {isolate(excerpt)}
        </Text>
      </View>
      <Pressable
        onPress={onCancel}
        accessibilityRole="button"
        accessibilityLabel={t('messaging.reply.cancel')}
        style={({ pressed }) => ({
          width: MIN_TOUCH_TARGET,
          height: MIN_TOUCH_TARGET,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: MIN_TOUCH_TARGET / 2,
          backgroundColor: pressed ? theme.pressedFill : undefined,
        })}
      >
        <IconSymbol name="xmark.circle.fill" size={CANCEL_GLYPH_SIZE} color={theme.text.secondary} />
      </Pressable>
    </View>
  );
}

// =============================================================================
// EditStrip — the viewer's own message being edited, at the top of the
// composer pill, drawn like the ReplyStrip: a pencil, "Editing message" and
// the message as it was, and "Cancel editing" (a 44 pt target), over the
// same hairline.
// =============================================================================

function EditStrip({ original, onCancel }: { original: string; onCancel: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const title = t('messaging.edit.editing');
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[2],
        paddingStart: space[3],
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: theme.border,
      }}
    >
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <IconSymbol name="pencil" size={REPLY_GLYPH_SIZE} color={theme.accentText} />
      </View>
      <View
        accessible
        accessibilityLabel={original ? `${title}: ${isolate(original)}` : title}
        style={{ flex: 1 }}
        testID="chat-editing"
      >
        <Text variant="footnote" weight="600" tone="secondary" numberOfLines={1}>
          {title}
        </Text>
        {original ? (
          <Text variant="footnote" tone="secondary" numberOfLines={1}>
            {isolate(original)}
          </Text>
        ) : null}
      </View>
      <Pressable
        onPress={onCancel}
        accessibilityRole="button"
        accessibilityLabel={t('messaging.edit.cancel')}
        testID="chat-edit-cancel"
        style={({ pressed }) => ({
          width: MIN_TOUCH_TARGET,
          height: MIN_TOUCH_TARGET,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: MIN_TOUCH_TARGET / 2,
          backgroundColor: pressed ? theme.pressedFill : undefined,
        })}
      >
        <IconSymbol name="xmark.circle.fill" size={CANCEL_GLYPH_SIZE} color={theme.text.secondary} />
      </Pressable>
    </View>
  );
}

// =============================================================================
// Composer — the design's one capsule: the reply being quoted (if any) on
// top, then the text line and the gold send disc with its up arrow, in the
// same glass (ComposerCapsule). It floats over the conversation at the
// bottom of the KeyboardAvoider, so it rides on the keyboard and the
// messages scroll beneath it (the list pads its newest end by its height).
// =============================================================================

const COMPOSER_MAX_HEIGHT = 110;
/** The floating band's room above the capsule (the chips' hit area tucks into it) and below it. */
const COMPOSER_BAND_PADDING_TOP = space[1];
const COMPOSER_BAND_PADDING_BOTTOM = space[2];

function Composer({
  value,
  onChange,
  onSend,
  disabled,
  placeholder,
  inputRef,
  quoting,
  sending = false,
  sendLabel,
}: {
  value: string;
  onChange: (s: string) => void;
  onSend: () => void;
  disabled: boolean;
  placeholder: string;
  inputRef?: React.RefObject<TextInputInstance | null>;
  /** The reply being quoted, or the "Editing message" strip, drawn at the top of the pill. */
  quoting?: React.ReactNode;
  /** An edit is being saved: the send disc shows it and takes no second tap. */
  sending?: boolean;
  /** The send disc's label for screen readers ("Save edit" while editing). */
  sendLabel?: string;
}) {
  const { i18n } = useTranslation();
  const locale = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(locale);
  const direction = useLayoutDirection();
  const canSend = !disabled && !sending && value.trim().length > 0;
  // Send clears the box at once and the message goes on in its bubble, so
  // the field always takes typing: nothing a later answer does clears it.
  const type = typography.scale.body;
  return (
    <View
      style={{
        paddingHorizontal: COMPOSER_SIDE_INSET,
        paddingTop: COMPOSER_BAND_PADDING_TOP,
        paddingBottom: COMPOSER_BAND_PADDING_BOTTOM,
        // The reply chips above tuck their lower hit area into this row's
        // top padding; let those taps through to them.
        pointerEvents: 'box-none',
      }}
    >
      <ComposerCapsule cornerRadius={COMPOSER_RADIUS} style={{ padding: COMPOSER_PADDING }}>
        {quoting}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
          <TextInput
            ref={inputRef}
            value={value}
            onChangeText={onChange}
            accessibilityState={{ disabled }}
            placeholder={placeholder}
            placeholderTextColor={theme.text.tertiary}
            accessibilityLabel={placeholder}
            multiline
            // react-native-web renders a multiline field as a 2-row textarea;
            // start it at one row like the native field.
            {...(Platform.OS === 'web' ? ({ rows: 1 } as object) : null)}
            editable={!disabled}
            style={{
              flex: 1,
              minHeight: COMPOSER_MIN_HEIGHT,
              maxHeight: COMPOSER_MAX_HEIGHT,
              paddingVertical: space[2] + 2,
              paddingHorizontal: space[3],
              color: theme.text.primary,
              fontFamily: fontFamilyFor(locale, type.weight),
              fontSize: type.size,
              lineHeight: locale === 'en' ? type.lineHeight : type.arLineHeight,
              textAlign: inputTextAlign(direction),
              // Multiline: text from the top (Android).
              textAlignVertical: 'top',
            }}
          />
          <SendButton onPress={onSend} canSend={canSend} sending={sending} label={sendLabel} />
        </View>
      </ComposerCapsule>
    </View>
  );
}

// =============================================================================
// SendOfferSheet — producer issues a booking offer from inside the thread.
// -----------------------------------------------------------------------------
// Modal grammar: Make an offer keeps one big footer button; Cancel leads the
// sheet's bar. Pay terms are NOT edited here — they come from the role and
// freeze at issue time (said once, under the terms). The producer can attach
// an optional note (e.g. a shoot-date confirmation) and optional Usage rights
// (B8, the same field as the applicant screen's sheet). No Reply by day here.
// The draft is cleared when the sheet closes, not on Send, so a refused usage
// text stays in the box under its error.
// =============================================================================

function SendOfferSheet({
  visible,
  busy,
  roleTitle,
  projectTitle,
  pay,
  usageServerIssue,
  onUsageEdited,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  busy: boolean;
  roleTitle: string;
  projectTitle: string;
  pay: OfferPay | null;
  /** The server's refusal of the usage rights, until the field is edited. */
  usageServerIssue: UsageTermsIssue | null;
  onUsageEdited: () => void;
  onClose: () => void;
  onConfirm: (offer: { note: string; usageTerms: string; consents: ConsentItem[] | undefined }) => void;
}) {
  const { t } = useTranslation();
  const [note, setNote] = useState('');
  const [usageTerms, setUsageTerms] = useState('');
  // Contract B5: "ON-SET does not handle payments or contracts"; Send waits for it.
  const offerTick = useConsentTicks(CONSENT_TICKS_FOR.offer);

  // The draft and the tick clear whenever the sheet closes (cancel or a sent
  // offer), never on a failed send, so a retry keeps them.
  const [wasVisible, setWasVisible] = useState(visible);
  if (wasVisible !== visible) {
    setWasVisible(visible);
    if (!visible) {
      setNote('');
      setUsageTerms('');
      offerTick.reset();
    }
  }

  const usageIssue = usageTermsIssue(usageTerms) ?? usageServerIssue;

  return (
    <FormSheet
      visible={visible}
      title={t('offerCard.sendOffer')}
      cancelLabel={t('common.cancel')}
      onCancel={onClose}
      busy={busy}
      footer={
        <Button
          label={t('offerCard.sendOffer')}
          size="lg"
          fullWidth
          loading={busy}
          disabled={busy || usageIssue !== null || !offerTick.complete}
          accessibilityHint={offerTick.complete ? undefined : t('consents.tickToContinue')}
          onPress={() => onConfirm({ note, usageTerms, consents: offerTick.consents() })}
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
      <UsageTermsField
        value={usageTerms}
        onChangeText={(text) => {
          setUsageTerms(text);
          onUsageEdited();
        }}
        issue={usageIssue}
        disabled={busy}
      />
      <ConsentTicks ticks={offerTick} disabled={busy} />
    </FormSheet>
  );
}

export default withAuthRoute(ThreadDetailScreen);
