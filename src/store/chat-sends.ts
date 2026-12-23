import { uuid } from 'expo';

import { ApiError } from '../lib/api';
import { markFailed, removeOutgoing, retryOutgoing, type ChatItem } from '../lib/chat-outbox';
import { replyInput, replyTargetRefusal } from '../lib/message-reply';
import { sendThreadMessage } from '../lib/messaging-client';
import type { ReplyTargetRefusalReason } from '../shared/dto/messaging';
import { getSessionUserId, subscribeSession } from './session';

// =============================================================================
// Chat sends — the messages a person sent that the server does not have yet.
// -----------------------------------------------------------------------------
// Held outside the chat screen, per account and thread, for as long as the
// app runs: a send goes on after the screen is left, and a message that then
// fails is there, with Try again and Remove, when the person comes back.
// Each thread has its own queue, so a thread's messages reach the server in
// the order sent and one thread never waits on another. Everything goes on
// sign-out and when another account signs in; an answer that lands after
// that is dropped.
//
// The screen (app/threads/[id].tsx) shows these bubbles (syncOutgoing in
// src/lib/chat-outbox.ts) and, while it shows their thread, hears how each
// send ended: it swaps a sent one for the server's copy, and may take a
// refused one back into that thread's composer.
// =============================================================================

/** Why the server refused a send for good (rewording, or a closed thread). */
export type SendRefusal =
  | { readonly kind: 'reply-target'; readonly reason: ReplyTargetRefusalReason }
  | { readonly kind: 'only-contact' }
  | { readonly kind: 'closed' };

export type SendOutcome =
  | { readonly type: 'sent'; readonly clientKey: string; readonly message: ChatItem }
  | {
      readonly type: 'failed';
      readonly clientKey: string;
      readonly error: unknown;
      /** Null for a failure Try again may get past (offline, timeout, the server). */
      readonly refusal: SendRefusal | null;
    };

export interface SendsChange {
  /** Null: everything was cleared. */
  readonly userId: string | null;
  readonly threadId: string | null;
  /** How a send ended, when that is the change. */
  readonly outcome: SendOutcome | null;
}

/** 403 on send: one side blocked the other. */
const THREAD_BLOCKED_CODE = 'THREAD_BLOCKED';
/** 409 on a send into a thread a block closed. */
const THREAD_CLOSED_CODE = 'THREAD_CLOSED';
/** The message was only contact details. */
const MESSAGE_ONLY_CONTACT_CODE = 'MESSAGE_ONLY_CONTACT';

interface ThreadSends {
  /** Newest first, sending and failed. */
  items: ChatItem[];
  /** The thread's queue: each send waits for the one before it. */
  queue: Promise<void>;
}

const threads = new Map<string, ThreadSends>();
const listeners = new Set<(change: SendsChange) => void>();
/** Bumped by a clear: an answer for an older generation is dropped. */
let generation = 0;

const keyOf = (userId: string, threadId: string) => `${userId}\u0000${threadId}`;

function threadOf(userId: string, threadId: string): ThreadSends {
  const key = keyOf(userId, threadId);
  let entry = threads.get(key);
  if (!entry) {
    entry = { items: [], queue: Promise.resolve() };
    threads.set(key, entry);
  }
  return entry;
}

function emit(change: SendsChange) {
  for (const listener of [...listeners]) listener(change);
}

/** Listen for every change; returns the unsubscribe. */
export function subscribeChatSends(listener: (change: SendsChange) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The thread's messages not on the server yet, newest first. */
export function outgoingFor(userId: string | null, threadId: string | null | undefined): readonly ChatItem[] {
  if (!userId || !threadId) return [];
  return threads.get(keyOf(userId, threadId))?.items ?? [];
}

/** A message of this account is on its way in this thread (a poll then holds the account's own back). */
export function isSendingIn(userId: string | null, threadId: string | null | undefined): boolean {
  return outgoingFor(userId, threadId).some((m) => m._outgoing?.status === 'sending');
}

function setItems(userId: string, threadId: string, items: ChatItem[], outcome: SendOutcome | null = null) {
  threadOf(userId, threadId).items = items;
  emit({ userId, threadId, outcome });
}

/** Why a send was refused for good, or null. */
export function refusalOf(err: unknown): SendRefusal | null {
  const reason = replyTargetRefusal(err);
  if (reason) return { kind: 'reply-target', reason };
  if (err instanceof ApiError) {
    if (err.code === THREAD_BLOCKED_CODE || err.code === THREAD_CLOSED_CODE) return { kind: 'closed' };
    if (err.code === MESSAGE_ONLY_CONTACT_CODE) return { kind: 'only-contact' };
  }
  return null;
}

/** 409 CONFLICT reason: the id was used for a message in another thread. */
const CLIENT_MESSAGE_ID_REUSED = 'CLIENT_MESSAGE_ID_REUSED';

/** The server refused the id itself (used in another thread), not the message. */
export function isClientIdReused(err: unknown): boolean {
  if (!(err instanceof ApiError) || err.status !== 409) return false;
  const params = (err as { params?: unknown }).params;
  return typeof params === 'object' && params !== null &&
    (params as { reason?: unknown }).reason === CLIENT_MESSAGE_ID_REUSED;
}

/**
 * A message's id: a random UUID, made once when its bubble appears (8–64 of
 * [A-Za-z0-9_-] on the server). Without the native maker, a long random
 * string of the same alphabet.
 */
export function newClientMessageId(): string {
  try {
    const made = uuid.v4();
    if (/^[A-Za-z0-9_-]{8,64}$/.test(made)) return made;
  } catch {
    /* fall through */
  }
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out = `m${Date.now().toString(36)}-`;
  for (let i = 0; i < 24; i += 1) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}

function stillHeld(userId: string, threadId: string, clientKey: string): ChatItem | undefined {
  return outgoingFor(userId, threadId).find((m) => m._clientKey === clientKey);
}

function schedule(userId: string, threadId: string, clientKey: string) {
  const entry = threadOf(userId, threadId);
  const gen = generation;
  const run = async () => {
    if (gen !== generation) return;
    const item = stillHeld(userId, threadId, clientKey);
    if (!item?._outgoing || item._outgoing.status !== 'sending') return;
    const { body, quote } = item._outgoing;
    const attempt = (clientMessageId: string) =>
      sendThreadMessage(threadId, { ...replyInput(body, quote), clientMessageId });
    try {
      let result;
      try {
        result = await attempt(item._outgoing.clientMessageId);
      } catch (error) {
        // The id clashes with a message in another thread (a fluke: ids are
        // random). This message was never stored under it, so it goes once
        // more under a fresh id, kept for any later Try again.
        if (!isClientIdReused(error) || gen !== generation) throw error;
        const fresh = newClientMessageId();
        setItems(
          userId,
          threadId,
          outgoingFor(userId, threadId).map((m) =>
            m._clientKey === clientKey && m._outgoing ? { ...m, _outgoing: { ...m._outgoing, clientMessageId: fresh } } : m,
          ),
        );
        result = await attempt(fresh);
      }
      // Cleared, or a poll or reload already found the stored copy: done.
      if (gen !== generation || !stillHeld(userId, threadId, clientKey)) return;
      const message: ChatItem = { ...result.message, _localSanitization: result.sanitization ?? undefined };
      setItems(userId, threadId, removeOutgoing(outgoingFor(userId, threadId), clientKey), {
        type: 'sent',
        clientKey,
        message,
      });
    } catch (error) {
      if (gen !== generation || !stillHeld(userId, threadId, clientKey)) return;
      // Failed, whatever the reason: the bubble stays in its thread. The
      // screen showing that thread may take a refused one back to its composer.
      setItems(userId, threadId, markFailed(outgoingFor(userId, threadId), clientKey), {
        type: 'failed',
        clientKey,
        error,
        refusal: refusalOf(error),
      });
    }
  };
  const turn = entry.queue.then(run, run);
  entry.queue = turn.catch(() => undefined);
}

/**
 * A poll or a reload found a bubble's stored copy (chat-outbox.ts, by its
 * id): the bubble is sent. Its own send, if still on its way, then changes
 * nothing.
 */
export function settleChatMessage(userId: string, threadId: string, clientKey: string, message: ChatItem): void {
  if (!stillHeld(userId, threadId, clientKey)) return;
  setItems(userId, threadId, removeOutgoing(outgoingFor(userId, threadId), clientKey), {
    type: 'sent',
    clientKey,
    message,
  });
}

/** Send a new message (already built as its bubble, chat-outbox optimisticMessage). */
export function sendChatMessage(userId: string, item: ChatItem): void {
  const clientKey = item._clientKey;
  if (!clientKey || !item._outgoing) return;
  setItems(userId, item.threadId, [item, ...outgoingFor(userId, item.threadId)]);
  schedule(userId, item.threadId, clientKey);
}

/** Try again: the same words and quote, from the end of the conversation. */
export function retryChatMessage(userId: string, threadId: string, clientKey: string): void {
  const item = outgoingFor(userId, threadId).find((m) => m._clientKey === clientKey);
  if (item?._outgoing?.status !== 'failed') return;
  setItems(userId, threadId, retryOutgoing(outgoingFor(userId, threadId), clientKey));
  schedule(userId, threadId, clientKey);
}

/** Remove a message that is not on the server (Remove, or taken back to the composer). */
export function removeChatMessage(userId: string, threadId: string, clientKey: string): void {
  const before = outgoingFor(userId, threadId);
  if (!before.some((m) => m._clientKey === clientKey && m._outgoing?.status === 'failed')) return;
  setItems(userId, threadId, removeOutgoing(before, clientKey));
}

/** What the chat screen does with a send's outcome. */
export type RefusalPlan =
  /** Nothing: not a refusal, or not the thread on screen (the bubble stays failed in its own thread). */
  | { readonly kind: 'none' }
  /** The words go back to the thread's composer (and the quote, when kept); the bubble goes. */
  | { readonly kind: 'to-composer'; readonly keepQuote: boolean }
  /** That composer already holds new text: the bubble stays failed, the toast still says why. */
  | { readonly kind: 'stay-failed' }
  /** The thread is closed: the bubble goes and the thread locks. */
  | { readonly kind: 'close' };

/**
 * A refused send touches only the thread it was sent in, and only while
 * the screen shows that thread: the same screen can have moved to another
 * thread meanwhile, whose composer it must never fill.
 */
export function refusalPlan(
  change: SendsChange,
  shownThreadId: string | null | undefined,
  draftOf: (threadId: string) => string,
): RefusalPlan {
  const outcome = change.outcome;
  if (outcome?.type !== 'failed' || !outcome.refusal) return { kind: 'none' };
  if (!change.threadId || change.threadId !== shownThreadId) return { kind: 'none' };
  if (outcome.refusal.kind === 'closed') return { kind: 'close' };
  if (draftOf(change.threadId).trim().length > 0) return { kind: 'stay-failed' };
  return { kind: 'to-composer', keepQuote: outcome.refusal.kind === 'only-contact' };
}

/** Forget everything (sign-out, another account); answers still on their way are dropped. */
export function clearChatSends(): void {
  generation += 1;
  threads.clear();
  emit({ userId: null, threadId: null, outcome: null });
}

// Sign-out or another account: nothing of the last one's sends stays.
let watchedUserId = getSessionUserId();
subscribeSession(() => {
  const userId = getSessionUserId();
  if (userId === watchedUserId) return;
  watchedUserId = userId;
  clearChatSends();
});
