import type { MessageQuote, MessageView, SanitizationReport } from '../shared/dto/messaging';

// =============================================================================
// The chat's outbox — the pure half of sending a message at once.
// -----------------------------------------------------------------------------
// A sent message shows at once as its own bubble (sending), then becomes the
// server's copy (sent), or stays with Try again / Remove (failed). The list
// is NEWEST-FIRST, as the inverted chat list takes it.
//
// Each bubble sends a clientMessageId, made when it appears and kept for
// every try. The server's copy (in the send's answer, a poll or a reload)
// carries it back, so a bubble is matched to its stored copy by that id:
// a send whose answer was lost becomes the sent message by itself.
//
// An older server sends no id back. Then the copy is matched as before: by
// the send's own answer; while one of the person's messages is sending,
// their own messages from a poll wait for that answer; a reload hides the
// copy matching a sending bubble's text; a failed bubble gives way to a copy
// of its text.
// =============================================================================

export type OutgoingStatus = 'sending' | 'failed';

/** What a bubble the person sent from this screen still needs to (re)send. */
export interface Outgoing {
  readonly status: OutgoingStatus;
  /** The text as typed (trimmed). */
  readonly body: string;
  /** The message it replies to, sent again on Try again. */
  readonly quote: MessageQuote | null;
  /**
   * Made once, when the bubble appears, and sent with every try: the server
   * stores the message once per id and hands it back on a repeat, and its
   * stored copy carries the id, so the bubble finds it (a poll, a reload)
   * even when a send's answer was lost.
   */
  readonly clientMessageId: string;
}

export interface ChatItem extends MessageView {
  /**
   * Local-only override for sanitization feedback: the send's report, held
   * for the life of the screen so the sender sees their footnote.
   */
  _localSanitization?: SanitizationReport;
  /** The bubble's list key from the moment it was sent, kept once it is the server's copy. */
  _clientKey?: string;
  /** Set while the message is only on this device (sending or failed). */
  _outgoing?: Outgoing;
}

let counter = 0;

/** A key no server id takes (server ids never start with `local-`). */
export function newClientKey(now: number = Date.now()): string {
  counter += 1;
  return `local-${now.toString(36)}-${counter.toString(36)}`;
}

export function isOutgoing(item: Pick<ChatItem, '_outgoing'>): boolean {
  return item._outgoing !== undefined;
}

/** The list key: the bubble's first key, so it never remounts when the server's copy replaces it. */
export function chatItemKey(item: Pick<ChatItem, 'id' | '_clientKey'>): string {
  return item._clientKey ?? item.id;
}

/** The bubble shown the moment the person taps Send. */
export function optimisticMessage(input: {
  clientKey: string;
  threadId: string;
  body: string;
  quote: MessageQuote | null;
  fromId: string;
  fromSide: 'TALENT' | 'PRODUCER';
  /** The id sent with every try (src/store/chat-sends.ts, newClientMessageId). */
  clientMessageId: string;
  now?: Date;
}): ChatItem {
  return {
    id: input.clientKey,
    threadId: input.threadId,
    kind: 'USER',
    body: input.body,
    fromId: input.fromId,
    fromDisplayName: null,
    flagged: false,
    systemEventType: null,
    bookingId: null,
    createdAt: (input.now ?? new Date()).toISOString(),
    replyTo: input.quote,
    fromSide: input.fromSide,
    _clientKey: input.clientKey,
    _outgoing: { status: 'sending', body: input.body, quote: input.quote, clientMessageId: input.clientMessageId },
  };
}

/** The newest first: the sent bubble goes to the end of the conversation. */
export function addOutgoing(list: readonly ChatItem[], item: ChatItem): ChatItem[] {
  return [item, ...list];
}

/**
 * The send answered: the bubble becomes the server's copy, in place (its
 * key kept). If that copy is already listed (a reload brought it), the
 * bubble just goes.
 */
export function settleSent(list: readonly ChatItem[], clientKey: string, server: ChatItem): ChatItem[] {
  const alreadyListed = list.some((m) => m.id === server.id && m._clientKey !== clientKey);
  if (alreadyListed) return list.filter((m) => m._clientKey !== clientKey || !isOutgoing(m));
  return list.map((m) =>
    m._clientKey === clientKey && isOutgoing(m) ? { ...server, _clientKey: clientKey } : m,
  );
}

/** The send failed: the bubble stays, with Try again and Remove. */
export function markFailed(list: readonly ChatItem[], clientKey: string): ChatItem[] {
  return list.map((m) =>
    m._clientKey === clientKey && m._outgoing ? { ...m, _outgoing: { ...m._outgoing, status: 'failed' } } : m,
  );
}

/**
 * Try again: the bubble sends again from the end of the conversation (the
 * server stores it as of now, so that is where it will stay).
 */
export function retryOutgoing(list: readonly ChatItem[], clientKey: string, now: Date = new Date()): ChatItem[] {
  const item = list.find((m) => m._clientKey === clientKey && m._outgoing);
  if (!item || !item._outgoing) return [...list];
  const again: ChatItem = {
    ...item,
    createdAt: now.toISOString(),
    _outgoing: { ...item._outgoing, status: 'sending' },
  };
  return [again, ...list.filter((m) => m !== item)];
}

/** Remove a bubble that never reached the server. */
export function removeOutgoing(list: readonly ChatItem[], clientKey: string): ChatItem[] {
  return list.filter((m) => !(m._clientKey === clientKey && isOutgoing(m)));
}

function ownMessage(m: MessageView, myUserId: string | null): boolean {
  return m.kind === 'USER' && myUserId !== null && m.fromId === myUserId;
}

/**
 * How far before a bubble's own clock a server copy may be stamped and still
 * be that bubble (the phone's clock and the server's differ a little). An
 * older message with the same words is an earlier message, not this one.
 */
export const OUTGOING_MATCH_SKEW_MS = 5 * 60_000;

function isTextCopyOf(m: MessageView, item: ChatItem, myUserId: string | null): boolean {
  if (!ownMessage(m, myUserId) || m.body.trim() !== item._outgoing?.body) return false;
  return Date.parse(m.createdAt) >= Date.parse(item.createdAt) - OUTGOING_MATCH_SKEW_MS;
}

/** The server copy carries the id the bubble was sent with. */
function isIdCopyOf(m: MessageView, item: ChatItem, myUserId: string | null): boolean {
  return ownMessage(m, myUserId) && !!m.clientMessageId && m.clientMessageId === item._outgoing?.clientMessageId;
}

/**
 * The bubble a server message is the stored copy of, or null. By id when
 * the server sends one; else (an older server) a failed bubble with the
 * same words (`textFor` lets a reload match a sending one too).
 */
export function bubbleFor(
  m: MessageView,
  outgoing: readonly ChatItem[],
  myUserId: string | null,
  textFor: 'failed' | 'any' = 'failed',
): ChatItem | null {
  if (!ownMessage(m, myUserId)) return null;
  if (m.clientMessageId) return outgoing.find((o) => isIdCopyOf(m, o, myUserId)) ?? null;
  return (
    outgoing.find(
      (o) => (textFor === 'any' || o._outgoing?.status === 'failed') && isTextCopyOf(m, o, myUserId),
    ) ?? null
  );
}

/** A server message found to be a bubble's stored copy. */
export interface ClaimedCopy {
  readonly clientKey: string;
  readonly message: MessageView;
}

/**
 * Sort a poll's page (newest first) against the thread's outbox:
 * - `claimed`: the stored copies of bubbles (by id, or an older server's
 *   failed one by its words): each bubble turns into its copy in place;
 * - `admitted`: new messages to show at the end;
 * - held: with no id to go by, the person's own while one of theirs is
 *   sending (the send's answer brings that copy, or the next poll does).
 * Held ones are neither shown nor marked known.
 */
export function admitPolled(
  page: readonly MessageView[],
  known: ReadonlySet<string>,
  myUserId: string | null,
  outgoing: readonly ChatItem[],
): { admitted: MessageView[]; claimed: ClaimedCopy[] } {
  const sendingNow = outgoing.some((o) => o._outgoing?.status === 'sending');
  const seen = new Set<string>();
  const taken = new Set<string>();
  const admitted: MessageView[] = [];
  const claimed: ClaimedCopy[] = [];
  for (const m of page) {
    if (known.has(m.id) || seen.has(m.id)) continue;
    const bubble = bubbleFor(m, outgoing.filter((o) => !taken.has(chatItemKey(o))), myUserId);
    if (bubble) {
      seen.add(m.id);
      taken.add(chatItemKey(bubble));
      claimed.push({ clientKey: chatItemKey(bubble), message: m });
      continue;
    }
    // An older server: nothing to match a sending bubble by yet.
    if (sendingNow && ownMessage(m, myUserId) && !m.clientMessageId) continue;
    seen.add(m.id);
    admitted.push(m);
  }
  return { admitted, claimed };
}

/** Put admitted messages (newest first) at the end of the conversation. */
export function mergePolled(list: readonly ChatItem[], admitted: readonly MessageView[]): ChatItem[] {
  return admitted.length === 0 ? [...list] : [...admitted, ...list];
}

/**
 * Bring the screen's list in step with the thread's outbox (src/store/
 * chat-sends.ts, newest first): a bubble the outbox no longer holds goes
 * (removed, or taken back to the composer; a sent one was swapped for the
 * server's copy first, settleSent); one whose state changed takes it; a new
 * one, or one sending again after Try again, goes to the end of the
 * conversation in the outbox's order.
 */
export function syncOutgoing(list: readonly ChatItem[], outgoing: readonly ChatItem[]): ChatItem[] {
  const byKey = new Map(outgoing.map((o) => [chatItemKey(o), o]));
  const kept: ChatItem[] = [];
  for (const item of list) {
    if (!item._outgoing) {
      kept.push(item);
      continue;
    }
    const key = chatItemKey(item);
    const now = byKey.get(key);
    if (!now) continue;
    // Sending again after Try again: it moves to the end, below.
    if (now._outgoing?.status === 'sending' && item._outgoing.status === 'failed') continue;
    kept.push(now);
    byKey.delete(key);
  }
  const front = outgoing.filter((o) => byKey.has(chatItemKey(o)));
  return [...front, ...kept];
}

/**
 * A reload of the conversation (newest first) with the thread's outbox:
 * bubbles still only on this device stay at the end. A bubble whose stored
 * copy the server now lists (by id; an older server's failed one by its
 * words) is `claimed`: the copy shows where the server has it and the
 * bubble goes. With no id to go by, a sending bubble hides the copy of its
 * words until its own answer lands (settleSent then swaps it in).
 */
export function withOutgoing(
  server: readonly MessageView[],
  outbox: readonly ChatItem[],
  threadId: string,
  myUserId: string | null,
): { list: ChatItem[]; claimed: ClaimedCopy[] } {
  const local = outbox.filter((m) => m._outgoing && m.threadId === threadId);
  if (local.length === 0) return { list: [...server], claimed: [] };
  const shown: ChatItem[] = [...server];
  const keep: ChatItem[] = [];
  const claimed: ClaimedCopy[] = [];
  const used = new Set<string>();
  for (const item of local) {
    const free = shown.filter((m) => !used.has(m.id));
    const byId = free.find((m) => !!m.clientMessageId && isIdCopyOf(m, item, myUserId));
    if (byId) {
      used.add(byId.id);
      claimed.push({ clientKey: chatItemKey(item), message: byId });
      continue;
    }
    const byText = free.find((m) => !m.clientMessageId && isTextCopyOf(m, item, myUserId));
    if (!byText) {
      keep.push(item);
    } else if (item._outgoing?.status === 'failed') {
      used.add(byText.id);
      claimed.push({ clientKey: chatItemKey(item), message: byText });
    } else {
      used.add(byText.id);
      shown.splice(shown.indexOf(byText), 1);
      keep.push(item);
    }
  }
  return { list: [...keep, ...shown], claimed };
}
