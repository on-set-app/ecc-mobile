import { z } from 'zod';

// =============================================================================
// Application notes (ON-SET 2, R-16) — mirrored from the backend.
// -----------------------------------------------------------------------------
// The producer's PRIVATE notes on one applicant. Producer-only on the server:
// never in a talent-facing payload, event or notification. Not the talent's
// cover note (ApplicationView.note).
//
//   GET    /v1/applications/:applicationId/notes            newest first
//   POST   /v1/applications/:applicationId/notes            { body }
//   DELETE /v1/applications/:applicationId/notes/:noteId    204
// =============================================================================

/** Longest note body, after trimming. */
export const APPLICATION_NOTE_MAX_LENGTH = 2000;

/** Notes one producer may keep on one applicant (409 APPLICATION_NOTE_LIMIT). */
export const APPLICATION_NOTES_MAX_PER_APPLICATION = 100;

/** Server code when the per-applicant cap is reached. */
export const APPLICATION_NOTE_LIMIT_CODE = 'APPLICATION_NOTE_LIMIT';

export const CreateApplicationNoteInput = z.object({
  body: z.string().trim().min(1).max(APPLICATION_NOTE_MAX_LENGTH),
});
export type CreateApplicationNoteInput = z.infer<typeof CreateApplicationNoteInput>;

export const ApplicationNoteView = z.object({
  id: z.string(),
  applicationId: z.string(),
  body: z.string(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type ApplicationNoteView = z.infer<typeof ApplicationNoteView>;

export const ApplicationNoteListResult = z.object({
  items: z.array(ApplicationNoteView),
});
export type ApplicationNoteListResult = z.infer<typeof ApplicationNoteListResult>;
