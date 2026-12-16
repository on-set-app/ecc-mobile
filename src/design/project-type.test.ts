import { ProjectTypeValues } from '../shared/enums';
import { color } from './tokens';
import {
  PROJECT_TYPE_GROUP,
  PROJECT_TYPE_TILE_SIZES,
  projectTypeGroupOf,
  ProjectTypeGroups,
} from './project-type';

describe('projectTypeGroupOf', () => {
  test.each([
    ['TV', 'drama'],
    ['FILM', 'drama'],
    ['SHORT_FILM', 'drama'],
    ['COMMERCIAL', 'advertising'],
    ['SOCIAL', 'online'],
    ['WEB', 'online'],
    ['MUSIC_VIDEO', 'musicLive'],
    ['EVENT', 'musicLive'],
  ] as const)('%s → %s', (type, group) => {
    expect(projectTypeGroupOf(type)).toBe(group);
  });

  it('places every project type the enum has', () => {
    for (const type of ProjectTypeValues) {
      expect(Object.values(ProjectTypeGroups)).toContain(PROJECT_TYPE_GROUP[type]);
    }
  });

  it('falls back to the neutral drama tile for an unknown type', () => {
    expect(projectTypeGroupOf('PODCAST')).toBe('drama');
  });
});

describe('project type tokens', () => {
  it('has a tint and an icon in both schemes for every group', () => {
    for (const group of Object.values(ProjectTypeGroups)) {
      const swatch = color.projectType[group];
      for (const scheme of ['light', 'dark'] as const) {
        expect(swatch.tint[scheme]).toMatch(/^#[0-9A-F]{6}$/);
        expect(swatch.icon[scheme]).toMatch(/^#[0-9A-F]{6}$/);
      }
    }
  });

  it('aliases drama and advertising to the existing tokens', () => {
    expect(color.projectType.drama.tint).toBe(color.chip);
    expect(color.projectType.drama.icon).toBe(color.text.primary);
    expect(color.projectType.advertising.tint).toBe(color.infoSoft);
    expect(color.projectType.advertising.icon).toBe(color.info);
  });

  it('uses the design system values for teal and plum', () => {
    expect(color.projectType.online).toEqual({
      tint: { light: '#E3F1F3', dark: '#10292D' },
      icon: { light: '#1E6670', dark: '#6CC4CF' },
    });
    expect(color.projectType.musicLive).toEqual({
      tint: { light: '#F3EAF2', dark: '#2E1A2C' },
      icon: { light: '#7A3B72', dark: '#D69CCB' },
    });
  });
});

describe('PROJECT_TYPE_TILE_SIZES', () => {
  it('keeps the icon inside the tile at every size', () => {
    for (const size of Object.values(PROJECT_TYPE_TILE_SIZES)) {
      expect(size.icon).toBeLessThan(size.box);
    }
  });
});
