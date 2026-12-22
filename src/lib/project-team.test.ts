import {
  canDeleteNote,
  inviteIsOpen,
  inviteState,
  isProjectTeamRefusal,
  messagePlacement,
  noteAuthorLabel,
  noteIsPrivate,
  notesHaveTeammates,
  projectAllows,
  projectPermissionOf,
  projectTeamErrorCopy,
  projectTeamErrorMessage,
  teamHasRoom,
  teamPlacesUsed,
  teamWriteNeedsRefresh,
  threadPinAllowed,
} from './project-team';

// ./api reaches for expo-constants at import time.
jest.mock('./api', () => ({
  ApiError: class ApiError extends Error {
    status: number;
    code: string | undefined;
    constructor(status: number, code: string | undefined, message: string) {
      super(message);
      this.status = status;
      this.code = code;
    }
  },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ApiError } = require('./api') as typeof import('./api');

const NOW = new Date('2026-12-21T10:00:00.000Z');
const LATER = '2027-01-04T10:00:00.000Z';
const EARLIER = '2026-12-20T10:00:00.000Z';

describe('projectPermissionOf / projectAllows', () => {
  it('reads an older server, which sends no permission, as the owner', () => {
    expect(projectPermissionOf({})).toBe('OWNER');
    expect(projectAllows({}, 'PROJECT_CLOSE')).toBe(true);
  });

  it('gates by the caller permission', () => {
    expect(projectAllows({ myPermission: 'REVIEWER' }, 'APPLICANT_SHORTLIST')).toBe(true);
    expect(projectAllows({ myPermission: 'REVIEWER' }, 'APPLICANT_DECIDE')).toBe(false);
    expect(projectAllows({ myPermission: 'EDITOR' }, 'TEAM_MANAGE')).toBe(false);
  });

  it('allows nothing gated while the project is not loaded', () => {
    expect(projectAllows(null, 'OFFER_SEND')).toBe(false);
    expect(projectAllows(undefined, 'PROJECT_VIEW')).toBe(false);
  });
});

describe('threadPinAllowed', () => {
  it('offers Pin / Unpin on the producer side to the owner only', () => {
    expect(threadPinAllowed('PRODUCER', { myPermission: 'OWNER' })).toBe(true);
    expect(threadPinAllowed('PRODUCER', { myPermission: 'EDITOR' })).toBe(false);
    expect(threadPinAllowed('PRODUCER', { myPermission: 'REVIEWER' })).toBe(false);
    expect(threadPinAllowed('PRODUCER', { myPermission: 'VIEWER' })).toBe(false);
  });

  it('reads an older server, which sends no permission, as the owner', () => {
    expect(threadPinAllowed('PRODUCER', {})).toBe(true);
  });

  it('keeps the action while there is no project context', () => {
    expect(threadPinAllowed('PRODUCER', null)).toBe(true);
    expect(threadPinAllowed('PRODUCER', undefined)).toBe(true);
  });

  it('leaves the talent side alone: their pin is their own', () => {
    expect(threadPinAllowed('TALENT', null)).toBe(true);
    expect(threadPinAllowed('TALENT', { myPermission: 'VIEWER' })).toBe(true);
  });
});

describe('isProjectTeamRefusal', () => {
  it('matches the two standing codes only', () => {
    expect(isProjectTeamRefusal({ code: 'PROJECT_PERMISSION_DENIED' })).toBe(true);
    expect(isProjectTeamRefusal({ code: 'PROJECT_OWNER_UNAVAILABLE' })).toBe(true);
    expect(isProjectTeamRefusal({ code: 'FORBIDDEN' })).toBe(false);
    expect(isProjectTeamRefusal(null)).toBe(false);
  });
});

describe('teamWriteNeedsRefresh', () => {
  it('reads the team again when what is on screen is stale', () => {
    expect(teamWriteNeedsRefresh({ code: 'PROJECT_PERMISSION_DENIED', status: 403 })).toBe(true);
    expect(teamWriteNeedsRefresh({ code: 'PROJECT_INVITE_NOT_PENDING', status: 409 })).toBe(true);
    expect(teamWriteNeedsRefresh({ code: 'PROJECT_TEAM_FULL', status: 409 })).toBe(true);
    expect(teamWriteNeedsRefresh({ code: 'NOT_FOUND', status: 404 })).toBe(true);
    expect(teamWriteNeedsRefresh({ code: 'PROJECT_INVITE_SEND_LIMIT', status: 429 })).toBe(false);
    expect(teamWriteNeedsRefresh(new Error('offline'))).toBe(false);
  });
});

describe('invites', () => {
  it('reads a pending invite past its expiry as expired', () => {
    expect(inviteState({ status: 'PENDING', expiresAt: LATER }, NOW)).toBe('pending');
    expect(inviteState({ status: 'PENDING', expiresAt: EARLIER }, NOW)).toBe('expired');
    expect(inviteState({ status: 'EXPIRED', expiresAt: EARLIER }, NOW)).toBe('expired');
    expect(inviteState({ status: 'DECLINED', expiresAt: LATER }, NOW)).toBe('declined');
    expect(inviteState({ status: 'REVOKED', expiresAt: LATER }, NOW)).toBe('closed');
  });

  it('lets a pending invite, live or expired, be resent or cancelled; a declined one not', () => {
    expect(inviteIsOpen({ status: 'PENDING', expiresAt: LATER })).toBe(true);
    expect(inviteIsOpen({ status: 'EXPIRED', expiresAt: EARLIER })).toBe(true);
    expect(inviteIsOpen({ status: 'DECLINED', expiresAt: LATER })).toBe(false);
  });

  it('counts members and open invites against the cap', () => {
    const member = { userId: 'u', name: 'S', logoUrl: null, permission: 'EDITOR' as const, joinedAt: EARLIER };
    const invite = (status: 'PENDING' | 'EXPIRED' | 'DECLINED') => ({
      id: status,
      projectId: 'p',
      email: 'a@b.co',
      permission: 'VIEWER' as const,
      status,
      expiresAt: LATER,
      lastSentAt: EARLIER,
      sendCount: 1,
      respondedAt: null,
      createdAt: EARLIER,
    });
    const team = { members: [member], invites: [invite('PENDING'), invite('EXPIRED'), invite('DECLINED')], maxTeamSize: 3 };
    expect(teamPlacesUsed(team)).toBe(3);
    expect(teamHasRoom(team)).toBe(false);
    expect(teamHasRoom({ ...team, maxTeamSize: 4 })).toBe(true);
    expect(teamPlacesUsed({ members: [member], invites: null })).toBe(1);
  });
});

describe('projectTeamErrorCopy', () => {
  it('names each team refusal', () => {
    expect(projectTeamErrorCopy({ code: 'PROJECT_INVITE_EXISTS', params: { inviteId: 'i' } })?.key).toBe(
      'projectTeam.errors.inviteExists',
    );
    expect(projectTeamErrorCopy({ code: 'PROJECT_MEMBER_EXISTS' })?.key).toBe('projectTeam.errors.memberExists');
    expect(projectTeamErrorCopy({ code: 'PROJECT_INVITE_NOT_PENDING' })?.key).toBe('projectTeam.errors.notPending');
    expect(projectTeamErrorCopy({ code: 'PROJECT_INVITE_EMAIL_UNVERIFIED' })?.key).toBe(
      'projectTeam.errors.emailUnverified',
    );
    expect(projectTeamErrorCopy({ code: 'PRODUCER_PROFILE_REQUIRED' })?.key).toBe('projectTeam.errors.profileRequired');
    expect(projectTeamErrorCopy({ code: 'NOT_FOUND' })).toBeNull();
  });

  it('says the cap, from the params or the contract', () => {
    expect(projectTeamErrorCopy({ code: 'PROJECT_TEAM_FULL', params: { max: 20 } })).toEqual({
      key: 'projectTeam.errors.teamFull',
      params: { count: 20 },
    });
    expect(projectTeamErrorCopy({ code: 'PROJECT_TEAM_FULL', params: { max: 'lots' } })?.params).toEqual({ count: 20 });
  });

  it('tells the send limits apart', () => {
    const limit = (params: Record<string, unknown>) =>
      projectTeamErrorCopy({ code: 'PROJECT_INVITE_SEND_LIMIT', params });
    expect(limit({ reason: 'DAILY', max: 30 })).toEqual({ key: 'projectTeam.errors.sendDaily', params: { count: 30 } });
    expect(limit({ reason: 'MAX_SENDS', max: 5 })).toEqual({
      key: 'projectTeam.errors.sendMaxSends',
      params: { count: 5 },
    });
    // Minutes, rounded up, never zero.
    expect(limit({ reason: 'COOLDOWN', retryAfterSeconds: 61 })).toEqual({
      key: 'projectTeam.errors.sendCooldown',
      params: { count: 2 },
    });
    expect(limit({ reason: 'COOLDOWN', retryAfterSeconds: 5 })?.params).toEqual({ count: 1 });
    expect(limit({ reason: 'COOLDOWN' })?.params).toEqual({ count: 10 });
  });
});

describe('projectTeamErrorMessage', () => {
  const t = (key: string, options?: Record<string, unknown>) =>
    options ? `t:${key}:${JSON.stringify(options)}` : `t:${key}`;

  it('uses the team copy first, else the shared copy', () => {
    expect(projectTeamErrorMessage({ code: 'PROJECT_TEAM_FULL', params: { max: 20 } }, t, 'x')).toBe(
      't:projectTeam.errors.teamFull:{"count":20}',
    );
    expect(projectTeamErrorMessage(new ApiError(403, 'PROJECT_PERMISSION_DENIED', 'Forbidden'), t, 'x')).toBe(
      't:projectTeam.errors.permissionDenied',
    );
    expect(projectTeamErrorMessage(new Error('offline'), t, 'x')).toBe('t:common.errors.network');
  });
});

describe('team notes', () => {
  it('lets members delete their own notes and only the owner anyone else', () => {
    expect(canDeleteNote({ mine: true }, 'REVIEWER')).toBe(true);
    expect(canDeleteNote({ mine: true }, 'VIEWER')).toBe(false);
    expect(canDeleteNote({ mine: false }, 'EDITOR')).toBe(false);
    expect(canDeleteNote({ mine: false }, 'OWNER')).toBe(true);
    // An older server: every note is the caller's.
    expect(canDeleteNote({}, 'OWNER')).toBe(true);
  });

  it('names authors only once a teammate has written', () => {
    const t = (key: string) => `t:${key}`;
    expect(notesHaveTeammates([{ mine: true }, {}])).toBe(false);
    expect(notesHaveTeammates([{ mine: true }, { mine: false }])).toBe(true);
    expect(noteAuthorLabel({ mine: true }, false, t)).toBeNull();
    expect(noteAuthorLabel({ mine: true }, true, t)).toBe('t:applicantNotes.byYou');
    expect(noteAuthorLabel({ mine: false, authorName: 'Studio Two' }, true, t)).toBe('Studio Two');
    expect(noteAuthorLabel({ mine: false, authorName: null }, true, t)).toBeNull();
  });

  it('marks only a note from before teams as private; an older server sends team notes', () => {
    expect(noteIsPrivate({ teamVisible: false })).toBe(true);
    expect(noteIsPrivate({ teamVisible: true })).toBe(false);
    expect(noteIsPrivate({})).toBe(false);
  });
});

describe('messagePlacement', () => {
  const base = { kind: 'USER' as const, fromDisplayName: 'Studio Two' };

  it("puts the viewer's own message on their side, unnamed", () => {
    expect(messagePlacement({ ...base, fromId: 'me', fromSide: 'PRODUCER' }, 'PRODUCER', 'me')).toEqual({
      onViewerSide: true,
      teammateName: null,
    });
  });

  it("puts a teammate's message on the viewer's side with their name", () => {
    expect(messagePlacement({ ...base, fromId: 'mate', fromSide: 'PRODUCER' }, 'PRODUCER', 'me')).toEqual({
      onViewerSide: true,
      teammateName: 'Studio Two',
    });
  });

  it('names nobody on the viewer side while the user id is unknown', () => {
    expect(messagePlacement({ ...base, fromId: 'me', fromSide: 'PRODUCER' }, 'PRODUCER', null)).toEqual({
      onViewerSide: true,
      teammateName: null,
    });
  });

  it("keeps the other side's message, and SYSTEM lines, off the viewer's side", () => {
    expect(messagePlacement({ ...base, fromId: 'talent', fromSide: 'TALENT' }, 'PRODUCER', 'me').onViewerSide).toBe(
      false,
    );
    expect(
      messagePlacement({ kind: 'SYSTEM', fromId: null, fromSide: null, fromDisplayName: null }, 'PRODUCER', 'me'),
    ).toEqual({ onViewerSide: false, teammateName: null });
  });

  it('places by fromId alone when the server sends no side', () => {
    expect(messagePlacement({ ...base, fromId: 'mate' }, 'PRODUCER', 'me').onViewerSide).toBe(false);
  });
});
