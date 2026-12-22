import {
  canReplyTo,
  quoteExcerpt,
  quoteOf,
  replyInput,
  replyRefusalCopyKey,
  replyTargetRefusal,
} from './message-reply';

const userMessage = { id: 'm1', kind: 'USER' as const, fromId: 'u1', body: 'Are you  free\non the 12th?' };

describe('quote handling', () => {
  it('quotes USER messages only', () => {
    expect(canReplyTo({ kind: 'USER' })).toBe(true);
    expect(canReplyTo({ kind: 'SYSTEM' })).toBe(false);
    expect(quoteOf({ ...userMessage, kind: 'SYSTEM', fromId: null }, null)).toBeNull();
  });

  it('builds the quote the server will store', () => {
    expect(quoteOf(userMessage, 'PRODUCER')).toEqual({
      id: 'm1',
      kind: 'USER',
      fromId: 'u1',
      fromSide: 'PRODUCER',
      excerpt: 'Are you free on the 12th?',
    });
  });

  it('cuts at 100 code points with the ellipsis as the 100th, never half an emoji', () => {
    expect(quoteExcerpt('  short  ')).toBe('short');
    const long = quoteExcerpt('🎬'.repeat(150));
    expect(Array.from(long)).toHaveLength(100);
    expect(long.endsWith('🎬…')).toBe(true);
    expect(quoteExcerpt('x'.repeat(100))).toBe('x'.repeat(100));
  });

  it('sends replyToMessageId only with a quote', () => {
    expect(replyInput('Yes', null)).toEqual({ body: 'Yes' });
    const quote = quoteOf(userMessage, 'TALENT');
    expect(replyInput('Yes', quote)).toEqual({ body: 'Yes', replyToMessageId: 'm1' });
  });
});

describe('replyTargetRefusal', () => {
  it('reads the reason of a REPLY_TARGET_INVALID refusal', () => {
    expect(
      replyTargetRefusal({ status: 400, code: 'REPLY_TARGET_INVALID', params: { reason: 'SYSTEM_MESSAGE' } }),
    ).toBe('SYSTEM_MESSAGE');
    expect(
      replyTargetRefusal({ status: 400, code: 'REPLY_TARGET_INVALID', params: { reason: 'NOT_IN_THREAD' } }),
    ).toBe('NOT_IN_THREAD');
  });

  it('treats an unknown or missing reason as not in the thread', () => {
    expect(replyTargetRefusal({ status: 400, code: 'REPLY_TARGET_INVALID' })).toBe('NOT_IN_THREAD');
    expect(
      replyTargetRefusal({ status: 400, code: 'REPLY_TARGET_INVALID', params: { reason: 'GONE' } }),
    ).toBe('NOT_IN_THREAD');
  });

  it('ignores every other failure', () => {
    expect(replyTargetRefusal({ status: 422, code: 'MESSAGE_ONLY_CONTACT' })).toBeNull();
    expect(replyTargetRefusal({ status: 400, code: 'VALIDATION_FAILED' })).toBeNull();
    expect(replyTargetRefusal(null)).toBeNull();
  });

  it('has a toast for each reason', () => {
    expect(replyRefusalCopyKey('NOT_IN_THREAD')).toBe('messaging.reply.errors.notInThread');
    expect(replyRefusalCopyKey('SYSTEM_MESSAGE')).toBe('messaging.reply.errors.systemMessage');
  });
});
