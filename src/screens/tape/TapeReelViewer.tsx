import { useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { formatDayYear } from '@/src/lib/date-format';
import { markTapeWatched } from '@/src/lib/tape-client';
import {
  TAPE_VIEWERS,
  claimWatchedReceipt,
  tapeReelEntries,
  tapeReelStartIndex,
  type PlayableTape,
  type TapeViewer,
} from '@/src/lib/tape-reel';
import { ReelViewer, type ReelItem } from '@/src/screens/media/ReelViewer';
import type { TapeRequestView } from '@/src/shared/dto/tape-request';

// =============================================================================
// TapeReelViewer — an application's self-tapes in the full-screen reel viewer.
// -----------------------------------------------------------------------------
// Pages through every delivered tape on the application, newest first (the
// card order), opening at the one tapped. Each page's caption names the
// talent and which tape it is; the duration is the timeline's total, so it
// is said once.
//
// Producer seat: the watched receipt goes out once per tape, when that tape
// actually starts playing (never on open, never for the talent's own seat).
// The latch lives here, so paging back or reopening does not resend.
// =============================================================================

interface Props {
  readonly tapes: readonly TapeRequestView[];
  /** The tape to open at; null keeps the viewer closed. */
  readonly openTapeId: string | null;
  readonly viewer: TapeViewer;
  readonly onClose: () => void;
}

export function TapeReelViewer({ tapes, openTapeId, viewer, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const receipts = useRef<ReadonlySet<string>>(new Set());

  const entries = tapeReelEntries(tapes);
  const captionFor = (tape: PlayableTape, position: number) => {
    const label =
      entries.length > 1
        ? t('reel.tapeNumbered', { position, count: entries.length })
        : t('tape.sectionTitle');
    const sent = tape.submittedAt
      ? t('tape.submittedAtLabel', { date: formatDayYear(tape.submittedAt, lang) })
      : null;
    return {
      title: tape.talent?.displayName ?? tape.slate?.name,
      subtitle: [label, sent].filter(Boolean).join(' · '),
    };
  };
  const items: ReelItem[] = entries.map((tape, i) => ({
    id: tape.id,
    videoUrl: tape.videoUrl,
    posterUrl: tape.thumbUrl,
    durationMs: tape.durationMs,
    caption: captionFor(tape, i + 1),
  }));

  const onItemFirstPlay = (item: ReelItem) => {
    const tape = entries.find((entry) => entry.id === item.id);
    if (!tape) return;
    const claim = claimWatchedReceipt(receipts.current, tape, viewer);
    receipts.current = claim.claimed;
    if (!claim.send) return;
    // Best-effort receipt: a talent's "watched" mark is worth less than
    // playback working, so a failed call never interrupts the tape.
    void markTapeWatched(tape.id).catch(() => {});
  };

  return (
    <ReelViewer
      items={items}
      initialIndex={openTapeId !== null ? tapeReelStartIndex(entries, openTapeId) : 0}
      visible={openTapeId !== null}
      onClose={onClose}
      onItemFirstPlay={viewer === TAPE_VIEWERS.PRODUCER ? onItemFirstPlay : undefined}
    />
  );
}
