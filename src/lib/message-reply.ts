import {
  REPLY_TARGET_INVALID,
  ReplyTargetRefusalReasonValues,
  type MessageQuote,
  type MessageView,
  type ReplyTargetRefusalReason,
  type SendMessageInput,
} from '../shared/dto/messaging';

// =============================================================================
// Replying to a message in a chat — the pure parts (UX B2).
// -----------------------------------------------------------------------------
// Any USER message of the thread can be quoted, the person's own or the
// other side's; SYSTEM lines (booking and application narration) cannot.
// The quoting strip above the composer shows the same excerpt the server
// will store, so the quote does not change when the reply lands.
// =============================================================================

/** The server's excerpt length, in code points, "…" included. */
export const QUOTE_EXCERPT_MAX = 100;
const ELLIPSIS = '…';

/** Only USER messages can be quoted. */
export function canReplyTo(message: Pick<MessageView, 'kind'>): boolean {
  return message.kind === 'USER';
}

/**
 * The excerpt as the server cuts it: whitespace runs collapsed to one
 * space, trimmed, cut at 100 code points (never half an emoji) with "…" as
 * the 100th when cut.
 */
export function quoteExcerpt(text: string): string {
  const collapsed = text.replace(/\s+/g, ' ').trim();
  const points = Array.from(collapsed);
  if (points.length <= QUOTE_EXCERPT_MAX) return collapsed;
  return points.slice(0, QUOTE_EXCERPT_MAX - 1).join('') + ELLIPSIS;
}

/** The quote for the composer strip, or null for a line that can't be quoted. */
export function quoteOf(
  message: Pick<MessageView, 'id' | 'kind' | 'fromId' | 'body'>,
  fromSide: MessageQuote['fromSide'],
): MessageQuote | null {
  if (!canReplyTo(message)) return null;
  return {
    id: message.id,
    kind: message.kind,
    fromId: message.fromId,
    fromSide,
    excerpt: quoteExcerpt(message.body),
  };
}

/** The send body: the text, and the quoted message's id when replying. */
export function replyInput(body: string, quote: MessageQuote | null): SendMessageInput {
  return quote ? { body, replyToMessageId: quote.id } : { body };
}

/** The parts of an ApiError this check reads (kept structural for tests). */
interface ErrorLike {
  readonly status?: unknown;
  readonly code?: unknown;
  readonly params?: unknown;
}

const BAD_REQUEST = 400;

/**
 * The reason a reply was refused (400 REPLY_TARGET_INVALID), or null for
 * any other failure. An unknown reason reads as NOT_IN_THREAD.
 */
export function replyTargetRefusal(err: unknown): ReplyTargetRefusalReason | null {
  if (typeof err !== 'object' || err === null) return null;
  const { status, code, params } = err as ErrorLike;
  if (status !== BAD_REQUEST || code !== REPLY_TARGET_INVALID) return null;
  const reason =
    typeof params === 'object' && params !== null ? (params as { reason?: unknown }).reason : undefined;
  return ReplyTargetRefusalReasonValues.find((value) => value === reason) ?? 'NOT_IN_THREAD';
}

const REFUSAL_COPY: Record<ReplyTargetRefusalReason, string> = {
  NOT_IN_THREAD: 'messaging.reply.errors.notInThread',
  SYSTEM_MESSAGE: 'messaging.reply.errors.systemMessage',
};

/** The toast for a refused reply. The draft is kept; the quote is dropped. */
export function replyRefusalCopyKey(reason: ReplyTargetRefusalReason): string {
  return REFUSAL_COPY[reason];
}
