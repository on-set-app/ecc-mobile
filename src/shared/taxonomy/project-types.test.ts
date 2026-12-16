import { ProjectTypeValues } from '../enums';

import {
  LEGACY_PROJECT_TYPE_MAP,
  PROJECT_TYPE_GENERAL_GROUP_SLUG,
  PROJECT_TYPE_TAXONOMY_SEED,
  ProjectTypeTaxonomyViewSchema,
  isLegacyProjectType,
  legacyTypeOfKey,
  projectTypeTaxonomyEtag,
} from './project-types';

describe('project-type list (contract §3.1, §3.4)', () => {
  it('bundles a revision-0 seed that is a valid view', () => {
    expect(PROJECT_TYPE_TAXONOMY_SEED.revision).toBe(0);
    expect(ProjectTypeTaxonomyViewSchema.safeParse(PROJECT_TYPE_TAXONOMY_SEED).success).toBe(true);
  });

  it('seeds the 8 old types in one group, "general" (backend #22)', () => {
    expect(PROJECT_TYPE_TAXONOMY_SEED.groups.map((g) => g.slug)).toEqual([
      PROJECT_TYPE_GENERAL_GROUP_SLUG,
    ]);
    const [general] = PROJECT_TYPE_TAXONOMY_SEED.groups;
    expect(general!.types.map((type) => type.legacyType)).toEqual([...ProjectTypeValues]);
    for (const type of general!.types) {
      expect(type.archived).toBe(false);
      expect(type.label.en.length).toBeGreaterThan(0);
      expect(type.label.ar.length).toBeGreaterThan(0);
    }
  });

  it('maps every old value to a key whose legacyType is that value', () => {
    for (const legacy of ProjectTypeValues) {
      expect(legacyTypeOfKey(PROJECT_TYPE_TAXONOMY_SEED, LEGACY_PROJECT_TYPE_MAP[legacy])).toBe(legacy);
    }
  });

  it('is the identity until the owner sends the real list (Agreed changes)', () => {
    for (const legacy of ProjectTypeValues) expect(LEGACY_PROJECT_TYPE_MAP[legacy]).toBe(legacy);
  });

  it('reads no legacyType for a key the list does not hold', () => {
    expect(legacyTypeOfKey(PROJECT_TYPE_TAXONOMY_SEED, 'PODCAST')).toBeNull();
  });

  it('knows the old values', () => {
    expect(isLegacyProjectType('FILM')).toBe(true);
    expect(isLegacyProjectType('FEATURE_FILM')).toBe(false);
    expect(isLegacyProjectType(undefined)).toBe(false);
  });

  it('names the ETag the way the server does', () => {
    expect(projectTypeTaxonomyEtag(4)).toBe('"project-types-r4"');
  });
});
