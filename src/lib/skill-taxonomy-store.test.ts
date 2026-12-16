import {
  createSkillTaxonomyStore,
  InvalidSkillTaxonomyPayloadError,
  LEGACY_SKILL_TAXONOMY_STORAGE_KEY,
  SKILL_TAXONOMY_MAX_AGE_MS,
  SKILL_TAXONOMY_STORAGE_KEY,
  StaleSkillTaxonomyRevisionError,
  type SkillTaxonomyFetchResult,
  type SkillTaxonomyStorage,
} from './skill-taxonomy-store';
import { ConditionalGetTimeoutError } from './conditional-get';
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
    const { store, storage } = setup({ persisted: persistedRecord(REVISION_7, ETAG_7) });
    await Promise.all([store.hydrate(), store.hydrate()]);
    await store.hydrate();
    expect(storage.getItem).toHaveBeenCalledTimes(1);
  });

  it('with no v2 copy, looks for an older build’s v1 copy once', async () => {
    const { store, storage } = setup();
    await Promise.all([store.hydrate(), store.hydrate()]);
    await store.hydrate();
    expect(storage.getItem).toHaveBeenCalledTimes(2);
    expect(storage.getItem).toHaveBeenNthCalledWith(1, SKILL_TAXONOMY_STORAGE_KEY);
    expect(storage.getItem).toHaveBeenNthCalledWith(2, LEGACY_SKILL_TAXONOMY_STORAGE_KEY);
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

  it('lets go of a timed-out request, so the next refresh asks again', async () => {
    const fetch = jest
      .fn<Promise<SkillTaxonomyFetchResult>, [string | null]>()
      .mockRejectedValueOnce(new ConditionalGetTimeoutError(15_000))
      .mockResolvedValueOnce(ok(REVISION_7));
    const { store, onError } = setup({ fetch });
    await store.refresh();
    expect(onError).toHaveBeenCalledWith(expect.any(ConditionalGetTimeoutError));
    await store.refresh();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(store.getSnapshot().taxonomy.revision).toBe(7);
  });

  it('coalesces concurrent refreshes into one request', async () => {
    const { store, fetchTaxonomy } = setup();
    await Promise.all([store.refresh(), store.refresh(), store.refreshIfStale()]);
    expect(fetchTaxonomy).toHaveBeenCalledTimes(1);
  });
});

describe('skill taxonomy store — a newer server', () => {
  /** REVISION_7 as a future backend might serve it, with values this build never heard of. */
  function future(): Record<string, unknown> {
    const json = JSON.parse(JSON.stringify({ ...REVISION_7, revision: 8 }));
    const sport = json.groups.find((g: { slug: string }) => g.slug === 'sport');
    sport.sections[0].levels = 'BELT'; // a new level scale
    sport.audience = 'TEENS'; // a new audience
    sport.icon = 'figure.skateboarding'; // a new icon
    return json;
  }

  it('reads unknown level scales as none and unknown audiences as ALL instead of rejecting', async () => {
    const fetch = jest.fn<Promise<SkillTaxonomyFetchResult>, [string | null]>(async () =>
      ok(future(), '"skills-r8"'),
    );
    const { store, onError, data } = setup({ fetch });
    await store.refresh();
    const sport = store.getSnapshot().taxonomy.groups.find((g) => g.slug === 'sport')!;
    expect(store.getSnapshot().taxonomy.revision).toBe(8);
    expect(sport.sections[0].levels).toBeNull();
    expect(sport.sections[1].levels).toBe('PRO');
    expect(sport.audience).toBe('ALL');
    expect(sport.icon).toBe('figure.skateboarding');
    expect(store.getSnapshot().index.get('جري')?.levels).toBeNull();
    expect(onError).not.toHaveBeenCalled();
    // …and the degraded copy is what is persisted and read back.
    expect(JSON.parse(data.get(SKILL_TAXONOMY_STORAGE_KEY)!).taxonomy.groups[3].audience).toBe('ALL');
  });

  it('still rejects a payload that breaks the contract elsewhere', async () => {
    const broken = future();
    (broken.groups as { name: unknown }[])[0].name = 'Performance';
    const fetch = jest.fn<Promise<SkillTaxonomyFetchResult>, [string | null]>(async () => ok(broken));
    const { store, onError } = setup({ fetch });
    await store.refresh();
    expect(store.getSnapshot().taxonomy).toBe(SKILL_TAXONOMY_SEED);
    expect(onError).toHaveBeenCalledWith(expect.any(InvalidSkillTaxonomyPayloadError));
  });
});

describe('skill taxonomy store — set-3 skills (12 groups, four scales)', () => {
  const fetchOnce = (payload: unknown) =>
    jest.fn<Promise<SkillTaxonomyFetchResult>, [string | null]>(async () => ok(payload, '"skills-r20"'));

  /** A set-3 payload: 12 groups, BACKGROUND/LICENCE sections, labels as data. */
  function set3(): Record<string, unknown> {
    const groups = Array.from({ length: 12 }, (_, i) => ({
      id: `g${i}`,
      slug: `group-${i}`,
      icon: i === 11 ? 'figure.skateboarding' : 'star', // the last icon is unknown here
      name: { ar: `مجموعة ${i}`, en: `Group ${i}` },
      audience: i === 1 ? 'ADULTS' : 'ALL',
      archived: false,
      sections: [
        {
          id: `s${i}`,
          title: null,
          levels: i === 0 ? 'LICENCE' : i === 1 ? 'BACKGROUND' : null,
          skills: [
            {
              id: `k${i}`,
              value: i === 0 ? 'سيارة مانيوال' : i === 1 ? 'نجارة' : `مهارة ${i}`,
              label: { ar: `مهارة ${i}`, en: `Skill ${i}` },
              warn: false,
              hideForKids: false,
              archived: i === 2,
            },
          ],
        },
      ],
    }));
    return {
      revision: 20,
      groups,
      levelScales: [
        { key: 'LANG', levels: [{ value: 'مبتدئ', label: { ar: 'مبتدئ', en: 'Beginner' } }] },
        { key: 'LICENCE', levels: [{ value: 'بتعلم', label: { ar: 'بتعلم', en: 'Learning' } }] },
        { key: 'BELT', levels: [{ value: 'أسود', label: { ar: 'أسود', en: 'Black' } }] },
        { key: 'PRO', levels: 'oops' },
      ],
    };
  }

  it('reads 12 groups, the new scales and the server level labels', async () => {
    const { store, onError } = setup({ fetch: fetchOnce(set3()) });
    await store.refresh();
    const { taxonomy, index, levels } = store.getSnapshot();
    expect(onError).not.toHaveBeenCalled();
    expect(taxonomy.groups).toHaveLength(12);
    expect(index.get('سيارة مانيوال')?.levels).toBe('LICENCE');
    expect(index.get('نجارة')?.levels).toBe('BACKGROUND');
    expect(index.get('مهارة 2')?.archived).toBe(true);
    // An unknown icon is kept (the header leaves its slot empty).
    expect(taxonomy.groups[11].icon).toBe('figure.skateboarding');
    // Unknown scale and malformed entries are dropped from levelScales.
    expect(taxonomy.levelScales?.map((scale) => scale.key)).toEqual(['LANG', 'LICENCE']);
    expect(levels.LICENCE).toEqual([{ value: 'بتعلم', label: { ar: 'بتعلم', en: 'Learning' } }]);
    // PRO and BACKGROUND were not usable: bundled ladders.
    expect(levels.PRO.map((level) => level.value)).toEqual(['هوبي', 'متقدم', 'احترافي']);
    expect(levels.BACKGROUND.map((level) => level.label.en)).toEqual([
      'Familiar',
      'Worked in it',
      'Qualified',
    ]);
  });

  it('ignores a malformed levelScales list instead of the whole payload', async () => {
    const payload = { ...set3(), levelScales: 'nope' };
    const { store, onError } = setup({ fetch: fetchOnce(payload) });
    await store.refresh();
    expect(onError).not.toHaveBeenCalled();
    expect(store.getSnapshot().taxonomy.revision).toBe(20);
    expect(store.getSnapshot().taxonomy.levelScales).toBeUndefined();
    expect(store.getSnapshot().levels.LICENCE.map((level) => level.label.en)).toEqual([
      'Learner',
      'Licensed',
      'Professional',
    ]);
  });

  it('works with an old server that sends no levelScales (bundled labels)', async () => {
    const old = JSON.parse(JSON.stringify(REVISION_7));
    delete old.levelScales;
    const { store, onError } = setup({ fetch: fetchOnce(old) });
    await store.refresh();
    expect(onError).not.toHaveBeenCalled();
    expect(store.getSnapshot().taxonomy.levelScales).toBeUndefined();
    expect(store.getSnapshot().levels.LANG.map((level) => level.label.en)).toEqual([
      'Beginner',
      'Intermediate',
      'Fluent',
    ]);
  });

  it('drops an empty level value, so that scale falls back to the bundled ladder', async () => {
    const payload = {
      ...set3(),
      levelScales: [
        { key: 'LICENCE', levels: [{ value: '  ', label: { ar: 'فاضي', en: 'Empty' } }] },
      ],
    };
    const { store, onError } = setup({ fetch: fetchOnce(payload) });
    await store.refresh();
    expect(onError).not.toHaveBeenCalled();
    expect(store.getSnapshot().taxonomy.levelScales).toEqual([]);
    expect(store.getSnapshot().levels.LICENCE.map((level) => level.value)).toEqual([
      'بتعلم',
      'معايا رخصة',
      'محترف',
    ]);
  });

  it("refetches in full over an older build's degraded copy instead of keeping it on a 304", async () => {
    // What a pre-set-3 build saved under v1: scales degraded, no levelScales.
    const degraded = JSON.parse(JSON.stringify(set3()));
    delete degraded.levelScales;
    degraded.groups[0].sections[0].levels = null;
    degraded.groups[1].sections[0].levels = null;
    const OLD_ETAG = '"skills-r20"';
    const fetch = jest.fn<Promise<SkillTaxonomyFetchResult>, [string | null]>(async (etag) =>
      etag === OLD_ETAG ? NOT_MODIFIED : ok(set3(), OLD_ETAG),
    );
    const { storage, data, onError } = setup({ fetch });
    const store = createSkillTaxonomyStore({
      storage,
      fetchTaxonomy: fetch,
      onError,
    });
    data.set(LEGACY_SKILL_TAXONOMY_STORAGE_KEY, persistedRecord(degraded, OLD_ETAG));

    await store.hydrate();
    // Shown offline meanwhile.
    expect(store.getSnapshot().taxonomy.revision).toBe(20);
    expect(store.getSnapshot().index.get('سيارة مانيوال')?.levels).toBeNull();

    await store.refresh();
    expect(fetch).toHaveBeenCalledWith(null);
    expect(store.getSnapshot().index.get('سيارة مانيوال')?.levels).toBe('LICENCE');
    expect(store.getSnapshot().index.get('نجارة')?.levels).toBe('BACKGROUND');
    expect(store.getSnapshot().taxonomy.levelScales).toBeDefined();
    // The full copy goes to v2 with its ETag; v1 is never written.
    expect(JSON.parse(data.get(SKILL_TAXONOMY_STORAGE_KEY)!).etag).toBe(OLD_ETAG);
    expect(JSON.parse(data.get(LEGACY_SKILL_TAXONOMY_STORAGE_KEY)!).taxonomy.levelScales).toBeUndefined();
    await store.refresh();
    expect(fetch).toHaveBeenLastCalledWith(OLD_ETAG);
  });

  it('prefers the v2 copy over a v1 copy', async () => {
    const { store, data } = setup({ persisted: persistedRecord(REVISION_7, ETAG_7) });
    data.set(LEGACY_SKILL_TAXONOMY_STORAGE_KEY, persistedRecord({ ...REVISION_7, revision: 3 }, '"skills-r3"'));
    await store.hydrate();
    expect(store.getSnapshot().taxonomy.revision).toBe(7);
    await store.refresh();
    expect(store.getSnapshot().taxonomy.revision).toBe(7);
  });

  it('persists the set-3 copy and reads it back on the next start', async () => {
    const first = setup({ fetch: fetchOnce(set3()) });
    await first.store.refresh();
    const persisted = first.data.get(SKILL_TAXONOMY_STORAGE_KEY)!;
    const second = setup({
      persisted,
      fetch: jest.fn<Promise<SkillTaxonomyFetchResult>, [string | null]>(async () => NOT_MODIFIED),
    });
    await second.store.hydrate();
    expect(second.store.getSnapshot().taxonomy.revision).toBe(20);
    expect(second.store.getSnapshot().levels.LICENCE[0].label.en).toBe('Learning');
  });
});

describe('skill taxonomy store — never goes backwards', () => {
  it('ignores and does not persist a copy older than the one held', async () => {
    const older = { ...REVISION_7, revision: 6 };
    const fetch = jest.fn<Promise<SkillTaxonomyFetchResult>, [string | null]>(async () =>
      ok(older, '"skills-r6"'),
    );
    const { store, storage, onError } = setup({ persisted: persistedRecord(REVISION_7, ETAG_7), fetch });
    await store.hydrate();
    const before = store.getSnapshot();
    await store.refresh();
    expect(store.getSnapshot()).toBe(before);
    expect(storage.writes).toBe(0);
    expect(onError).toHaveBeenCalledWith(expect.any(StaleSkillTaxonomyRevisionError));
    // The held ETag is still the one revalidated with next time.
    await store.refresh();
    expect(fetch).toHaveBeenLastCalledWith(ETAG_7);
  });

  it('does not count an older copy as a fresh check', async () => {
    const fetch = jest
      .fn<Promise<SkillTaxonomyFetchResult>, [string | null]>()
      .mockResolvedValueOnce(ok({ ...REVISION_7, revision: 6 }))
      .mockResolvedValueOnce(NOT_MODIFIED);
    const { store } = setup({ persisted: persistedRecord(REVISION_7, ETAG_7), fetch });
    await store.refreshIfStale();
    await store.refreshIfStale();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('accepts the same revision (an ETag change) and any newer one', async () => {
    const fetch = jest
      .fn<Promise<SkillTaxonomyFetchResult>, [string | null]>()
      .mockResolvedValueOnce(ok(REVISION_7, 'W/"skills-r7"'))
      .mockResolvedValueOnce(ok({ ...REVISION_7, revision: 9 }, '"skills-r9"'))
      .mockResolvedValueOnce(NOT_MODIFIED);
    const { store } = setup({ persisted: persistedRecord(REVISION_7, ETAG_7), fetch });
    await store.refresh();
    await store.refresh();
    expect(store.getSnapshot().taxonomy.revision).toBe(9);
    expect(fetch).toHaveBeenNthCalledWith(2, 'W/"skills-r7"');
    await store.refresh();
    expect(fetch).toHaveBeenLastCalledWith('"skills-r9"');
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
