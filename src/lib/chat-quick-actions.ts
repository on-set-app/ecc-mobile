// =============================================================================
// Chat quick actions (ON-SET Phase 9, scope F).
// -----------------------------------------------------------------------------
// Two different things share this module because they answer the same
// question — "what is worth offering this person right now?" — from the two
// sides of the thread:
//
//   Quick replies    canned OPENERS, for the side that is usually waiting.
//   Quick actions    shortcuts to things the other side can actually do.
//
// Both are suggestions. Neither ever sends anything on its own: a quick
// reply fills the composer so the sender reads it before it goes, because a
// tap that silently sends a message in someone's name is not a shortcut,
// it is a mistake waiting to be blamed on them.
//
// Nothing here is offered on an archived thread. An affordance that cannot
// work is worse than no affordance.
// =============================================================================

export type ChatViewerRole = 'TALENT' | 'PRODUCER';

/** Mirrors ConversationStatus on the wire. */
export type ChatConversationStatus = 'PENDING' | 'CONFIRMED' | 'ARCHIVED';

/**
 * Quick-reply keys, in offer order. The client owns the wording in both
 * languages; these are i18n keys under `messaging.quickReply.*`.
 */
export const TALENT_QUICK_REPLY_KEYS = [
  'interested',
  'askSchedule',
  'askLocation',
  'sendingTape',
] as const;

export const PRODUCER_QUICK_REPLY_KEYS = [
  'shareDetails',
  'askAvailability',
  'thanksWillUpdate',
] as const;

export type QuickReplyKey =
  | (typeof TALENT_QUICK_REPLY_KEYS)[number]
  | (typeof PRODUCER_QUICK_REPLY_KEYS)[number];

export interface QuickReplyContext {
  readonly viewerRole: ChatViewerRole;
  readonly conversationStatus: ChatConversationStatus;
  /** Has the viewer written anything in this thread yet? */
  readonly viewerHasSpoken: boolean;
}

/**
 * Openers only. Once someone has written in the thread, canned lines stop
 * being help and start being clutter over a real conversation.
 */
export function quickReplyKeys(ctx: QuickReplyContext): readonly QuickReplyKey[] {
  if (ctx.conversationStatus === 'ARCHIVED') return [];
  if (ctx.viewerHasSpoken) return [];
  return ctx.viewerRole === 'TALENT'
    ? TALENT_QUICK_REPLY_KEYS
    : PRODUCER_QUICK_REPLY_KEYS;
}

/**
 * There is deliberately no `viewProfile`: the thread payload carries no
 * talent id, so it would have to navigate to the applicant screen — exactly
 * where `requestTape` already goes. Two chips with one destination is a
 * promise the second one cannot keep.
 */
export type QuickActionKey = 'requestTape' | 'sendOffer';

export interface QuickActionContext {
  readonly viewerRole: ChatViewerRole;
  readonly conversationStatus: ChatConversationStatus;
  /**
   * True when the producer may send an offer now: the application is
   * SHORTLISTED and no booking is live (none yet, or the last was declined
   * or cancelled). The chip is the thread's only offer entry point.
   */
  readonly canSendOffer: boolean;
  /** True when a tape request is already outstanding. */
  readonly hasOpenTapeRequest: boolean;
  /** True when the project is CLOSED: casting is over, so no new tape asks. */
  readonly castingClosed?: boolean;
}

/**
 * Producer-side shortcuts. Talent get none: every action on this screen is
 * something the producer initiates, and inventing talent-side buttons that
 * do nothing would be worse than the empty row they have now.
 */
export function quickActionKeys(ctx: QuickActionContext): readonly QuickActionKey[] {
  if (ctx.viewerRole !== 'PRODUCER') return [];
  if (ctx.conversationStatus === 'ARCHIVED') return [];

  const keys: QuickActionKey[] = [];
  // Asking for a tape while one is outstanding is nagging, not a shortcut.
  if (!ctx.hasOpenTapeRequest && !ctx.castingClosed) keys.push('requestTape');
  // One live offer at a time — the second would race the first.
  if (ctx.canSendOffer) keys.push('sendOffer');
  return keys;
}

// -----------------------------------------------------------------------------
// The reply strip (round 4, E5)
// -----------------------------------------------------------------------------

export interface QuickReplyStripInput {
  /** What `quickReplyKeys` offers right now (empty once the viewer has spoken). */
  readonly keys: readonly QuickReplyKey[];
  /** The composer's current text. */
  readonly draft: string;
  /** The full line a chip puts in the composer, in the current language. */
  readonly textFor: (key: QuickReplyKey) => string;
}

export interface QuickReplyStripState {
  readonly visible: boolean;
  /** The chip whose line is sitting untouched in the composer, if any. */
  readonly selectedKey: QuickReplyKey | null;
}

/**
 * The strip stays up while the keyboard is open (that is exactly when a
 * suggestion helps) and folds away once the person starts writing their own
 * words. A line they just picked and have not edited is not "their own
 * words" yet, so the strip stays and shows which chip it came from — they
 * can still swap it for another. Any edit, or their first sent message,
 * retires it.
 */
export function quickReplyStripState({
  keys,
  draft,
  textFor,
}: QuickReplyStripInput): QuickReplyStripState {
  if (keys.length === 0) return { visible: false, selectedKey: null };
  if (draft.trim().length === 0) return { visible: true, selectedKey: null };
  const picked = keys.find((key) => textFor(key) === draft) ?? null;
  return { visible: picked !== null, selectedKey: picked };
}

/**
 * Where the caret goes after a chip fills the composer: at the end, so the
 * person can keep typing straight after the canned line. Offsets are UTF-16
 * code units, which is what TextInput selections count.
 */
export function caretAtEnd(text: string): { start: number; end: number } {
  return { start: text.length, end: text.length };
}

// -----------------------------------------------------------------------------
// Is a tape request outstanding?
// -----------------------------------------------------------------------------

/** System-event prefix every tape-request narration carries. */
export const TAPE_REQUEST_EVENT_PREFIX = 'tape_request.';
/** The narration of the ask itself; submitted / declined / cancelled close it. */
export const TAPE_REQUEST_CREATED_EVENT = 'tape_request.created';

/**
 * True when the NEWEST tape-request narration in the thread is the ask
 * itself. `newestFirst` is the thread's messages in display order (newest
 * first, as the inverted chat list holds them). Reading the oldest event
 * instead would keep "Ask for a self-tape" hidden for good once a thread
 * had ever had one request.
 */
export function hasOpenTapeRequest(
  newestFirst: readonly { readonly systemEventType?: string | null }[],
): boolean {
  const latest = newestFirst.find((m) =>
    m.systemEventType?.startsWith(TAPE_REQUEST_EVENT_PREFIX),
  );
  return latest?.systemEventType === TAPE_REQUEST_CREATED_EVENT;
}
