import type { InvitationView } from '../shared/dto/invitation';
import { listMyInvitations } from './invitation-client';

// =============================================================================
// The producer's note on an invitation to apply, on the talent's side.
// -----------------------------------------------------------------------------
// The invite sheet tells the producer "the talent sees this with the invite",
// and GET /invitations/me returns it as `note` (nullable, at most 300
// characters). Two places show it: under the invite's row (Invitations, and
// the Roles tab's Invited segment), clamped to a couple of lines, and on the
// role page opened from that row, in full, under "Invited by {producer}".
//
// The API has no talent-side GET /invitations/:id, so the role page paints
// from the rows the list just read (remembered here) and otherwise reads
// the pending list page by page until it finds the invitation.
// =============================================================================

/** The note as the producer wrote it, trimmed; null when there is none. */
export function invitationNote(note: string | null | undefined): string | null {
  const trimmed = note?.trim();
  return trimmed ? trimmed : null;
}

/**
 * The note as one running line for the row's clamped third line: line
 * breaks and runs of spaces become one space, so blank lines in the note
 * never spend the row's few lines on nothing.
 */
export function invitationNoteLine(note: string | null | undefined): string | null {
  const text = invitationNote(note);
  return text ? text.replace(/\s+/g, ' ') : null;
}

/** What the role page shows for an invitation: who sent it and their words. */
export interface InvitedBy {
  /** The producer's company name; null when the server sent none. */
  producer: string | null;
  note: string | null;
}

export function invitedByOf(invite: Pick<InvitationView, 'note' | 'producer'>): InvitedBy {
  const producer = invite.producer?.companyName.trim();
  return { producer: producer ? producer : null, note: invitationNote(invite.note) };
}

// ----- Last-seen invitations -------------------------------------------------

const cache = new Map<string, InvitationView>();

export function rememberInvitations(items: readonly InvitationView[]): void {
  for (const item of items) cache.set(item.id, item);
}

export function recallInvitation(id: string): InvitationView | null {
  return cache.get(id) ?? null;
}

/** Test hook: forget every remembered invitation. */
export function forgetInvitations(): void {
  cache.clear();
}

const PAGE_SIZE = 50;
const MAX_PAGES = 4;

/**
 * One of the talent's invitations, read from GET /invitations/me page by
 * page. Every page read is remembered on the way. Null when it is not among
 * the first MAX_PAGES pages (or no longer pending, as /me lists only those).
 */
export async function findMyInvitation(id: string): Promise<InvitationView | null> {
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result = await listMyInvitations({ cursor, limit: PAGE_SIZE });
    rememberInvitations(result.items);
    const hit = result.items.find((item) => item.id === id);
    if (hit) return hit;
    if (!result.nextCursor) return null;
    cursor = result.nextCursor;
  }
  return null;
}
