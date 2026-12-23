import { listMyInvitations } from './invitation-client';
import {
  findMyInvitation,
  forgetInvitations,
  invitationNote,
  invitationNoteLine,
  invitedByOf,
  recallInvitation,
  rememberInvitations,
} from './invitation-note';
import { INVITATION_NOTE_MAX_LENGTH, type InvitationView } from '../shared/dto/invitation';

// The app's tsconfig has no Node types; Jest runs this under Node, so the two
// modules it reads files with are typed here, narrowly (as in notice-route.test).
interface FsLike {
  readFileSync(path: string, encoding: 'utf8'): string;
}
interface PathLike {
  join(...parts: string[]): string;
}
declare const __dirname: string;
declare function require(id: 'fs'): FsLike;
declare function require(id: 'path'): PathLike;
const { readFileSync } = require('fs');
const { join } = require('path');

jest.mock('./invitation-client', () => ({ listMyInvitations: jest.fn() }));
const listMine = jest.mocked(listMyInvitations);

function invite(id: string, overrides: Partial<InvitationView> = {}): InvitationView {
  return {
    id,
    roleId: `role-${id}`,
    talentId: 'talent-1',
    producerId: 'producer-1',
    status: 'PENDING',
    note: 'You would be great for this.',
    createdAt: '2026-12-20T10:00:00.000Z',
    respondedAt: null,
    role: null,
    producer: { id: 'producer-1', companyName: 'Nile Pictures', verified: true },
    conflict: null,
    ...overrides,
  } as InvitationView;
}

beforeEach(() => {
  forgetInvitations();
  listMine.mockReset();
});

describe('invitationNote', () => {
  it.each([null, undefined, '', '  \n '])('reads %p as no note', (note) => {
    expect(invitationNote(note)).toBeNull();
    expect(invitationNoteLine(note)).toBeNull();
  });

  it('keeps the producer’s words, trimmed, line breaks and all', () => {
    expect(invitationNote('  Hi!\n\nSee you Sunday.  ')).toBe('Hi!\n\nSee you Sunday.');
  });

  it('runs the note on one line for the row’s clamp', () => {
    expect(invitationNoteLine('Hi!\n\n\nSee   you\tSunday.')).toBe('Hi! See you Sunday.');
  });

  it('never shortens a long note itself: the row clamps it on screen', () => {
    const long = 'x'.repeat(INVITATION_NOTE_MAX_LENGTH);
    expect(invitationNoteLine(long)).toBe(long);
  });
});

describe('invitedByOf', () => {
  it('names the producer and keeps the note', () => {
    expect(invitedByOf(invite('a'))).toEqual({
      producer: 'Nile Pictures',
      note: 'You would be great for this.',
    });
  });

  it('has no producer or note when the server sent none', () => {
    expect(invitedByOf(invite('a', { producer: null, note: null }))).toEqual({ producer: null, note: null });
    expect(
      invitedByOf(invite('a', { producer: { id: 'p', companyName: '  ', verified: false } })).producer,
    ).toBeNull();
  });
});

describe('the last-seen invitations', () => {
  it('recalls a remembered row by id', () => {
    rememberInvitations([invite('a'), invite('b')]);
    expect(recallInvitation('b')?.id).toBe('b');
    expect(recallInvitation('c')).toBeNull();
  });
});

describe('findMyInvitation', () => {
  it('reads page by page until it finds the invitation, remembering each page', async () => {
    listMine
      .mockResolvedValueOnce({ items: [invite('a')], nextCursor: 'c1' })
      .mockResolvedValueOnce({ items: [invite('b')], nextCursor: 'c2' });
    await expect(findMyInvitation('b')).resolves.toMatchObject({ id: 'b' });
    expect(listMine).toHaveBeenCalledTimes(2);
    expect(listMine).toHaveBeenLastCalledWith({ cursor: 'c1', limit: 50 });
    expect(recallInvitation('a')?.id).toBe('a');
  });

  it('is null once the list ends without it', async () => {
    listMine.mockResolvedValueOnce({ items: [invite('a')], nextCursor: null });
    await expect(findMyInvitation('z')).resolves.toBeNull();
  });

  it('stops after a bounded number of pages', async () => {
    listMine.mockResolvedValue({ items: [invite('a')], nextCursor: 'more' });
    await expect(findMyInvitation('z')).resolves.toBeNull();
    expect(listMine).toHaveBeenCalledTimes(4);
  });
});

describe('where the note shows', () => {
  const read = (...parts: string[]) => readFileSync(join(__dirname, '..', '..', ...parts), 'utf8');

  it('sits under the invite row, clamped by ListRow’s detail line', () => {
    const rows = read('src', 'screens', 'my-application', 'rows.tsx');
    expect(rows).toMatch(/detail=\{note\}/);
    expect(rows).toMatch(/invitationNoteLine\(invite\.note\)/);
    const listRow = read('src', 'design', 'components', 'ListGroup.tsx');
    expect(listRow).toMatch(/numberOfLines=\{DETAIL_LINES\}/);
  });

  it('opens the role with the invitation, which says who invited the talent', () => {
    const rows = read('src', 'screens', 'my-application', 'rows.tsx');
    expect(rows).toMatch(/params: \{ id: invite\.role\.id, invitationId: invite\.id \}/);
    const role = read('app', 'roles', '[id].tsx');
    expect(role).toMatch(/t\('invitations\.invitedBy'/);
    expect(role).toMatch(/invitationId\?: string/);
  });
});
