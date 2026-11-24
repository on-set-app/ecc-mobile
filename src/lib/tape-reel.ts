import { TapeRequestStatuses } from '../shared/enums';
import type { TapeRequestView } from '../shared/dto/tape-request';

// =============================================================================
// Self-tapes in the full-screen reel viewer (production round 2, W6).
// -----------------------------------------------------------------------------
// Which tapes the viewer pages through, where it opens, and the producer's
// "watched" receipt. The receipt is a promise to the talent ("the producer
// played your tape"), so it is sent:
//   - only from the producer seat (a talent replaying their own tape is not
//     a view),
//   - only once a tape actually starts playing (the viewer calls this from
//     the player's first `playingChange`, not on open),
//   - once per tape per screen: paging away and back, or reopening the
//     viewer, does not resend. The server is write-once as well.
// =============================================================================

export const TAPE_VIEWERS = {
  PRODUCER: 'PRODUCER',
  TALENT: 'TALENT',
} as const satisfies Record<string, string>;

export type TapeViewer = (typeof TAPE_VIEWERS)[keyof typeof TAPE_VIEWERS];

/** Newest first, ties by id: the order the server lists them and the cards render. */
function newestFirst(a: TapeRequestView, b: TapeRequestView): number {
  const byCreated = b.createdAt.localeCompare(a.createdAt);
  return byCreated !== 0 ? byCreated : b.id.localeCompare(a.id);
}

/** A delivered tape whose video is still available. */
export type PlayableTape = TapeRequestView & { readonly videoUrl: string };

function isPlayable(tape: TapeRequestView): tape is PlayableTape {
  return tape.status === TapeRequestStatuses.Submitted && tape.videoUrl !== null;
}

/**
 * The tapes the viewer pages through: delivered tapes that still have their
 * video (expired ones lose it after the retention window), newest first.
 */
export function tapeReelEntries(tapes: readonly TapeRequestView[]): PlayableTape[] {
  return tapes.filter(isPlayable).sort(newestFirst);
}

/** The page to open at: the tapped tape, or the first when it is not playable. */
export function tapeReelStartIndex(
  entries: readonly Pick<TapeRequestView, 'id'>[],
  tapeId: string,
): number {
  return Math.max(0, entries.findIndex((entry) => entry.id === tapeId));
}

export interface ReceiptClaim {
  /** The tapes already claimed, including this one when `send` is true. */
  readonly claimed: ReadonlySet<string>;
  /** True exactly once per tape, from the producer seat. */
  readonly send: boolean;
}

/** Decide whether this playback start sends the watched receipt. */
export function claimWatchedReceipt(
  claimed: ReadonlySet<string>,
  tape: Pick<TapeRequestView, 'id' | 'watchedAt'>,
  viewer: TapeViewer,
): ReceiptClaim {
  if (viewer !== TAPE_VIEWERS.PRODUCER || tape.watchedAt !== null || claimed.has(tape.id)) {
    return { claimed, send: false };
  }
  return { claimed: new Set([...claimed, tape.id]), send: true };
}
