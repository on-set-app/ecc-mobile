import {
  createSkillTaxonomyStore,
  InvalidSkillTaxonomyPayloadError,
  SKILL_TAXONOMY_MAX_AGE_MS,
  SKILL_TAXONOMY_STORAGE_KEY,
  type SkillTaxonomyFetchResult,
  type SkillTaxonomyStorage,
} from './skill-taxonomy-store';
import {
  SKILL_TAXONOMY_SEED,
  skillLabelFromIndex,
  type SkillTaxonomyView,
} from '../shared/taxonomy/skill-taxonomy';

// A served revision: swimming relabelled, a new skill added to the music group.
const REVISION_7: SkillTaxonomyView = {
  revision: 7,
  groups: SKILL_TAXONOMY_SEED.groups.map((group) => ({
    ...group,
    sections: group.sections.map((section) => ({
      ...section,
      skills: [
        ...section.skills.map((skill) =>
          skill.value === 'سباحة' ? { ...skill, label: { ar: 'عوم', en: 'Swim' } } : skill,
        ),
        ...(group.slug === 'music' && section === group.sections[0]
          ? [
              {
                id: 'sk_new_1',
                value: 'مزمار',
                label: { ar: 'مزمار', en: 'Mizmar' },
                warn: false,
                hideForKids: false,
                archived: false,
              },
            ]
          : []),
      ],
    })),
  })),
};
const ETAG_7 = '"skills-r7"';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const storage: SkillTaxonomyStorage & { writes: number } = {
    writes: 0,
    getItem: jest.fn(async (key: string) => data.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      storage.writes += 1;
      data.set(key, value);
    }),
  };
  return { storage, data };
}

const persistedRecord = (taxonomy: SkillTaxonomyView, etag: string | null) =>
  JSON.stringify({ etag, taxonomy });

const ok = (taxonomy: unknown, etag: string | null = ETAG_7): SkillTaxonomyFetchResult => ({
  status: 'ok',
  etag,
  payload: taxonomy,
});
const NOT_MODIFIED: SkillTaxonomyFetchResult = { status: 'not-modified' };

function setup(options: {
  persisted?: string;
  fetch?: jest.Mock<Promise<SkillTaxonomyFetchResult>, [string | null]>;
  clock?: { t: number };
} = {}) {
  const { storage, data } = memoryStorage(
    options.persisted !== undefined ? { [SKILL_TAXONOMY_STORAGE_KEY]: options.persisted } : {},
  );
  const fetchTaxonomy =
    options.fetch ?? jest.fn<Promise<SkillTaxonomyFetchResult>, [string | null]>(async () => ok(REVISION_7));
  const clock = options.clock ?? { t: 1_000 };
  const onError = jest.fn();
  const store = createSkillTaxonomyStore({ storage, fetchTaxonomy, now: () => clock.t, onError });
  return { store, storage, data, fetchTaxonomy, clock, onError };
}

describe('skill taxonomy store — fallback order', () => {
  it('starts on the bundled seed before anything is read', () => {
    const { store } = setup();
    expect(store.getSnapshot().taxonomy).toBe(SKILL_TAXONOMY_SEED);
    expect(store.getSnapshot().index.get('سباحة')?.label.en).toBe('Swimming');
  });

  it('swaps in the persisted copy on hydrate', async () => {
    const { store } = setup({ persisted: persistedRecord(REVISION_7, ETAG_7) });
    await store.hydrate();
    expect(store.getSnapshot().taxonomy.revision).toBe(7);
    expect(skillLabelFromIndex(store.getSnapshot().index, 'سباحة', 'en')).toBe('Swim');
  });

  it('keeps the seed when the persisted copy is corrupt or the wrong shape', async () => {
    for (const persisted of ['{not json', JSON.stringify({ etag: null, taxonomy: { revision: -1 } })]) {
      const { store } = setup({ persisted });
      await store.hydrate();
      expect(store.getSnapshot().taxonomy).toBe(SKILL_TAXONOMY_SEED);
    }
  });

  it('keeps the seed when storage throws, and reports it', async () => {
    const { store, storage, onError } = setup();
    (storage.getItem as jest.Mock).mockRejectedValueOnce(new Error('disk'));
    await store.hydrate();
    expect(store.getSnapshot().taxonomy).toBe(SKILL_TAXONOMY_SEED);
    expect(onError).toHaveBeenCalled();
  });

  it('reads storage once however often hydrate is called', async () => {
    const { store, storage } = setup();
    await Promise.all([store.hydrate(), store.hydrate()]);
    await store.hydrate();
    expect(storage.getItem).toHaveBeenCalledTimes(1);
  });
});

describe('skill taxonomy store — refresh', () => {
  it('applies a served copy, notifies subscribers and persists it with its ETag', async () => {
    const { store, data, fetchTaxonomy } = setup();
    const listener = jest.fn();
    store.subscribe(listener);
    await store.refresh();
    // The seed has no ETag: nothing to revalidate against.
    expect(fetchTaxonomy).toHaveBeenCalledWith(null);
    expect(store.getSnapshot().taxonomy.revision).toBe(7);
    expect(store.getSnapshot().index.get('مزمار')?.groupSlug).toBe('music');
    expect(listener).toHaveBeenCalled();
    expect(JSON.parse(data.get(SKILL_TAXONOMY_STORAGE_KEY)!)).toEqual({
      etag: ETAG_7,
      taxonomy: REVISION_7,
    });
  });

  it('revalidates with the persisted ETag and keeps the copy on 304', async () => {
    const fetch = jest.fn<Promise<SkillTaxonomyFetchResult>, [string | null]>(async () => NOT_MODIFIED);
    const { store, storage } = setup({ persisted: persistedRecord(REVISION_7, ETAG_7), fetch });
    await store.hydrate();
    const before = store.getSnapshot();
    const listener = jest.fn();
    store.subscribe(listener);
    await store.refresh();
    expect(fetch).toHaveBeenCalledWith(ETAG_7);
    expect(store.getSnapshot()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
    expect(storage.writes).toBe(0);
  });

  it('waits for hydration, so the persisted ETag is sent even when refresh is called first', async () => {
    const fetch = jest.fn<Promise<SkillTaxonomyFetchResult>, [string | null]>(async () => NOT_MODIFIED);
    const { store } = setup({ persisted: persistedRecord(REVISION_7, ETAG_7), fetch });
    await store.refresh();
    expect(fetch).toHaveBeenCalledWith(ETAG_7);
    expect(store.getSnapshot().taxonomy.revision).toBe(7);
  });

  it('ignores a payload that is not a taxonomy view', async () => {
    const fetch = jest.fn<Promise<SkillTaxonomyFetchResult>, [string | null]>(async () =>
      ok({ revision: 8, groups: [{ id: 'g', slug: 'x' }] }),
    );
    const { store, storage, onError } = setup({ fetch });
    await store.refresh();
    expect(store.getSnapshot().taxonomy).toBe(SKILL_TAXONOMY_SEED);
    expect(storage.writes).toBe(0);
    expect(onError).toHaveBeenCalledWith(expect.any(InvalidSkillTaxonomyPayloadError));
  });

  it('keeps the current copy silently when the request fails', async () => {
    const fetch = jest.fn<Promise<SkillTaxonomyFetchResult>, [string | null]>(async () => {
      throw new Error('offline');
    });
    const { store, onError } = setup({ persisted: persistedRecord(REVISION_7, ETAG_7), fetch });
    await expect(store.refresh()).resolves.toBeUndefined();
    expect(store.getSnapshot().taxonomy.revision).toBe(7);
    expect(onError).toHaveBeenCalled();
  });

  it('keeps the served copy in memory when persisting it fails', async () => {
    const { store, storage, onError } = setup();
    (storage.setItem as jest.Mock).mockRejectedValueOnce(new Error('disk full'));
    await store.refresh();
    expect(store.getSnapshot().taxonomy.revision).toBe(7);
    expect(onError).toHaveBeenCalled();
  });

  it('derives the ETag from the revision when the response carries none', async () => {
    const fetch = jest
      .fn<Promise<SkillTaxonomyFetchResult>, [string | null]>()
      .mockResolvedValueOnce(ok(REVISION_7, null))
      .mockResolvedValueOnce(NOT_MODIFIED);
    const { store } = setup({ fetch });
    await store.refresh();
    await store.refresh();
    expect(fetch).toHaveBeenLastCalledWith(ETAG_7);
  });

  it('coalesces concurrent refreshes into one request', async () => {
    const { store, fetchTaxonomy } = setup();
    await Promise.all([store.refresh(), store.refresh(), store.refreshIfStale()]);
    expect(fetchTaxonomy).toHaveBeenCalledTimes(1);
  });
});

describe('skill taxonomy store — refreshIfStale', () => {
  it('skips the network while the last check is fresh, and re-checks once it is old', async () => {
    const clock = { t: 1_000 };
    const fetch = jest.fn<Promise<SkillTaxonomyFetchResult>, [string | null]>(async () => NOT_MODIFIED);
    const { store } = setup({ fetch, clock });
    await store.refreshIfStale();
    expect(fetch).toHaveBeenCalledTimes(1);

    clock.t += SKILL_TAXONOMY_MAX_AGE_MS - 1;
    await store.refreshIfStale();
    expect(fetch).toHaveBeenCalledTimes(1);

    clock.t += 1;
    await store.refreshIfStale();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('tries again on the next screen when the last attempt failed', async () => {
    const fetch = jest
      .fn<Promise<SkillTaxonomyFetchResult>, [string | null]>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(ok(REVISION_7));
    const { store } = setup({ fetch });
    await store.refreshIfStale();
    await store.refreshIfStale();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(store.getSnapshot().taxonomy.revision).toBe(7);
  });
});
