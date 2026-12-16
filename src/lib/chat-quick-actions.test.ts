import {
  PRODUCER_QUICK_REPLY_KEYS,
  TALENT_QUICK_REPLY_KEYS,
  caretAtEnd,
  hasOpenTapeRequest,
  quickActionKeys,
  quickReplyKeys,
  quickReplyStripState,
  type QuickActionContext,
  type QuickReplyContext,
  type QuickReplyKey,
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
  canSendOffer: true,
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
    expect(quickActionKeys(action({ canSendOffer: false }))).toEqual(['requestTape']);
  });

  it('offers nothing when both are outstanding, rather than a bar with no use', () => {
    expect(
      quickActionKeys(action({ canSendOffer: false, hasOpenTapeRequest: true })),
    ).toEqual([]);
  });

  it('offers the talent nothing — every action here is producer-initiated', () => {
    expect(quickActionKeys(action({ viewerRole: 'TALENT' }))).toEqual([]);
  });

  it('offers nothing on an archived thread', () => {
    expect(quickActionKeys(action({ conversationStatus: 'ARCHIVED' }))).toEqual([]);
  });
});

describe('quickReplyStripState', () => {
  const textFor = (key: QuickReplyKey) => `line:${key}`;
  const strip = (draft: string, keys: readonly QuickReplyKey[] = TALENT_QUICK_REPLY_KEYS) =>
    quickReplyStripState({ keys, draft, textFor });

  it('shows the strip on an empty composer, with nothing selected', () => {
    expect(strip('')).toEqual({ visible: true, selectedKey: null });
  });

  it('treats a whitespace-only draft as empty', () => {
    expect(strip('  \n ')).toEqual({ visible: true, selectedKey: null });
  });

  it('keeps the strip after a pick and marks the chip the line came from', () => {
    expect(strip('line:askLocation')).toEqual({ visible: true, selectedKey: 'askLocation' });
  });

  it('hides the strip once the person types their own words', () => {
    expect(strip('Hello')).toEqual({ visible: false, selectedKey: null });
  });

  it('hides the strip once a picked line is edited', () => {
    expect(strip('line:askLocation and')).toEqual({ visible: false, selectedKey: null });
  });

  it('stays hidden after the first sent message (no keys left to offer)', () => {
    expect(strip('', [])).toEqual({ visible: false, selectedKey: null });
  });

  it('keeps the offer order — the layout, not the data, mirrors for RTL', () => {
    expect(TALENT_QUICK_REPLY_KEYS[0]).toBe('interested');
    expect(PRODUCER_QUICK_REPLY_KEYS[0]).toBe('shareDetails');
  });
});

describe('caretAtEnd', () => {
  it('puts the caret after the last character', () => {
    expect(caretAtEnd('Where is the shoot?')).toEqual({ start: 19, end: 19 });
  });

  it('counts UTF-16 units, as TextInput does (Arabic and emoji)', () => {
    expect(caretAtEnd('التصوير فين؟')).toEqual({ start: 12, end: 12 });
    expect(caretAtEnd('Hi 👋')).toEqual({ start: 5, end: 5 });
  });

  it('is 0 for an empty line', () => {
    expect(caretAtEnd('')).toEqual({ start: 0, end: 0 });
  });
});

describe('hasOpenTapeRequest (messages newest-first)', () => {
  const ev = (systemEventType: string | null) => ({ systemEventType });

  it('is open when the newest tape event is the ask', () => {
    expect(hasOpenTapeRequest([ev(null), ev('tape_request.created'), ev(null)])).toBe(true);
  });

  it.each(['submitted', 'declined', 'cancelled'])(
    'is closed when %s comes after the ask',
    (outcome) => {
      expect(
        hasOpenTapeRequest([ev(`tape_request.${outcome}`), ev(null), ev('tape_request.created')]),
      ).toBe(false);
    },
  );

  it('reads the NEWEST event: a second ask after a closed one is open again', () => {
    expect(
      hasOpenTapeRequest([
        ev('tape_request.created'),
        ev('tape_request.submitted'),
        ev('tape_request.created'),
      ]),
    ).toBe(true);
  });

  it('ignores other system events', () => {
    expect(hasOpenTapeRequest([ev('booking.issued'), ev('tape_request.created')])).toBe(true);
  });

  it('is closed with no tape events at all', () => {
    expect(hasOpenTapeRequest([])).toBe(false);
    expect(hasOpenTapeRequest([ev(null), { systemEventType: undefined }])).toBe(false);
  });
});
