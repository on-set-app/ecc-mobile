import { isRoleNotDeletable, roleRemovalAction } from './role-removal';

const open = { closedAt: null };

describe('roleRemovalAction', () => {
  it('deletes a role on a draft that never went live', () => {
    expect(roleRemovalAction({ status: 'DRAFT' }, open)).toBe('delete');
  });

  it('closes instead on a live call', () => {
    expect(roleRemovalAction({ status: 'PUBLISHED' }, open)).toBe('close');
  });

  it('closes instead on a draft that was published before', () => {
    const project = { status: 'DRAFT', firstPublishedAt: '2026-10-01T00:00:00.000Z' } as const;
    expect(roleRemovalAction(project, open)).toBe('close');
  });

  it('offers nothing in review, on a closed call, or for a closed role', () => {
    expect(roleRemovalAction({ status: 'PENDING_REVIEW' }, open)).toBe('none');
    expect(roleRemovalAction({ status: 'CLOSED' }, open)).toBe('none');
    expect(
      roleRemovalAction({ status: 'PUBLISHED' }, { closedAt: '2026-10-01T00:00:00.000Z' }),
    ).toBe('none');
  });
});

describe('isRoleNotDeletable', () => {
  it('recognises the 409 code', () => {
    expect(isRoleNotDeletable({ code: 'ROLE_NOT_DELETABLE' })).toBe(true);
    expect(isRoleNotDeletable({ code: 'ROLE_NOT_EDITABLE' })).toBe(false);
  });
});
