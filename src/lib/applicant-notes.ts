import { calendarDaysAgo } from './chat-time';
import { isDeletedAccountName } from './deleted-account';
import { formatDayYear, formatTime, type DateLang } from './date-format';
import { AR_INTL_LOCALE } from './intl-locale';
import {
  APPLICATION_NOTE_MAX_LENGTH,
  type ApplicationNoteView,
} from '../shared/dto/application-note';

// =============================================================================
// applicant-notes — pure logic behind R-16 (the producer's private notes) and
// the "Team notes" row on R-12. No React, so it is tested in node.
// =============================================================================

type Translate = (key: string, options?: Record<string, unknown>) => string;

const NOT_FOUND_STATUS = 404;

/**
 * A delete answered 404: the note is already gone, or (UX phase B6) it is
 * one the caller can't see. Either way it is gone for this reader: drop it
 * and say nothing.
 */
export function noteDeleteWasGone(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { status?: unknown }).status === NOT_FOUND_STATUS;
}

/** A note this new reads "Just now" rather than a clock time. */
export const NOTE_JUST_NOW_MS = 60 * 1000;
/** Notes newer than this many days show a weekday instead of a date. */
const WEEKDAY_WINDOW_DAYS = 7;

/**
 * The R-12 row's second line: "2 notes", or "Add a note" when there are none.
 * Null when the server did not send a count (it predates notes), so the
 * screen can leave the row out instead of opening a sheet that cannot load.
 */
export function noteCountLabel(count: number | null | undefined, t: Translate): string | null {
  if (count === null || count === undefined) return null;
  return count > 0 ? t('applicantNotes.count', { count }) : t('applicantNotes.addPrompt');
}

/** When a note was written, as the list shows it. */
export type NoteTime =
  | { kind: 'justNow' }
  | { kind: 'today'; time: string }
  | { kind: 'yesterday'; time: string }
  | { kind: 'weekday'; day: string; time: string }
  | { kind: 'date'; text: string };

export function noteTime(iso: string, lang: DateLang, now: Date = new Date()): NoteTime {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return { kind: 'date', text: '' };
  const age = now.getTime() - at.getTime();
  if (age >= 0 && age < NOTE_JUST_NOW_MS) return { kind: 'justNow' };
  const daysAgo = calendarDaysAgo(iso, now);
  const time = formatTime(at, lang);
  if (daysAgo <= 0) return { kind: 'today', time };
  if (daysAgo === 1) return { kind: 'yesterday', time };
  if (daysAgo < WEEKDAY_WINDOW_DAYS) {
    const day = at.toLocaleDateString(lang === 'ar' ? AR_INTL_LOCALE : 'en-GB', {
      weekday: 'short',
    });
    return { kind: 'weekday', day, time };
  }
  return { kind: 'date', text: formatDayYear(at, lang, now) };
}

/** `noteTime` as copy: "Just now", "3:36 PM", "Yesterday, 3:36 PM", "Mon, 3:36 PM", "7 Dec". */
export function noteTimeLabel(
  iso: string,
  lang: DateLang,
  t: Translate,
  now: Date = new Date(),
): string {
  const when = noteTime(iso, lang, now);
  switch (when.kind) {
    case 'justNow':
      return t('applicantNotes.justNow');
    case 'today':
      return when.time;
    case 'yesterday':
      return t('applicantNotes.yesterdayAt', { time: when.time });
    case 'weekday':
      return t('applicantNotes.dayAt', { day: when.day, time: when.time });
    case 'date':
      return when.text;
  }
}

/** The note as it will be sent: trimmed. */
export function trimmedNote(draft: string): string {
  return draft.trim();
}

/** Add is enabled for a non-blank draft within the limit, and not mid-save. */
export function canAddNote(draft: string, saving: boolean): boolean {
  if (saving) return false;
  const body = trimmedNote(draft);
  return body.length > 0 && body.length <= APPLICATION_NOTE_MAX_LENGTH;
}

function newestFirst(a: ApplicationNoteView, b: ApplicationNoteView): number {
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}

/** Newest first, the order the server returns (createdAt desc, then id desc). */
export function sortNotesNewestFirst(
  notes: readonly ApplicationNoteView[],
): ApplicationNoteView[] {
  return [...notes].sort(newestFirst);
}

/**
 * The list with `note` in its place: a new note goes on top, and Undo puts a
 * deleted one back where it was. A note already in the list is replaced, not
 * duplicated.
 */
export function withNote(
  notes: readonly ApplicationNoteView[],
  note: ApplicationNoteView,
): ApplicationNoteView[] {
  return sortNotesNewestFirst([...notes.filter((n) => n.id !== note.id), note]);
}

export function withoutNote(
  notes: readonly ApplicationNoteView[],
  noteId: string,
): ApplicationNoteView[] {
  return notes.filter((n) => n.id !== noteId);
}

/** The first word of a display name, for "Notes · Omar". Empty stays empty. */
export function firstName(displayName: string | null | undefined): string {
  const trimmed = (displayName ?? '').trim();
  if (!trimmed) return '';
  // "Deleted account" (deleted-account.ts) is a label, not a name: kept whole.
  if (isDeletedAccountName(trimmed)) return trimmed;
  return trimmed.split(/\s+/)[0];
}
