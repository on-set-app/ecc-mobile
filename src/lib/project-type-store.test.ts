import { ConditionalGetHttpError } from './conditional-get';
import {
  PROJECT_TYPES_RECORD_SHAPE,
  PROJECT_TYPES_STORAGE_KEY,
  buildProjectTypeIndex,
  createProjectTypeStore,
  hasUsableProjectType,
  parseProjectTypes,
  readPersistedProjectTypes,
  type ProjectTypeFetchResult,
  type ProjectTypeStorage,
} from './project-type-store';
import {
  PROJECT_TYPE_TAXONOMY_SEED,
  type ProjectTypeTaxonomyView,
} from '../shared/taxonomy/project-types';

const label = (en: string) => ({ en, ar: en });

// A served revision: a second group, with a new type and an archived one.
const REVISION_3: ProjectTypeTaxonomyView = {
  revision: 3,
  groups: [
    ...PROJECT_TYPE_TAXONOMY_SEED.groups,
    {
      id: 'g2',
      slug: 'drama',
      name: label('Drama'),
      archived: false,
      types: [
        { id: 't1', key: 'FEATURE_FILM', label: label('Feature film'), archived: false, legacyType: 'FILM' },
        { id: 't2', key: 'SITCOM', label: label('Sitcom'), archived: true, legacyType: 'TV' },
      ],
    },
  ],
};
const ETAG_3 = '"project-types-r3"';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const storage: ProjectTypeStorage = {
    getItem: jest.fn(async (key: string) => data.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      data.set(key, value);
    }),
  };
  return { storage, data };
}

const ok = (payload: unknown, etag: string | null = ETAG_3): ProjectTypeFetchResult => ({
  status: 'ok',
  etag,
  payload,
});

describe('parseProjectTypes (tolerant)', () => {
  it('reads a valid view as it is', () => {
    expect(parseProjectTypes(REVISION_3)).toEqual(REVISION_3);
  });

  it('reads an unknown legacyType as null instead of dropping the type', () => {
    const payload = {
      revision: 4,
      groups: [
        {
          id: 'g',
          slug: 'audio',
          name: label('Audio'),
          archived: false,
          types: [{ id: 't', key: 'PODCAST', label: label('Podcast'), archived: false, legacyType: 'AUDIO' }],
        },
      ],
    };
    expect(parseProjectTypes(payload)?.groups[0]!.types[0]!.legacyType).toBeNull();
  });

  it('drops malformed nodes and repeated keys, keeping the rest', () => {
    const payload = {
      revision: 4,
      groups: [
        'not a group',
        {
          ...REVISION_3.groups[1],
          types: [{ key: 'NO_ID' }, ...REVISION_3.groups[1]!.types, REVISION_3.groups[1]!.types[0]],
        },
        { ...REVISION_3.groups[1], id: 'again' },
      ],
    };
    const parsed = parseProjectTypes(payload)!;
    expect(parsed.groups).toHaveLength(1);
    expect(parsed.groups[0]!.types.map((type) => type.key)).toEqual(['FEATURE_FILM', 'SITCOM']);
  });

  it('is null for something that is not a list', () => {
    expect(parseProjectTypes({ groups: [] })).toBeNull();
    expect(parseProjectTypes(null)).toBeNull();
  });
});

describe('buildProjectTypeIndex', () => {
  it('indexes every key with its group, an archived group archiving its types', () => {
    const archivedGroup = {
      ...REVISION_3,
      groups: [REVISION_3.groups[0]!, { ...REVISION_3.groups[1]!, archived: true }],
    };
    const index = buildProjectTypeIndex(archivedGroup);
    expect(index.get('FILM')).toMatchObject({ groupSlug: 'general', archived: false, legacyType: 'FILM' });
    expect(index.get('FEATURE_FILM')).toMatchObject({ groupSlug: 'drama', archived: true });
  });
});

describe('project-type store', () => {
  it('starts on the bundled seed, support not yet known', () => {
    const store = createProjectTypeStore({ storage: memoryStorage().storage, fetchTaxonomy: jest.fn() });
    expect(store.getSnapshot().taxonomy).toBe(PROJECT_TYPE_TAXONOMY_SEED);
    expect(store.getSnapshot().support).toBe('unknown');
    expect(store.getSnapshot().index.get('COMMERCIAL')?.legacyType).toBe('COMMERCIAL');
  });

  it('takes a served list, marks it supported and persists the payload as served', async () => {
    const { storage, data } = memoryStorage();
    const served = { ...REVISION_3, addedLater: { anything: true } };
    const store = createProjectTypeStore({ storage, fetchTaxonomy: async () => ok(served) });
    await store.refresh();
    expect(store.getSnapshot().support).toBe('supported');
    expect(store.getSnapshot().taxonomy).toEqual(REVISION_3);
    // What a newer build needs is still on disk: the payload, not this build's reading.
    expect(JSON.parse(data.get(PROJECT_TYPES_STORAGE_KEY)!)).toEqual({
      shape: PROJECT_TYPES_RECORD_SHAPE,
      etag: ETAG_3,
      payload: served,
    });
  });

  it('marks a 404 unsupported — an old server (§3.7)', async () => {
    const store = createProjectTypeStore({
      storage: memoryStorage().storage,
      fetchTaxonomy: async () => {
        throw new ConditionalGetHttpError(404);
      },
    });
    await store.refresh();
    expect(store.getSnapshot().support).toBe('unsupported');
    expect(store.getSnapshot().taxonomy).toBe(PROJECT_TYPE_TAXONOMY_SEED);
  });

  it('keeps support as it was on any other failure', async () => {
    const onError = jest.fn();
    const store = createProjectTypeStore({
      storage: memoryStorage().storage,
      fetchTaxonomy: async () => {
        throw new ConditionalGetHttpError(503);
      },
      onError,
    });
    await store.refresh();
    expect(store.getSnapshot().support).toBe('unknown');
    expect(onError).toHaveBeenCalled();
  });

  it('hydrates its own record, trusts its ETag, and a 304 keeps it', async () => {
    const { storage } = memoryStorage({
      [PROJECT_TYPES_STORAGE_KEY]: JSON.stringify({
        shape: PROJECT_TYPES_RECORD_SHAPE,
        etag: ETAG_3,
        payload: REVISION_3,
      }),
    });
    const fetchTaxonomy = jest.fn(async (): Promise<ProjectTypeFetchResult> => ({ status: 'not-modified' }));
    const store = createProjectTypeStore({ storage, fetchTaxonomy });
    await store.hydrate();
    expect(store.getSnapshot().taxonomy).toEqual(REVISION_3);
    expect(store.getSnapshot().support).toBe('supported');
    await store.refresh();
    expect(fetchTaxonomy).toHaveBeenCalledWith(ETAG_3);
    expect(store.getSnapshot().taxonomy).toEqual(REVISION_3);
  });

  it('shows a record of another shape, but never revalidates its ETag', async () => {
    // Another build's format: its parsed copy (which may have dropped what
    // this build reads) with an ETag. A 304 on that ETag would keep the
    // reduced copy for good, so the first refresh asks for a full 200.
    const { storage, data } = memoryStorage({
      [PROJECT_TYPES_STORAGE_KEY]: JSON.stringify({ etag: ETAG_3, taxonomy: REVISION_3 }),
    });
    const fetchTaxonomy = jest.fn(async () => ok(REVISION_3));
    const store = createProjectTypeStore({ storage, fetchTaxonomy });
    await store.hydrate();
    expect(store.getSnapshot().taxonomy).toEqual(REVISION_3);
    await store.refresh();
    expect(fetchTaxonomy).toHaveBeenCalledWith(null);
    expect(JSON.parse(data.get(PROJECT_TYPES_STORAGE_KEY)!).shape).toBe(PROJECT_TYPES_RECORD_SHAPE);
  });

  it('treats a list with no type to pick as invalid: reported, not applied, not saved', async () => {
    const { storage, data } = memoryStorage();
    const onError = jest.fn();
    const allArchived = {
      revision: 9,
      groups: [{ ...REVISION_3.groups[1]!, types: [REVISION_3.groups[1]!.types[1]!] }],
    };
    for (const payload of [{ revision: 9, groups: [] }, allArchived]) {
      const store = createProjectTypeStore({ storage, fetchTaxonomy: async () => ok(payload), onError });
      await store.refresh();
      expect(store.getSnapshot().taxonomy).toBe(PROJECT_TYPE_TAXONOMY_SEED);
    }
    expect(onError).toHaveBeenCalledTimes(2);
    expect(data.has(PROJECT_TYPES_STORAGE_KEY)).toBe(false);
    expect(hasUsableProjectType(PROJECT_TYPE_TAXONOMY_SEED)).toBe(true);
    expect(
      readPersistedProjectTypes(JSON.stringify({ shape: PROJECT_TYPES_RECORD_SHAPE, etag: 'x', payload: allArchived })),
    ).toBeNull();
  });

  it('ignores an unreadable record and stays on the seed', () => {
    expect(readPersistedProjectTypes('{not json')).toBeNull();
    expect(readPersistedProjectTypes(JSON.stringify({ shape: 1, etag: 'x', payload: 'nope' }))).toBeNull();
    expect(readPersistedProjectTypes(null)).toBeNull();
  });

  it('never goes back to a lower revision, but knows the server has the list and counts the check', async () => {
    const { storage } = memoryStorage({
      [PROJECT_TYPES_STORAGE_KEY]: JSON.stringify({
        shape: PROJECT_TYPES_RECORD_SHAPE,
        etag: ETAG_3,
        payload: REVISION_3,
      }),
    });
    const fetchTaxonomy = jest.fn(async () =>
      ok({ ...PROJECT_TYPE_TAXONOMY_SEED, revision: 2 }, '"project-types-r2"'),
    );
    const store = createProjectTypeStore({
      storage,
      fetchTaxonomy,
      onError: jest.fn(),
    });
    await store.refresh();
    expect(store.getSnapshot().taxonomy).toEqual(REVISION_3);
    expect(store.getSnapshot().support).toBe('supported');
    await store.refreshIfStale();
    expect(fetchTaxonomy).toHaveBeenCalledTimes(1);
  });

  it('a 404 overrides a copy persisted from an earlier server', async () => {
    const { storage } = memoryStorage({
      [PROJECT_TYPES_STORAGE_KEY]: JSON.stringify({
        shape: PROJECT_TYPES_RECORD_SHAPE,
        etag: ETAG_3,
        payload: REVISION_3,
      }),
    });
    const store = createProjectTypeStore({
      storage,
      fetchTaxonomy: async () => {
        throw new ConditionalGetHttpError(404);
      },
    });
    await store.refresh();
    expect(store.getSnapshot().support).toBe('unsupported');
  });

  it('re-checks only when the last check is older than the max age', async () => {
    let clock = 0;
    const fetchTaxonomy = jest.fn(async () => ok(REVISION_3));
    const store = createProjectTypeStore({
      storage: memoryStorage().storage,
      fetchTaxonomy,
      now: () => clock,
    });
    await store.refreshIfStale(1000);
    clock = 500;
    await store.refreshIfStale(1000);
    expect(fetchTaxonomy).toHaveBeenCalledTimes(1);
    clock = 2000;
    await store.refreshIfStale(1000);
    expect(fetchTaxonomy).toHaveBeenCalledTimes(2);
  });
});
