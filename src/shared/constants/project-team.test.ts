import { ProjectActionValues, ProjectPermissionValues, type ProjectAction, type ProjectPermission } from '../enums';
import { PROJECT_PERMISSION_MATRIX, projectPermissionAllows } from './project-team';

// Contract B6 §3, row by row: Y = allowed for OWNER, EDITOR, REVIEWER, VIEWER.
const EXPECTED: Record<ProjectAction, string> = {
  PROJECT_VIEW: 'YYYY',
  APPLICATIONS_MARK_SEEN: 'YYYY',
  PROJECT_EDIT: 'YY--',
  PROJECT_SUBMIT: 'YY--',
  PROJECT_CLOSE: 'Y---',
  PROJECT_DELETE: 'Y---',
  ROLE_EDIT: 'YY--',
  APPLICANT_VIEW: 'YYYY',
  APPLICANT_SHORTLIST: 'YYY-',
  APPLICANT_DECIDE: 'YY--',
  NOTE_VIEW: 'YYYY',
  NOTE_WRITE: 'YYY-',
  NOTE_DELETE_ANY: 'Y---',
  BOOKING_VIEW: 'YYYY',
  OFFER_SEND: 'YY--',
  BOOKING_MANAGE: 'YY--',
  TALENT_INVITE: 'YY--',
  CLIENT_LINK_MANAGE: 'YY--',
  MESSAGE: 'YY--',
  TEAM_VIEW: 'YYYY',
  TEAM_MANAGE: 'Y---',
  TEAM_LEAVE: '-YYY',
};

const ORDER: readonly ProjectPermission[] = ['OWNER', 'EDITOR', 'REVIEWER', 'VIEWER'];

describe('projectPermissionAllows', () => {
  it('covers every action of the enum, and only those', () => {
    expect(Object.keys(PROJECT_PERMISSION_MATRIX).sort()).toEqual([...ProjectActionValues].sort());
    expect(Object.keys(EXPECTED).sort()).toEqual([...ProjectActionValues].sort());
    expect([...ProjectPermissionValues]).toEqual(ORDER);
  });

  it.each(ProjectActionValues)('%s matches the contract matrix', (action) => {
    const row = ORDER.map((permission) => (projectPermissionAllows(permission, action) ? 'Y' : '-')).join('');
    expect(row).toBe(EXPECTED[action]);
  });

  it('lets a viewer only read and leave', () => {
    const allowed = ProjectActionValues.filter((action) => projectPermissionAllows('VIEWER', action));
    expect(allowed).toEqual([
      'PROJECT_VIEW',
      'APPLICATIONS_MARK_SEEN',
      'APPLICANT_VIEW',
      'NOTE_VIEW',
      'BOOKING_VIEW',
      'TEAM_VIEW',
      'TEAM_LEAVE',
    ]);
  });
});
