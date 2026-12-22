import { PUBLIC_FEATURES_MAX_AGE_MS, PUBLIC_FEATURES_TIMEOUT_MS, createPublicFeaturesStore } from './public-features';

function setup(answers: (() => Promise<unknown>)[]) {
  let clock = 1_000;
  const fetchFeatures = jest.fn(() => {
    const next = answers.shift();
    if (!next) throw new Error('no answer queued');
    return next();
  });
  const store = createPublicFeaturesStore({ fetchFeatures, now: () => clock });
  const changes = jest.fn();
  store.subscribe(changes);
  return { store, fetchFeatures, changes, tick: (ms: number) => (clock += ms) };
}

const on = () => Promise.resolve({ guardianMinors: true });
const off = () => Promise.resolve({ guardianMinors: false });
const fails = () => Promise.reject(new Error('offline'));

describe('public features store', () => {
  it('is off before the server answers', () => {
    const { store, fetchFeatures } = setup([]);
    expect(store.getSnapshot().guardianMinors).toBe(false);
    expect(fetchFeatures).not.toHaveBeenCalled();
  });

  it('reads the switch from the server', async () => {
    const { store, changes } = setup([on]);
    await store.refresh();
    expect(store.getSnapshot().guardianMinors).toBe(true);
    expect(changes).toHaveBeenCalledTimes(1);
  });

  it('stays off for an older server without the key, and says nothing', async () => {
    const { store, changes } = setup([() => Promise.resolve({})]);
    await store.refresh();
    expect(store.getSnapshot().guardianMinors).toBe(false);
    expect(changes).not.toHaveBeenCalled();
  });

  it('turns off on a failure and asks again next time', async () => {
    const { store, fetchFeatures } = setup([on, fails, on]);
    await store.refresh();
    await store.refresh({ force: true });
    expect(store.getSnapshot().guardianMinors).toBe(false);
    await store.refresh();
    expect(fetchFeatures).toHaveBeenCalledTimes(3);
    expect(store.getSnapshot().guardianMinors).toBe(true);
  });

  it('serves one answer for a minute unless forced', async () => {
    const { store, fetchFeatures, tick } = setup([on, off, on]);
    await store.refresh();
    tick(PUBLIC_FEATURES_MAX_AGE_MS - 1);
    await store.refresh();
    expect(fetchFeatures).toHaveBeenCalledTimes(1);
    tick(1);
    await store.refresh();
    expect(store.getSnapshot().guardianMinors).toBe(false);
    await store.refresh({ force: true });
    expect(fetchFeatures).toHaveBeenCalledTimes(3);
    expect(store.getSnapshot().guardianMinors).toBe(true);
  });

  it('shares a request in flight', async () => {
    const { store, fetchFeatures } = setup([on]);
    await Promise.all([store.refresh(), store.refresh()]);
    expect(fetchFeatures).toHaveBeenCalledTimes(1);
  });

  it('keeps only the latest answer', async () => {
    let answerSlow: (value: unknown) => void = () => undefined;
    const slow = () => new Promise((resolve) => (answerSlow = resolve));
    const { store } = setup([slow, off]);
    const first = store.refresh();
    await store.refresh({ force: true });
    answerSlow({ guardianMinors: true });
    await first;
    expect(store.getSnapshot().guardianMinors).toBe(false);
  });

  it('hides the guardian parts at once when a refusal says the switch is off', async () => {
    let answerSlow: (value: unknown) => void = () => undefined;
    const slow = () => new Promise((resolve) => (answerSlow = resolve));
    const { store, fetchFeatures } = setup([on, slow, off]);
    await store.refresh();
    const late = store.refresh({ force: true });
    store.markGuardianMinorsOff();
    expect(store.getSnapshot().guardianMinors).toBe(false);
    answerSlow({ guardianMinors: true });
    await late;
    expect(store.getSnapshot().guardianMinors).toBe(false);
    await store.refresh();
    expect(fetchFeatures).toHaveBeenCalledTimes(3);
  });

  it('counts a request with no answer in time as a failure, and turns off', async () => {
    jest.useFakeTimers();
    try {
      const { store } = setup([on, () => new Promise(() => undefined)]);
      await store.refresh();
      expect(store.getSnapshot().guardianMinors).toBe(true);
      const hung = store.refresh({ force: true });
      jest.advanceTimersByTime(PUBLIC_FEATURES_TIMEOUT_MS - 1);
      await Promise.resolve();
      expect(store.getSnapshot().guardianMinors).toBe(true);
      jest.advanceTimersByTime(1);
      await hung;
      expect(store.getSnapshot().guardianMinors).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });
});
