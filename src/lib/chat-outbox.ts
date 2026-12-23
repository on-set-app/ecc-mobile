import type { MessageQuote, MessageView, SanitizationReport } from '../shared/dto/messaging';

// =============================================================================
// The chat's outbox — the pure half of sending a message at once.
// -----------------------------------------------------------------------------
// A sent message shows at once as its own bubble (sending), then becomes the
// server's copy (sent), or stays with Try again / Remove (failed). The list
// is NEWEST-FIRST, as the inverted chat list takes it.
//
// The send API takes no client id, so the server's copy is matched to its
// bubble by the send's own answer. A poll (or a reload) can bring that copy
// first: while one of the person's messages is still sending, their own
// messages from a poll wait for the send's answer instead of showing twice;
// a reload hides the copy that matches a sending bubble's text. A failed
// bubble whose text then arrives from the server (the send got through but
// its answer was lost) gives way to the server's copy.
// =============================================================================

export type OutgoingStatus = 'sending' | 'failed';

/** What a bubble the person sent from this screen still needs to (re)send. */
export interface Outgoing {
  readonly status: OutgoingStatus;
  /** The text as typed (trimmed). */
  readonly body: string;
  /** The message it replies to, sent again on Try again. */
  readonly quote: MessageQuote | null;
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
    _outgoing: { status: 'sending', body: input.body, quote: input.quote },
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

function isCopyOf(m: MessageView, item: ChatItem, myUserId: string | null): boolean {
  if (!ownMessage(m, myUserId) || m.body.trim() !== item._outgoing?.body) return false;
  return Date.parse(m.createdAt) >= Date.parse(item.createdAt) - OUTGOING_MATCH_SKEW_MS;
}

/**
 * The messages of a poll's page (newest first) to show: those not shown yet,
 * less the person's own while one of theirs is still sending (`holdOwn`).
 * Held ones are neither shown nor marked known: the send's answer brings
 * that copy, or the next poll does.
 */
export function admitPolled(
  page: readonly MessageView[],
  known: ReadonlySet<string>,
  myUserId: string | null,
  holdOwn: boolean,
): MessageView[] {
  const seen = new Set<string>();
  return page.filter((m) => {
    if (known.has(m.id) || seen.has(m.id)) return false;
    if (holdOwn && ownMessage(m, myUserId)) return false;
    seen.add(m.id);
    return true;
  });
}

/**
 * Put admitted messages (newest first) at the end of the conversation. A
 * failed bubble whose text arrives among them got through after all (its
 * answer was lost), so it gives way to the server's copy.
 */
export function mergePolled(
  list: readonly ChatItem[],
  admitted: readonly MessageView[],
  myUserId: string | null,
): ChatItem[] {
  if (admitted.length === 0) return [...list];
  let rest = [...list];
  for (const m of admitted) {
    const failed = rest.find((x) => x._outgoing?.status === 'failed' && isCopyOf(m, x, myUserId));
    if (failed) rest = rest.filter((x) => x !== failed);
  }
  return [...admitted, ...rest];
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
 * A reload of the conversation (newest first) keeps this thread's bubbles
 * that are still only on this device, at the end. A failed one whose text
 * the server now has goes; a sending one hides the server's matching copy
 * until its own answer lands (settleSent then swaps it in).
 */
export function withOutgoing(
  server: readonly MessageView[],
  /** The thread's outbox, or a list holding its bubbles. */
  previous: readonly ChatItem[],
  threadId: string,
  myUserId: string | null,
): ChatItem[] {
  const local = previous.filter((m) => m._outgoing && m.threadId === threadId);
  if (local.length === 0) return [...server];
  const shown: ChatItem[] = [...server];
  const keep: ChatItem[] = [];
  for (const item of local) {
    const matchIndex = shown.findIndex((m) => isCopyOf(m, item, myUserId));
    if (item._outgoing?.status === 'failed') {
      if (matchIndex === -1) keep.push(item);
      else continue;
    } else {
      if (matchIndex !== -1) shown.splice(matchIndex, 1);
      keep.push(item);
    }
  }
  return [...keep, ...shown];
}
