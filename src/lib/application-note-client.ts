import type {
  ApplicationNoteListResult,
  ApplicationNoteView,
} from '../shared/dto/application-note';
import { apiRequest } from './api';

// =============================================================================
// Application notes client (ON-SET 2, R-16) — the producer's private notes.
// -----------------------------------------------------------------------------
// Producer only; every call 404s unless the producer owns the project the
// application's role belongs to. Errors map to ApiError.code:
//   APPLICATION_NOTE_LIMIT (409) — the per-applicant cap is reached
//   NOT_FOUND              (404) — not this producer's, or the note is gone
// =============================================================================

function notesPath(applicationId: string): string {
  return `/applications/${encodeURIComponent(applicationId)}/notes`;
}

/** The producer's notes on one applicant, newest first. */
export function listApplicationNotes(applicationId: string): Promise<ApplicationNoteListResult> {
  return apiRequest<ApplicationNoteListResult>(notesPath(applicationId), { method: 'GET' });
}

export function createApplicationNote(
  applicationId: string,
  body: string,
): Promise<ApplicationNoteView> {
  return apiRequest<ApplicationNoteView>(notesPath(applicationId), {
    method: 'POST',
    body: { body },
  });
}

export function deleteApplicationNote(applicationId: string, noteId: string): Promise<void> {
  return apiRequest<void>(`${notesPath(applicationId)}/${encodeURIComponent(noteId)}`, {
    method: 'DELETE',
  });
}
