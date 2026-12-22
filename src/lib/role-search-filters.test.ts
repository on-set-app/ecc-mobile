import {
  EMPTY_ROLE_FILTERS,
  appliedRoleSuggestionKeys,
  removeRoleFilterChip,
  roleFilterChips,
  roleFilterCount,
  toRoleQuery,
  withRoleSuggestion,
  type RoleFilterState,
} from './role-search-filters';
import { ROLE_SEARCH_CAPS_ALL, ROLE_SEARCH_CAPS_TODAY } from './search-seams';

const FULL: RoleFilterState = {
  governorates: ['Cairo', 'Giza'],
  categories: ['ACTOR', 'MODEL'],
  payStatus: 'PAID',
  projectTypeKey: 'commercial',
  fitsMe: true,
};

describe('toRoleQuery', () => {
  test('empty sends nothing', () => {
    expect(toRoleQuery(EMPTY_ROLE_FILTERS, ROLE_SEARCH_CAPS_ALL)).toEqual({});
  });

  test("today's server: one city, one type, no fitsMe", () => {
    expect(toRoleQuery(FULL, ROLE_SEARCH_CAPS_TODAY)).toEqual({
      governorate: 'Cairo',
      category: 'ACTOR',
      payStatus: 'PAID',
      projectTypeKey: 'commercial',
    });
  });

  test('a server that takes the plan: lists and fitsMe', () => {
    expect(toRoleQuery(FULL, ROLE_SEARCH_CAPS_ALL)).toEqual({
      governorate: ['Cairo', 'Giza'],
      category: ['ACTOR', 'MODEL'],
      payStatus: 'PAID',
      projectTypeKey: 'commercial',
      fitsMe: true,
    });
  });
});

describe('role chips', () => {
  test('one per filter sent, in the sheet order', () => {
    expect(roleFilterChips(FULL, ROLE_SEARCH_CAPS_ALL).map((c) => c.key)).toEqual([
      'fitsMe',
      'governorate:Cairo',
      'governorate:Giza',
      'category:ACTOR',
      'category:MODEL',
      'payStatus',
      'projectType',
    ]);
    expect(roleFilterCount(FULL, ROLE_SEARCH_CAPS_TODAY)).toBe(4);
  });

  test('removing a chip drops only its filter', () => {
    const [, cairo] = roleFilterChips(FULL, ROLE_SEARCH_CAPS_ALL);
    expect(removeRoleFilterChip(FULL, cairo).governorates).toEqual(['Giza']);
    const type = roleFilterChips(FULL, ROLE_SEARCH_CAPS_ALL).find((c) => c.kind === 'projectType')!;
    expect(removeRoleFilterChip(FULL, type).projectTypeKey).toBeUndefined();
    const fits = roleFilterChips(FULL, ROLE_SEARCH_CAPS_ALL)[0];
    expect(removeRoleFilterChip(FULL, fits).fitsMe).toBeUndefined();
  });
});

describe('role suggestions', () => {
  const giza = { kind: 'city' as const, value: 'Giza', label: { en: 'Giza', ar: 'الجيزة' } };
  test('a city or type replaces, or joins once lists are taken', () => {
    const one = { ...EMPTY_ROLE_FILTERS, governorates: ['Cairo' as const] };
    expect(withRoleSuggestion(one, giza, false).governorates).toEqual(['Giza']);
    expect(withRoleSuggestion(one, giza, true).governorates).toEqual(['Cairo', 'Giza']);
    const actor = { kind: 'category' as const, value: 'ACTOR', label: { en: 'Actor', ar: 'ممثل' } };
    expect(withRoleSuggestion(EMPTY_ROLE_FILTERS, actor, false).categories).toEqual(['ACTOR']);
  });

  test('skills are not role filters', () => {
    const skill = { kind: 'skill' as const, value: 'سباحة', label: { en: 'Swimming', ar: 'سباحة' } };
    expect(withRoleSuggestion(EMPTY_ROLE_FILTERS, skill, true)).toBe(EMPTY_ROLE_FILTERS);
  });

  test('applied keys', () => {
    expect([...appliedRoleSuggestionKeys(FULL)]).toEqual(['city:Cairo', 'city:Giza', 'category:ACTOR', 'category:MODEL']);
  });
});
