import { z } from 'zod';

// =============================================================================
// Application notes (ON-SET 2, R-16) — mirrored from the backend.
// -----------------------------------------------------------------------------
// The project team's notes on one applicant (UX phase B6: the owner and every
// member read them all; notes from before teams stay their author's own).
// Lists and ApplicationView.noteCount are per reader: two members can see
// different counts on the same applicant. Never in a
// talent-facing payload, event or notification. Not the talent's cover note
// (ApplicationView.note).
//
//   GET    /v1/applications/:applicationId/notes            newest first
//   POST   /v1/applications/:applicationId/notes            { body }
//   DELETE /v1/applications/:applicationId/notes/:noteId    204
// =============================================================================

/** Longest note body, after trimming. */
export const APPLICATION_NOTE_MAX_LENGTH = 2000;

/** Notes one author may keep on one applicant (409 APPLICATION_NOTE_LIMIT). */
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
  // UX phase B6: who wrote it. Absent on an older server, where every note
  // is the caller's own.
  authorUserId: z.string().optional(),
  /** The author's company name. */
  authorName: z.string().nullable().optional(),
  /** Written by the caller. */
  mine: z.boolean().optional(),
  /**
   * False on a note from before teams: only its author sees it (always with
   * mine: true). Absent (an older server) or true: the team sees it. No
   * note can be made private or shared later.
   */
  teamVisible: z.boolean().optional(),
});
export type ApplicationNoteView = z.infer<typeof ApplicationNoteView>;

export const ApplicationNoteListResult = z.object({
  items: z.array(ApplicationNoteView),
});
export type ApplicationNoteListResult = z.infer<typeof ApplicationNoteListResult>;
