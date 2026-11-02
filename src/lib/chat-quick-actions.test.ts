import {
  PRODUCER_QUICK_REPLY_KEYS,
  TALENT_QUICK_REPLY_KEYS,
  quickActionKeys,
  quickReplyKeys,
  type QuickActionContext,
  type QuickReplyContext,
} from './chat-quick-actions';

const reply = (over: Partial<QuickReplyContext> = {}): QuickReplyContext => ({
  viewerRole: 'TALENT',
  conversationStatus: 'PENDING',
  viewerHasSpoken: false,
  ...over,
});

const action = (over: Partial<QuickActionContext> = {}): QuickActionContext => ({
  viewerRole: 'PRODUCER',
  conversationStatus: 'PENDING',
  hasLiveBooking: false,
  hasOpenTapeRequest: false,
  ...over,
});

describe('quickReplyKeys', () => {
  it('offers the talent openers before they have written anything', () => {
    expect(quickReplyKeys(reply())).toEqual(TALENT_QUICK_REPLY_KEYS);
  });

  it('offers the producer their own set', () => {
    expect(quickReplyKeys(reply({ viewerRole: 'PRODUCER' }))).toEqual(
      PRODUCER_QUICK_REPLY_KEYS,
    );
  });

  it('stops once the viewer has spoken — canned lines over a real conversation are clutter', () => {
    expect(quickReplyKeys(reply({ viewerHasSpoken: true }))).toEqual([]);
  });

  it('offers nothing on an archived thread', () => {
    expect(quickReplyKeys(reply({ conversationStatus: 'ARCHIVED' }))).toEqual([]);
  });

  it('still offers openers on a confirmed thread — the work is only starting', () => {
    expect(quickReplyKeys(reply({ conversationStatus: 'CONFIRMED' }))).not.toEqual([]);
  });
});

describe('quickActionKeys', () => {
  it('gives the producer both when nothing is outstanding', () => {
    expect(quickActionKeys(action())).toEqual(['requestTape', 'sendOffer']);
  });

  it('drops the tape ask on a CLOSED project — casting has finished', () => {
    expect(quickActionKeys(action({ castingClosed: true }))).toEqual(['sendOffer']);
  });

  it('drops the tape ask while one is already outstanding', () => {
    expect(quickActionKeys(action({ hasOpenTapeRequest: true }))).toEqual(['sendOffer']);
  });

  it('drops the offer while one is live — a second would race the first', () => {
    expect(quickActionKeys(action({ hasLiveBooking: true }))).toEqual(['requestTape']);
  });

  it('offers nothing when both are outstanding, rather than a bar with no use', () => {
    expect(
      quickActionKeys(action({ hasLiveBooking: true, hasOpenTapeRequest: true })),
    ).toEqual([]);
  });

  it('offers the talent nothing — every action here is producer-initiated', () => {
    expect(quickActionKeys(action({ viewerRole: 'TALENT' }))).toEqual([]);
  });

  it('offers nothing on an archived thread', () => {
    expect(quickActionKeys(action({ conversationStatus: 'ARCHIVED' }))).toEqual([]);
  });
});
