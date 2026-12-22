// The requests the client makes are what is under test; ./api reaches for
// expo-constants at import time (jest hoists the mock above the imports).
import { apiRequest } from './api';
import {
  acceptProjectInvite,
  declineProjectInvite,
  getProjectTeam,
  inviteToProject,
  leaveProject,
  listMyProjectInvites,
  removeProjectMember,
  resendProjectInvite,
  revokeProjectInvite,
  updateProjectMember,
} from './project-team-client';

jest.mock('./api', () => ({ apiRequest: jest.fn() }));

const mockApiRequest = apiRequest as jest.MockedFunction<typeof apiRequest>;

beforeEach(() => {
  jest.clearAllMocks();
  mockApiRequest.mockResolvedValue(undefined);
});

describe('project team client', () => {
  it('reads the team', async () => {
    await getProjectTeam('p 1');
    expect(mockApiRequest).toHaveBeenCalledWith('/projects/p%201/team', { method: 'GET' });
  });

  it('invites by email with a member permission', async () => {
    await inviteToProject('p1', { email: 'new@example.com', permission: 'REVIEWER' });
    expect(mockApiRequest).toHaveBeenCalledWith('/projects/p1/team/invites', {
      method: 'POST',
      body: { email: 'new@example.com', permission: 'REVIEWER' },
    });
  });

  it('resends and revokes an invite of the project', async () => {
    await resendProjectInvite('p1', 'i/1');
    expect(mockApiRequest).toHaveBeenCalledWith('/projects/p1/team/invites/i%2F1/resend', {
      method: 'POST',
      body: {},
    });
    await revokeProjectInvite('p1', 'i1');
    expect(mockApiRequest).toHaveBeenLastCalledWith('/projects/p1/team/invites/i1', { method: 'DELETE' });
  });

  it('changes and removes a member', async () => {
    await updateProjectMember('p1', 'u2', 'VIEWER');
    expect(mockApiRequest).toHaveBeenCalledWith('/projects/p1/team/members/u2', {
      method: 'PATCH',
      body: { permission: 'VIEWER' },
    });
    await removeProjectMember('p1', 'u2');
    expect(mockApiRequest).toHaveBeenLastCalledWith('/projects/p1/team/members/u2', { method: 'DELETE' });
  });

  it('leaves with the `me` id', async () => {
    await leaveProject('p1');
    expect(mockApiRequest).toHaveBeenCalledWith('/projects/p1/team/members/me', { method: 'DELETE' });
  });
});

describe('the invitee', () => {
  it('lists their invites', async () => {
    await listMyProjectInvites();
    expect(mockApiRequest).toHaveBeenCalledWith('/project-invites/me', { method: 'GET' });
  });

  it('accepts and declines by invite id', async () => {
    await acceptProjectInvite('i1');
    expect(mockApiRequest).toHaveBeenCalledWith('/project-invites/i1/accept', { method: 'POST', body: {} });
    await declineProjectInvite('i1');
    expect(mockApiRequest).toHaveBeenLastCalledWith('/project-invites/i1/decline', { method: 'POST', body: {} });
  });
});
