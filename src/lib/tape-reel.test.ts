import type { TapeRequestView } from '../shared/dto/tape-request';

import {
  TAPE_VIEWERS,
  claimWatchedReceipt,
  tapeReelEntries,
  tapeReelStartIndex,
} from './tape-reel';

function tape(overrides: Partial<TapeRequestView> & { id: string }): TapeRequestView {
  return {
    applicationId: 'app-1',
    talentId: 'talent-1',
    producerId: 'producer-1',
    status: 'SUBMITTED',
    instructions: 'Read the scene',
    sides: null,
    dueAt: null,
    tapeLimitSec: 60,
    videoUrl: `https://cdn.test/${overrides.id}.mp4`,
    thumbUrl: null,
    durationMs: 30_000,
    declineReason: null,
    createdAt: '2026-11-20T10:00:00.000Z',
    submittedAt: '2026-11-21T10:00:00.000Z',
    declinedAt: null,
    cancelledAt: null,
    slate: null,
    watchedAt: null,
    expiresAt: null,
    role: null,
    producer: null,
    talent: null,
    ...overrides,
  };
}

describe('tapeReelEntries', () => {
  it('orders tapes newest first, the order the cards use', () => {
    const entries = tapeReelEntries([
      tape({ id: 'old', createdAt: '2026-11-01T10:00:00.000Z' }),
      tape({ id: 'new', createdAt: '2026-11-22T10:00:00.000Z' }),
      tape({ id: 'mid', createdAt: '2026-11-10T10:00:00.000Z' }),
    ]);
    expect(entries.map((entry) => entry.id)).toEqual(['new', 'mid', 'old']);
  });

  it('breaks a createdAt tie by id, newest id first, like the server', () => {
    const entries = tapeReelEntries([
      tape({ id: 'a', createdAt: '2026-11-22T10:00:00.000Z' }),
      tape({ id: 'b', createdAt: '2026-11-22T10:00:00.000Z' }),
    ]);
    expect(entries.map((entry) => entry.id)).toEqual(['b', 'a']);
  });

  it('keeps only delivered tapes that still have their video', () => {
    const entries = tapeReelEntries([
      tape({ id: 'open', status: 'REQUESTED', videoUrl: null }),
      tape({ id: 'declined', status: 'DECLINED', videoUrl: null }),
      tape({ id: 'expired', videoUrl: null }),
      tape({ id: 'playable' }),
    ]);
    expect(entries.map((entry) => entry.id)).toEqual(['playable']);
  });

  it('does not reorder the caller’s array', () => {
    const input = [
      tape({ id: 'old', createdAt: '2026-11-01T10:00:00.000Z' }),
      tape({ id: 'new', createdAt: '2026-11-22T10:00:00.000Z' }),
    ];
    tapeReelEntries(input);
    expect(input.map((entry) => entry.id)).toEqual(['old', 'new']);
  });
});

describe('tapeReelStartIndex', () => {
  const entries = tapeReelEntries([
    tape({ id: 'new', createdAt: '2026-11-22T10:00:00.000Z' }),
    tape({ id: 'old', createdAt: '2026-11-01T10:00:00.000Z' }),
  ]);

  it('opens at the tapped tape', () => {
    expect(tapeReelStartIndex(entries, 'old')).toBe(1);
  });

  it('falls back to the first tape when the tapped one is not playable', () => {
    expect(tapeReelStartIndex(entries, 'missing')).toBe(0);
  });
});

describe('claimWatchedReceipt', () => {
  const none: ReadonlySet<string> = new Set();

  it('sends the producer’s receipt the first time a tape plays', () => {
    const result = claimWatchedReceipt(none, tape({ id: 't1' }), TAPE_VIEWERS.PRODUCER);
    expect(result.send).toBe(true);
    expect(result.claimed.has('t1')).toBe(true);
  });

  it('sends it once per tape, however often the tape plays again', () => {
    const first = claimWatchedReceipt(none, tape({ id: 't1' }), TAPE_VIEWERS.PRODUCER);
    const again = claimWatchedReceipt(first.claimed, tape({ id: 't1' }), TAPE_VIEWERS.PRODUCER);
    expect(again.send).toBe(false);
    expect(again.claimed).toBe(first.claimed);
  });

  it('tracks each tape on its own', () => {
    const first = claimWatchedReceipt(none, tape({ id: 't1' }), TAPE_VIEWERS.PRODUCER);
    const other = claimWatchedReceipt(first.claimed, tape({ id: 't2' }), TAPE_VIEWERS.PRODUCER);
    expect(other.send).toBe(true);
    expect([...other.claimed].sort()).toEqual(['t1', 't2']);
  });

  it('never sends for the talent watching their own tape', () => {
    const result = claimWatchedReceipt(none, tape({ id: 't1' }), TAPE_VIEWERS.TALENT);
    expect(result.send).toBe(false);
    expect(result.claimed.size).toBe(0);
  });

  it('skips a tape the server already has a receipt for', () => {
    const watched = tape({ id: 't1', watchedAt: '2026-11-22T09:00:00.000Z' });
    expect(claimWatchedReceipt(none, watched, TAPE_VIEWERS.PRODUCER).send).toBe(false);
  });

  it('never mutates the set it was given', () => {
    claimWatchedReceipt(none, tape({ id: 't1' }), TAPE_VIEWERS.PRODUCER);
    expect(none.size).toBe(0);
  });
});
