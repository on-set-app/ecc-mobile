// =============================================================================
// applicant-notes-events — tells R-12 the note count changed (R-16).
// -----------------------------------------------------------------------------
// R-12 refetches on focus, but a delete made in the notes sheet is held for
// the Undo window and only sent when the window closes or the sheet goes
// away, which can be after R-12 has already refetched. The sheet publishes
// the server's count after each successful add or delete; R-12 patches its
// row from it. In memory only: the server stays the source of truth.
// =============================================================================

export type NoteCountListener = (applicationId: string, count: number) => void;

const listeners = new Set<NoteCountListener>();

/** Subscribe; returns the unsubscribe function. */
export function onNoteCountChanged(listener: NoteCountListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function publishNoteCount(applicationId: string, count: number): void {
  for (const listener of [...listeners]) listener(applicationId, Math.max(0, count));
}
