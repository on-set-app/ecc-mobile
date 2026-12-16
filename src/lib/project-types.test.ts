import { PROJECT_TYPE_TAXONOMY_SEED } from '../shared/taxonomy/project-types';

import { buildProjectTypeIndex, type ProjectTypeList } from './project-type-store';
import {
  PROJECT_TYPE_FALLBACK_COPY,
  choiceAfterRefusal,
  choiceOfProject,
  localizedLabel,
  legacyChoice,
  pickerShowsGroupTitles,
  projectTypeDisplay,
  projectTypeFields,
  projectTypeFilterForServer,
  projectTypeFilterLabel,
  projectTypeFilterSignature,
  projectTypePickerSections,
  withProjectTypeFilter,
} from './project-types';

const t = (key: string) => `t:${key}`;
const label = (en: string, ar = `ع-${en}`) => ({ en, ar });

const LIST: ProjectTypeList = {
  revision: 5,
  groups: [
    PROJECT_TYPE_TAXONOMY_SEED.groups[0]!,
    {
      id: 'g2',
      slug: 'drama',
      name: label('Drama'),
      archived: false,
      types: [
        { id: 't1', key: 'FEATURE_FILM', label: label('Feature film'), archived: false, legacyType: 'FILM' },
        { id: 't2', key: 'SITCOM', label: label('Sitcom'), archived: true, legacyType: 'TV' },
        { id: 't3', key: 'PODCAST', label: label('Podcast'), archived: false, legacyType: null },
      ],
    },
    {
      id: 'g3',
      slug: 'retired',
      name: label('Retired'),
      archived: true,
      types: [{ id: 't4', key: 'OLD_SHOW', label: label('Old show'), archived: false, legacyType: 'EVENT' }],
    },
  ],
};
const INDEX = buildProjectTypeIndex(LIST);

describe('projectTypeDisplay', () => {
  it('names a listed key from the list, in the reader language, with its legacyType tile', () => {
    expect(projectTypeDisplay({ typeKey: 'FEATURE_FILM', type: 'FILM' }, INDEX, 'ar', t)).toEqual({
      label: 'ع-Feature film',
      tileType: 'FILM',
    });
    expect(projectTypeDisplay({ typeKey: 'FEATURE_FILM' }, INDEX, 'en', t).label).toBe('Feature film');
  });

  it('still names an archived type (a stored key renders)', () => {
    expect(projectTypeDisplay({ typeKey: 'SITCOM', type: 'TV' }, INDEX, 'en', t)).toEqual({
      label: 'Sitcom',
      tileType: 'TV',
    });
  });

  it('draws a type with an unknown legacyType from the row\'s old type, else the fallback Drama tint', () => {
    expect(projectTypeDisplay({ typeKey: 'PODCAST', type: 'WEB' }, INDEX, 'en', t).tileType).toBe('WEB');
    expect(projectTypeDisplay({ typeKey: 'PODCAST' }, INDEX, 'en', t).tileType).toBeNull();
  });

  it('falls back to the old type for a key the list does not hold, then to the fallback Drama tint', () => {
    expect(projectTypeDisplay({ typeKey: 'NEWER', type: 'COMMERCIAL' }, INDEX, 'en', t)).toEqual({
      label: 't:projects.types.COMMERCIAL',
      tileType: 'COMMERCIAL',
    });
    expect(projectTypeDisplay({ typeKey: 'NEWER', type: 'HOLOGRAM' }, INDEX, 'en', t)).toEqual({
      label: `t:${PROJECT_TYPE_FALLBACK_COPY}`,
      tileType: null,
    });
  });

  it('reads an old server\'s row (no key) from the old enum', () => {
    expect(projectTypeDisplay({ type: 'MUSIC_VIDEO' }, INDEX, 'en', t)).toEqual({
      label: 't:projects.types.MUSIC_VIDEO',
      tileType: 'MUSIC_VIDEO',
    });
  });

  it('uses the other language when one label is empty', () => {
    const index = buildProjectTypeIndex({
      revision: 1,
      groups: [{ ...LIST.groups[1]!, types: [{ ...LIST.groups[1]!.types[0]!, label: { en: 'Feature', ar: ' ' } }] }],
    });
    expect(projectTypeDisplay({ typeKey: 'FEATURE_FILM' }, index, 'ar', t).label).toBe('Feature');
  });
});

describe('projectTypePickerSections', () => {
  it('lists groups, then types, without archived types or groups', () => {
    const sections = projectTypePickerSections(LIST);
    expect(sections.map((s) => s.slug)).toEqual(['general', 'drama']);
    expect(sections[1]!.types.map((type) => type.key)).toEqual(['FEATURE_FILM', 'PODCAST']);
    expect(pickerShowsGroupTitles(sections)).toBe(true);
  });

  it('keeps the project\'s own archived type where it is', () => {
    expect(projectTypePickerSections(LIST, { keep: 'SITCOM' })[1]!.types.map((x) => x.key)).toEqual([
      'FEATURE_FILM',
      'SITCOM',
      'PODCAST',
    ]);
    const kept = projectTypePickerSections(LIST, { keep: 'OLD_SHOW' });
    expect(kept.map((s) => s.slug)).toEqual(['general', 'drama', 'retired']);
  });

  it('drops every key the server refused', () => {
    const sections = projectTypePickerSections(LIST, {
      keep: 'FEATURE_FILM',
      exclude: new Set(['FEATURE_FILM', 'FILM']),
    });
    expect(sections[0]!.types.map((x) => x.key)).not.toContain('FILM');
    expect(sections[1]!.types.map((x) => x.key)).toEqual(['PODCAST']);
  });

  it('is empty when nothing can be picked', () => {
    const allArchived = { revision: 1, groups: [{ ...LIST.groups[2]! }] };
    expect(projectTypePickerSections(allArchived)).toEqual([]);
  });

  it('needs no group titles for the one-group starting list', () => {
    expect(pickerShowsGroupTitles(projectTypePickerSections(PROJECT_TYPE_TAXONOMY_SEED))).toBe(false);
  });
});

describe('projectTypeFields (create/update body)', () => {
  const feature = { key: 'FEATURE_FILM', legacyType: 'FILM' } as const;
  const podcast = { key: 'PODCAST', legacyType: null };

  it('sends a new server typeKey alone', () => {
    expect(projectTypeFields(feature, 'supported')).toEqual({ typeKey: 'FEATURE_FILM' });
  });

  it('sends an old server (404) type alone', () => {
    expect(projectTypeFields(legacyChoice('TV'), 'unsupported')).toEqual({ type: 'TV' });
    expect(projectTypeFields(feature, 'unsupported')).toEqual({ type: 'FILM' });
  });

  it('sends type alone to a server not heard from yet (the seed\'s keys are the old values)', () => {
    expect(projectTypeFields(legacyChoice('EVENT'), 'unknown')).toEqual({ type: 'EVENT' });
  });

  it('is null for a key with no old value, to a server without the list', () => {
    expect(projectTypeFields(podcast, 'unsupported')).toBeNull();
    expect(projectTypeFields(podcast, 'supported')).toEqual({ typeKey: 'PODCAST' });
  });

  it('leaves an unchanged type out of an edit (an archived type stays editable)', () => {
    const sitcom = { key: 'SITCOM', legacyType: 'TV' } as const;
    expect(projectTypeFields(sitcom, 'supported', sitcom)).toEqual({});
    expect(projectTypeFields(feature, 'supported', sitcom)).toEqual({ typeKey: 'FEATURE_FILM' });
    expect(projectTypeFields(legacyChoice('TV'), 'unsupported', legacyChoice('TV'))).toEqual({});
    expect(projectTypeFields(legacyChoice('WEB'), 'unsupported', legacyChoice('TV'))).toEqual({ type: 'WEB' });
  });

  it('never sends both', () => {
    for (const support of ['supported', 'unsupported', 'unknown'] as const) {
      const body = projectTypeFields(feature, support) ?? {};
      expect('typeKey' in body && 'type' in body).toBe(false);
    }
  });
});

describe('choiceOfProject', () => {
  it('takes a new server\'s key with the list\'s legacyType', () => {
    expect(choiceOfProject({ typeKey: 'FEATURE_FILM', type: 'FILM' }, INDEX, 'supported')).toEqual({
      key: 'FEATURE_FILM',
      legacyType: 'FILM',
    });
  });

  it('names a project with no key by the legacy map, or by its enum on an old server', () => {
    expect(choiceOfProject({ type: 'TV' }, INDEX, 'supported')).toEqual({ key: 'TV', legacyType: 'TV' });
    expect(choiceOfProject({ type: 'TV' }, INDEX, 'unsupported')).toEqual(legacyChoice('TV'));
  });

  it('uses the row\'s key whenever it has one, whatever support says', () => {
    for (const support of ['supported', 'unsupported', 'unknown'] as const) {
      expect(choiceOfProject({ typeKey: 'FEATURE_FILM', type: 'FILM' }, INDEX, support)).toEqual({
        key: 'FEATURE_FILM',
        legacyType: 'FILM',
      });
    }
  });

  it('keeps an unknown key, with the row\'s old type', () => {
    expect(choiceOfProject({ typeKey: 'NEWER', type: 'WEB' }, INDEX, 'supported')).toEqual({
      key: 'NEWER',
      legacyType: 'WEB',
    });
  });
});

describe('choiceAfterRefusal', () => {
  const sitcom = { key: 'SITCOM', legacyType: 'TV' } as const;
  const feature = { key: 'FEATURE_FILM', legacyType: 'FILM' } as const;

  it('drops a refused pick, back to the project\'s own type when that is not refused', () => {
    expect(choiceAfterRefusal(feature, sitcom, new Set(['FEATURE_FILM']))).toBe(sitcom);
    expect(choiceAfterRefusal(feature, null, new Set(['FEATURE_FILM']))).toBeNull();
    expect(choiceAfterRefusal(feature, feature, new Set(['FEATURE_FILM']))).toBeNull();
    expect(choiceAfterRefusal(feature, sitcom, new Set(['FEATURE_FILM', 'SITCOM']))).toBeNull();
  });

  it('keeps a pick that was not refused', () => {
    expect(choiceAfterRefusal(feature, sitcom, new Set(['PODCAST']))).toBe(feature);
    expect(choiceAfterRefusal(null, sitcom, new Set(['PODCAST']))).toBeNull();
  });
});

describe('localizedLabel', () => {
  it('trims, and falls back to the other language when empty', () => {
    expect(localizedLabel({ en: ' Film ', ar: ' فيلم ' }, 'ar')).toBe('فيلم');
    expect(localizedLabel({ en: 'Film', ar: '  ' }, 'ar')).toBe('Film');
  });
});

describe('project-type filters (§3.5)', () => {
  it('toggles one filter at a time, replacing the other two', () => {
    const base = { governorate: 'Cairo' as const, projectType: 'TV' as const };
    const keyed = withProjectTypeFilter(base, { kind: 'key', key: 'FEATURE_FILM' });
    expect(keyed).toEqual({ governorate: 'Cairo', projectTypeKey: 'FEATURE_FILM' });
    const grouped = withProjectTypeFilter(keyed, { kind: 'group', slug: 'drama' });
    expect(grouped).toEqual({ governorate: 'Cairo', projectTypeGroup: 'drama' });
    expect(withProjectTypeFilter(grouped, { kind: 'group', slug: 'drama' })).toEqual({ governorate: 'Cairo' });
    expect(withProjectTypeFilter(base, { kind: 'legacy', type: 'TV' })).toEqual({ governorate: 'Cairo' });
  });

  it('passes the list\'s key or group to a new server, at most one', () => {
    expect(projectTypeFilterForServer({ projectTypeKey: 'FEATURE_FILM', q: 'x' }, 'supported', INDEX)).toEqual({
      projectTypeKey: 'FEATURE_FILM',
      q: 'x',
    });
    expect(
      projectTypeFilterForServer(
        { projectTypeKey: 'FEATURE_FILM', projectTypeGroup: 'drama', projectType: 'TV' },
        'supported',
        INDEX,
      ),
    ).toEqual({ projectTypeKey: 'FEATURE_FILM' });
  });

  it('says a filter to a server not heard from yet the old way, like a save', () => {
    expect(projectTypeFilterForServer({ projectTypeKey: 'TV' }, 'unknown', INDEX)).toEqual({ projectType: 'TV' });
    expect(projectTypeFilterForServer({ projectTypeKey: 'FEATURE_FILM' }, 'unknown', INDEX)).toEqual({
      projectType: 'FILM',
    });
    expect(projectTypeFilterForServer({ projectTypeKey: 'PODCAST' }, 'unknown', INDEX)).toEqual({});
    expect(projectTypeFilterForServer({ projectTypeKey: 'NEWER' }, 'unknown', INDEX)).toEqual({});
    expect(projectTypeFilterForServer({ projectTypeGroup: 'drama', q: 'x' }, 'unknown', INDEX)).toEqual({ q: 'x' });
    expect(projectTypeFilterForServer({ projectType: 'EVENT' }, 'unknown', INDEX)).toEqual({ projectType: 'EVENT' });
  });

  it('signs only the project-type part of a filter set', () => {
    expect(projectTypeFilterSignature({ projectTypeKey: 'TV' })).not.toBe(
      projectTypeFilterSignature({ projectType: 'TV' }),
    );
    expect(projectTypeFilterSignature({ projectTypeKey: 'TV', q: 'a' } as never)).toBe(
      projectTypeFilterSignature({ projectTypeKey: 'TV', q: 'b' } as never),
    );
  });

  it('keeps an old saved search\'s projectType on a new server (it keeps its meaning)', () => {
    expect(projectTypeFilterForServer({ projectType: 'COMMERCIAL' }, 'supported', INDEX)).toEqual({
      projectType: 'COMMERCIAL',
    });
  });

  it('gives an old server the old value: a key by its legacyType, a group dropped', () => {
    expect(projectTypeFilterForServer({ projectTypeKey: 'FEATURE_FILM' }, 'unsupported', INDEX)).toEqual({
      projectType: 'FILM',
    });
    expect(projectTypeFilterForServer({ projectTypeKey: 'SHORT_FILM' }, 'unsupported', new Map())).toEqual({
      projectType: 'SHORT_FILM',
    });
    expect(projectTypeFilterForServer({ projectTypeKey: 'PODCAST', category: 'ACTOR' as const }, 'unsupported', INDEX)).toEqual({
      category: 'ACTOR',
    });
    expect(projectTypeFilterForServer({ projectTypeGroup: 'drama' }, 'unsupported', INDEX)).toEqual({});
    expect(projectTypeFilterForServer({ projectType: 'TV' }, 'unsupported', INDEX)).toEqual({ projectType: 'TV' });
  });

  it('names the applied filter', () => {
    expect(projectTypeFilterLabel({ projectTypeKey: 'SITCOM' }, LIST, INDEX, 'en', t)).toBe('Sitcom');
    expect(projectTypeFilterLabel({ projectTypeGroup: 'drama' }, LIST, INDEX, 'ar', t)).toBe('ع-Drama');
    expect(projectTypeFilterLabel({ projectTypeGroup: 'gone' }, LIST, INDEX, 'en', t)).toBe(
      `t:${PROJECT_TYPE_FALLBACK_COPY}`,
    );
    expect(projectTypeFilterLabel({ projectType: 'TV' }, LIST, INDEX, 'en', t)).toBe('t:projects.types.TV');
    expect(projectTypeFilterLabel({}, LIST, INDEX, 'en', t)).toBeNull();
  });
});
