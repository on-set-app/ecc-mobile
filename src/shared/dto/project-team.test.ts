import { ApplicationNoteView } from './application-note';
import { MessageView } from './messaging';
import {
  CreateProjectInviteInput,
  MyProjectInviteListResult,
  ProjectTeamView,
  UpdateProjectMemberInput,
} from './project-team';

// The team payloads as contract B6 §4 shows them, and the older shapes the
// changed views must still accept (every new key is optional).

const AT = '2026-12-21T10:00:00.000Z';

const invite = {
  id: 'ck_invite',
  projectId: 'ck_project',
  email: 'new@example.com',
  permission: 'REVIEWER',
  status: 'PENDING',
  expiresAt: '2027-01-04T10:00:00.000Z',
  lastSentAt: AT,
  sendCount: 1,
  respondedAt: null,
  createdAt: AT,
};

describe('ProjectTeamView', () => {
  it("parses the owner's view, with emails and invites", () => {
    const team = ProjectTeamView.parse({
      projectId: 'ck_project',
      myPermission: 'OWNER',
      maxTeamSize: 20,
      owner: { userId: 'ck_u1', name: 'Studio One', logoUrl: null, permission: 'OWNER' },
      members: [
        {
          userId: 'ck_u2',
          name: 'Studio Two',
          logoUrl: 'https://cdn.example/logo.png',
          permission: 'EDITOR',
          joinedAt: AT,
          email: 'member@example.com',
        },
      ],
      invites: [invite],
    });
    expect(team.members[0]?.email).toBe('member@example.com');
    expect(team.invites).toHaveLength(1);
  });

  it("parses a member's view: no emails, invites null", () => {
    const team = ProjectTeamView.parse({
      projectId: 'ck_project',
      myPermission: 'VIEWER',
      maxTeamSize: 20,
      owner: { userId: 'ck_u1', name: 'Studio One', logoUrl: null, permission: 'OWNER' },
      members: [{ userId: 'ck_u3', name: 'Studio Three', logoUrl: null, permission: 'VIEWER', joinedAt: AT }],
      invites: null,
    });
    expect(team.invites).toBeNull();
    expect(team.members[0]?.email).toBeUndefined();
  });

  it('never takes OWNER as a member permission', () => {
    const result = ProjectTeamView.safeParse({
      projectId: 'p',
      myPermission: 'OWNER',
      maxTeamSize: 20,
      owner: { userId: 'u1', name: 'A', logoUrl: null, permission: 'OWNER' },
      members: [{ userId: 'u2', name: 'B', logoUrl: null, permission: 'OWNER', joinedAt: AT }],
      invites: [],
    });
    expect(result.success).toBe(false);
  });
});

describe('invite input', () => {
  it('trims and lower-cases the email, as the server does', () => {
    expect(CreateProjectInviteInput.parse({ email: '  New@Example.COM ', permission: 'EDITOR' })).toEqual({
      email: 'new@example.com',
      permission: 'EDITOR',
    });
  });

  it('refuses a bad email, an OWNER invite and a too-long address', () => {
    expect(CreateProjectInviteInput.safeParse({ email: 'nope', permission: 'EDITOR' }).success).toBe(false);
    expect(CreateProjectInviteInput.safeParse({ email: 'a@b.co', permission: 'OWNER' }).success).toBe(false);
    const long = `${'a'.repeat(250)}@b.co`;
    expect(CreateProjectInviteInput.safeParse({ email: long, permission: 'VIEWER' }).success).toBe(false);
  });

  it('changes a member to one of the three member permissions only', () => {
    expect(UpdateProjectMemberInput.safeParse({ permission: 'REVIEWER' }).success).toBe(true);
    expect(UpdateProjectMemberInput.safeParse({ permission: 'OWNER' }).success).toBe(false);
  });
});

describe('MyProjectInviteListResult', () => {
  it('parses the invitee inbox', () => {
    const result = MyProjectInviteListResult.parse({
      emailVerified: true,
      items: [
        {
          id: 'ck_invite',
          projectId: 'ck_project',
          projectTitle: 'Summer campaign',
          ownerName: 'Studio One',
          ownerLogoUrl: null,
          permission: 'EDITOR',
          invitedAt: AT,
          expiresAt: '2027-01-04T10:00:00.000Z',
        },
      ],
    });
    expect(result.items[0]?.ownerName).toBe('Studio One');
  });
});

describe('changed views stay readable from an older server', () => {
  const note = {
    id: 'n1',
    applicationId: 'a1',
    body: 'Strong read',
    createdAt: AT,
    updatedAt: AT,
  };

  it('a note with or without its author', () => {
    expect(ApplicationNoteView.safeParse(note).success).toBe(true);
    const authored = ApplicationNoteView.parse({ ...note, authorUserId: 'u2', authorName: null, mine: false });
    expect(authored.mine).toBe(false);
  });

  const message = {
    id: 'm1',
    threadId: 't1',
    kind: 'USER',
    body: 'Hello',
    fromId: 'u2',
    fromDisplayName: 'Studio Two',
    flagged: false,
    systemEventType: null,
    bookingId: null,
    createdAt: AT,
  };

  it('a message with or without its side', () => {
    expect(MessageView.safeParse(message).success).toBe(true);
    const sided = MessageView.parse({ ...message, fromSide: 'PRODUCER', fromProducerId: 'pp2' });
    expect(sided.fromSide).toBe('PRODUCER');
    expect(MessageView.safeParse({ ...message, kind: 'SYSTEM', fromSide: null, fromProducerId: null }).success).toBe(
      true,
    );
  });
});
