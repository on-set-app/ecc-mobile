import {
  RETIRED_PROJECT_PAGES,
  projectEditHref,
  projectPageHref,
  retiredProjectPageLanding,
  retiredProjectRouteLanding,
} from './retired-project-routes';

describe('retiredProjectPageLanding', () => {
  it('Project settings and the Roles list open the project page', () => {
    expect(retiredProjectPageLanding('p1', RETIRED_PROJECT_PAGES.SETTINGS)).toBe('/projects/p1');
    expect(retiredProjectPageLanding('p1', RETIRED_PROJECT_PAGES.ROLES)).toBe('/projects/p1');
  });

  it('Dates & location opens Edit project', () => {
    expect(retiredProjectPageLanding('p1', RETIRED_PROJECT_PAGES.LOGISTICS)).toBe('/projects/p1/edit');
  });

  it('encodes the id', () => {
    expect(projectPageHref('a/b')).toBe('/projects/a%2Fb');
    expect(projectEditHref('a b')).toBe('/projects/a%20b/edit');
  });
});

describe('retiredProjectRouteLanding', () => {
  it.each([
    ['/projects/p1/settings', '/projects/p1'],
    ['/projects/p1/roles', '/projects/p1'],
    ['/projects/p1/logistics', '/projects/p1/edit'],
    ['/projects/p1/logistics?mode=edit', '/projects/p1/edit'],
    ['/projects/new?id=p1', '/projects/p1/edit'],
    ['/projects/new?from=x&id=p1', '/projects/p1/edit'],
  ])('%s → %s', (route, landing) => {
    expect(retiredProjectRouteLanding(route)).toBe(landing);
  });

  it.each([
    '/projects/p1',
    '/projects/p1/edit',
    '/projects/p1/review',
    '/projects/p1/role-builder',
    '/projects/p1/team',
    '/projects/new',
    '/projects/new?id=',
    '/settings',
  ])('leaves %s alone', (route) => {
    expect(retiredProjectRouteLanding(route)).toBeNull();
  });
});
