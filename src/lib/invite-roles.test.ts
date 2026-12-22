import type { InviteRoleItem } from '../shared/dto/invitation';

import {
  groupInviteRolesByProject,
  inviteBarState,
  inviteRolesAfterFailure,
  INVITATION_REFUSAL_FALLBACK_KEY,
  invitationRefusalKey,
  invitedWhen,
  isInviteAllTaken,
  isInviteRoleSelectable,
} from './invite-roles';

const item = (roleId: string, projectId: string, over: Partial<InviteRoleItem> = {}): InviteRoleItem => ({
  roleId,
  roleTitle: `Role ${roleId}`,
  projectId,
  projectTitle: `Project ${projectId}`,
  category: 'ACTOR',
  relation: 'NONE',
  applicationId: null,
  invitedAt: null,
  ...over,
});

describe('groupInviteRolesByProject', () => {
  it('groups under each project in server order', () => {
    const groups = groupInviteRolesByProject([item('a', 'p2'), item('b', 'p1'), item('c', 'p2')]);
    expect(groups.map((g) => g.projectId)).toEqual(['p2', 'p1']);
    expect(groups[0].roles.map((r) => r.roleId)).toEqual(['a', 'c']);
    expect(groups[1].roles.map((r) => r.roleId)).toEqual(['b']);
    expect(groups[0].projectTitle).toBe('Project p2');
  });

  it('keeps two projects with the same title apart', () => {
    const groups = groupInviteRolesByProject([
      item('a', 'p1', { projectTitle: 'Film' }),
      item('b', 'p2', { projectTitle: 'Film' }),
    ]);
    expect(groups).toHaveLength(2);
  });

  it('is empty for no roles', () => {
    expect(groupInviteRolesByProject([])).toEqual([]);
  });
});

describe('isInviteRoleSelectable', () => {
  it('only lets NONE rows be picked', () => {
    expect(isInviteRoleSelectable({ relation: 'NONE' })).toBe(true);
    expect(isInviteRoleSelectable({ relation: 'APPLIED' })).toBe(false);
    expect(isInviteRoleSelectable({ relation: 'INVITED' })).toBe(false);
  });
});

describe('isInviteAllTaken', () => {
  it('is false while any role is still open to this talent', () => {
    expect(
      isInviteAllTaken({ canInvite: true, items: [item('a', 'p', { relation: 'APPLIED' }), item('b', 'p')] }),
    ).toBe(false);
  });

  it('is true when every role is applied to or invited to', () => {
    expect(
      isInviteAllTaken({
        canInvite: true,
        items: [item('a', 'p', { relation: 'APPLIED' }), item('b', 'p', { relation: 'INVITED' })],
      }),
    ).toBe(true);
  });

  it('is true when the server says the talent cannot be invited', () => {
    expect(isInviteAllTaken({ canInvite: false, items: [item('a', 'p')] })).toBe(true);
    expect(isInviteAllTaken({ canInvite: false, items: [] })).toBe(true);
  });

  it('is false for a producer with no open roles (the sheet explains)', () => {
    expect(isInviteAllTaken({ canInvite: true, items: [] })).toBe(false);
  });
});

describe('invitedWhen', () => {
  const now = new Date(2026, 11, 18, 12); // Fri 18 Dec 2026, local time
  const at = (y: number, m: number, d: number) => new Date(y, m, d, 9).toISOString();

  it('shows the short weekday within the week', () => {
    expect(invitedWhen(at(2026, 11, 14), 'en', now)).toEqual({ kind: 'weekday', text: 'Mon' });
    expect(invitedWhen(at(2026, 11, 18), 'en', now)).toEqual({ kind: 'weekday', text: 'Fri' });
  });

  it('shows the date once it is a week or more old', () => {
    expect(invitedWhen(at(2026, 11, 11), 'en', now)).toEqual({ kind: 'date', text: '11 Dec' });
    expect(invitedWhen(at(2025, 11, 1), 'en', now)).toEqual({ kind: 'date', text: '1 Dec 2025' });
  });

  it('treats an invite up to a day in the future as this week', () => {
    expect(invitedWhen(at(2026, 11, 19), 'en', now)).toEqual({ kind: 'weekday', text: 'Sat' });
  });

  it('shows the date for an invite more than a day in the future', () => {
    expect(invitedWhen(at(2026, 11, 21), 'en', now)).toEqual({ kind: 'date', text: '21 Dec' });
  });

  it('writes the Arabic weekday', () => {
    const when = invitedWhen(at(2026, 11, 14), 'ar', now);
    expect(when.kind).toBe('weekday');
    expect(when.text).toBe(new Date(2026, 11, 14, 9).toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'short' }));
    expect(when.text).toMatch(/[\u0600-\u06FF]/);
  });

  it('writes an Arabic date with Latin digits', () => {
    const when = invitedWhen(at(2026, 11, 1), 'ar', now);
    expect(when.kind).toBe('date');
    expect(when.text).toMatch(/1/);
    expect(when.text).not.toMatch(/[٠-٩]/);
  });
});

describe('invitationRefusalKey', () => {
  const refused = (reason?: unknown) => ({
    status: 403,
    code: 'INVITATION_NOT_ALLOWED',
    params: reason === undefined ? undefined : { reason },
  });

  it('maps each reason to its copy', () => {
    expect(invitationRefusalKey(refused('ALREADY_APPLIED'))).toBe('invitations.refused.alreadyApplied');
    expect(invitationRefusalKey(refused('ALREADY_INVITED'))).toBe('invitations.alreadyInvited');
    expect(invitationRefusalKey(refused('ROLE_NOT_OPEN'))).toBe('invitations.refused.roleNotOpen');
    expect(invitationRefusalKey(refused('AGE_GROUP_MISMATCH'))).toBe('invitations.refused.ageGroupMismatch');
  });

  it('reads the old 409 INVITATION_EXISTS as already invited', () => {
    expect(invitationRefusalKey({ status: 409, code: 'INVITATION_EXISTS' })).toBe('invitations.alreadyInvited');
  });

  it('falls back for a refusal with no known reason', () => {
    expect(invitationRefusalKey(refused())).toBe(INVITATION_REFUSAL_FALLBACK_KEY);
    expect(invitationRefusalKey(refused('SOMETHING_NEW'))).toBe(INVITATION_REFUSAL_FALLBACK_KEY);
    expect(invitationRefusalKey(refused('toString'))).toBe(INVITATION_REFUSAL_FALLBACK_KEY);
  });

  it('is null for failures that are not refusals', () => {
    expect(invitationRefusalKey({ status: 500, code: undefined })).toBeNull();
    expect(invitationRefusalKey({ status: 0, code: undefined })).toBeNull();
    expect(invitationRefusalKey({ status: 403, code: 'FORBIDDEN' })).toBeNull();
  });
});

describe('inviteRolesAfterFailure', () => {
  const ready = { status: 'ready' as const, data: { talentId: 't', canInvite: true, items: [item('a', 'p')] } };

  it('hides the invite on a 404, like the profile', () => {
    expect(inviteRolesAfterFailure({ status: 'loading' }, 404)).toEqual({ status: 'hidden' });
    expect(inviteRolesAfterFailure(ready, 404)).toEqual({ status: 'hidden' });
  });

  it('keeps a list already loaded', () => {
    expect(inviteRolesAfterFailure(ready, 500)).toBe(ready);
    expect(inviteRolesAfterFailure(ready, undefined)).toBe(ready);
  });

  it('is an error when nothing was loaded', () => {
    expect(inviteRolesAfterFailure({ status: 'loading' }, 500)).toEqual({ status: 'error' });
    expect(inviteRolesAfterFailure({ status: 'error' }, undefined)).toEqual({ status: 'error' });
  });
});

describe('inviteBarState', () => {
  const data = (relation: InviteRoleItem['relation']) => ({
    talentId: 't',
    canInvite: true,
    items: [item('a', 'p', { relation })],
  });

  it('offers the invite while loading or after a failure', () => {
    expect(inviteBarState({ status: 'loading' })).toBe('invite');
    expect(inviteBarState({ status: 'error' })).toBe('invite');
  });

  it('shows Applied only after a successful load with every role taken', () => {
    expect(inviteBarState({ status: 'ready', data: data('APPLIED') })).toBe('applied');
    expect(inviteBarState({ status: 'ready', data: data('NONE') })).toBe('invite');
  });

  it('shows nothing when the roles call said 404', () => {
    expect(inviteBarState({ status: 'hidden' })).toBe('none');
  });
});
