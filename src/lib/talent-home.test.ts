import type { DiscoverRoleView } from '../shared/dto/discovery';

import { homeRoleSuggestions, isTalentHomeEmpty } from './talent-home';

function role(over: Partial<DiscoverRoleView> & { shootEnd?: string | null }): DiscoverRoleView {
  const { shootEnd = null, ...rest } = over;
  return {
    id: 'r',
    myApplicationStatus: null,
    closedAt: null,
    project: { shootEnd } as DiscoverRoleView['project'],
    ...rest,
  } as DiscoverRoleView;
}

describe('homeRoleSuggestions', () => {
  it('drops applied, closed and finished roles and keeps feed order', () => {
    const picked = homeRoleSuggestions([
      role({ id: '1' }),
      role({ id: 'applied', myApplicationStatus: 'SUBMITTED' }),
      role({ id: 'closed', closedAt: '2026-12-01T00:00:00.000Z' }),
      role({ id: 'ended', shootEnd: '2020-01-01T00:00:00.000Z' }),
      role({ id: '2' }),
    ]);
    expect(picked.map((r) => r.id)).toEqual(['1', '2']);
  });

  it('caps the list', () => {
    const many = ['a', 'b', 'c', 'd', 'e'].map((id) => role({ id }));
    expect(homeRoleSuggestions(many)).toHaveLength(3);
    expect(homeRoleSuggestions(many, 2)).toHaveLength(2);
  });
});

describe('isTalentHomeEmpty', () => {
  const none = {
    offers: 0,
    nextShoot: false,
    invitations: 0,
    nextDeadline: false,
    roles: 0,
  };
  it('is true only when every section is empty', () => {
    expect(isTalentHomeEmpty(none)).toBe(true);
    expect(isTalentHomeEmpty({ ...none, roles: 1 })).toBe(false);
    expect(isTalentHomeEmpty({ ...none, nextShoot: true })).toBe(false);
    expect(isTalentHomeEmpty({ ...none, offers: 2 })).toBe(false);
    expect(isTalentHomeEmpty({ ...none, prompts: 1 })).toBe(false);
    expect(isTalentHomeEmpty({ ...none, prompts: 0 })).toBe(true);
  });
});
