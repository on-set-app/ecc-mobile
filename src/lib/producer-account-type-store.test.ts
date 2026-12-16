import { ConditionalGetHttpError, ConditionalGetTimeoutError } from './conditional-get';
import {
  PRODUCER_ACCOUNT_TYPES_STORAGE_KEY,
  createProducerAccountTypeStore,
  parseProducerAccountTypes,
  type ProducerAccountTypeFetchResult,
  type ProducerAccountTypeStorage,
} from './producer-account-type-store';
import {
  PRODUCER_ACCOUNT_TYPE_TAXONOMY_SEED,
  type ProducerAccountTypeTaxonomyView,
} from '../shared/taxonomy/producer-account-types';

const label = (en: string) => ({ en, ar: en });

// A served revision: Agency gained a second type.
const REVISION_3: ProducerAccountTypeTaxonomyView = {
  revision: 3,
  groups: PRODUCER_ACCOUNT_TYPE_TAXONOMY_SEED.groups.map((g) =>
    g.group === 'AGENCY'
      ? { ...g, types: [...g.types, { id: 't9', key: 'CASTING_AGENCY', label: label('Casting'), archived: false }] }
      : g,
  ),
};
const ETAG_3 = '"producer-account-types-r3"';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const storage: ProducerAccountTypeStorage = {
    getItem: jest.fn(async (key: string) => data.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      data.set(key, value);
    }),
  };
  return { storage, data };
}

const ok = (payload: unknown, etag: string | null = ETAG_3): ProducerAccountTypeFetchResult => ({
  status: 'ok',
  etag,
  payload,
});

describe('producer account-type store', () => {
  it('starts on the bundled seed, support not yet known', () => {
    const store = createProducerAccountTypeStore({
      storage: memoryStorage().storage,
      fetchTaxonomy: jest.fn(),
    });
    expect(store.getSnapshot()).toEqual({ taxonomy: PRODUCER_ACCOUNT_TYPE_TAXONOMY_SEED, support: 'unknown' });
  });

  it('takes a served list, remembers it is supported and persists it with its ETag', async () => {
    const { storage, data } = memoryStorage();
    const store = createProducerAccountTypeStore({ storage, fetchTaxonomy: async () => ok(REVISION_3) });
    await store.refresh();
    expect(store.getSnapshot().support).toBe('supported');
    expect(store.getSnapshot().taxonomy).toEqual(REVISION_3);
    expect(JSON.parse(data.get(PRODUCER_ACCOUNT_TYPES_STORAGE_KEY)!)).toEqual({ etag: ETAG_3, taxonomy: REVISION_3 });
  });

  it('marks a 404 unsupported — an old server: the set-2 wizard (§5.4)', async () => {
    const store = createProducerAccountTypeStore({
      storage: memoryStorage().storage,
      fetchTaxonomy: async () => {
        throw new ConditionalGetHttpError(404);
      },
    });
    await store.refresh();
    expect(store.getSnapshot().support).toBe('unsupported');
    expect(store.getSnapshot().taxonomy).toBe(PRODUCER_ACCOUNT_TYPE_TAXONOMY_SEED);
  });

  it('a 404 overrides a copy persisted from an earlier server', async () => {
    const { storage } = memoryStorage({
      [PRODUCER_ACCOUNT_TYPES_STORAGE_KEY]: JSON.stringify({ etag: ETAG_3, taxonomy: REVISION_3 }),
    });
    const store = createProducerAccountTypeStore({
      storage,
      fetchTaxonomy: async () => {
        throw new ConditionalGetHttpError(404);
      },
    });
    await store.hydrate();
    expect(store.getSnapshot().support).toBe('supported');
    await store.refresh();
    expect(store.getSnapshot().support).toBe('unsupported');
  });

  it('keeps support unknown and the copy as it is on any other failure', async () => {
    const onError = jest.fn();
    const store = createProducerAccountTypeStore({
      storage: memoryStorage().storage,
      fetchTaxonomy: async () => {
        throw new ConditionalGetTimeoutError(15_000);
      },
      onError,
    });
    await store.refresh();
    expect(store.getSnapshot().support).toBe('unknown');
    expect(onError).toHaveBeenCalled();
  });

  it('revalidates with the persisted ETag; a 304 keeps the copy and confirms support', async () => {
    const { storage } = memoryStorage({
      [PRODUCER_ACCOUNT_TYPES_STORAGE_KEY]: JSON.stringify({ etag: ETAG_3, taxonomy: REVISION_3 }),
    });
    const fetchTaxonomy = jest.fn(async (): Promise<ProducerAccountTypeFetchResult> => ({ status: 'not-modified' }));
    const store = createProducerAccountTypeStore({ storage, fetchTaxonomy });
    await store.refresh();
    expect(fetchTaxonomy).toHaveBeenCalledWith(ETAG_3);
    expect(store.getSnapshot()).toEqual({ taxonomy: REVISION_3, support: 'supported' });
  });

  it('never goes back to a lower revision', async () => {
    const { storage } = memoryStorage({
      [PRODUCER_ACCOUNT_TYPES_STORAGE_KEY]: JSON.stringify({ etag: ETAG_3, taxonomy: REVISION_3 }),
    });
    const store = createProducerAccountTypeStore({
      storage,
      fetchTaxonomy: async () => ok({ ...PRODUCER_ACCOUNT_TYPE_TAXONOMY_SEED, revision: 2 }, '"producer-account-types-r2"'),
      onError: jest.fn(),
    });
    await store.refresh();
    expect(store.getSnapshot().taxonomy).toEqual(REVISION_3);
  });

  it('ignores a payload that is not a list', async () => {
    const store = createProducerAccountTypeStore({
      storage: memoryStorage().storage,
      fetchTaxonomy: async () => ok({ nope: true }),
      onError: jest.fn(),
    });
    await store.refresh();
    expect(store.getSnapshot()).toEqual({ taxonomy: PRODUCER_ACCOUNT_TYPE_TAXONOMY_SEED, support: 'unknown' });
  });

  it('refreshIfStale skips a fresh copy', async () => {
    let now = 1_000;
    const fetchTaxonomy = jest.fn(async () => ok(REVISION_3));
    const store = createProducerAccountTypeStore({ storage: memoryStorage().storage, fetchTaxonomy, now: () => now });
    await store.refreshIfStale();
    now += 1_000;
    await store.refreshIfStale();
    expect(fetchTaxonomy).toHaveBeenCalledTimes(1);
  });
});

describe('parseProducerAccountTypes (tolerant)', () => {
  it('drops an unknown group and a malformed type, derives an unknown entityType', () => {
    const parsed = parseProducerAccountTypes({
      revision: 5,
      groups: [
        { group: 'MYSTERY', name: label('?'), entityType: 'COMPANY', types: [] },
        {
          group: 'INDEPENDENT',
          name: label('Independent'),
          entityType: 'COLLECTIVE',
          types: [{ id: 'x', key: 'PRODUCER', label: label('Producer'), archived: false }, { key: 42 }],
        },
      ],
    });
    expect(parsed?.revision).toBe(5);
    const independent = parsed?.groups.find((g) => g.group === 'INDEPENDENT');
    expect(independent?.entityType).toBe('INDIVIDUAL');
    expect(independent?.types.map((t) => t.key)).toEqual(['PRODUCER']);
    expect(parsed?.groups.some((g) => (g.group as string) === 'MYSTERY')).toBe(false);
  });

  it('fills a missing group in with no types, so all four cards still show', () => {
    const parsed = parseProducerAccountTypes({ revision: 1, groups: [] });
    expect(parsed?.groups.map((g) => g.group).sort()).toEqual(
      ['AGENCY', 'BRAND', 'INDEPENDENT', 'PRODUCTION_COMPANY'],
    );
    expect(parsed?.groups.every((g) => g.types.length === 0)).toBe(true);
  });

  it('rejects something that is not a list', () => {
    expect(parseProducerAccountTypes(null)).toBeNull();
    expect(parseProducerAccountTypes({ revision: -1, groups: [] })).toBeNull();
  });
});
