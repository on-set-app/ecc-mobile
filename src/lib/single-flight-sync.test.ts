import { createSingleFlightSync, type SingleFlightSyncOptions } from './single-flight-sync';

interface Deferred<T> {
  readonly promise: Promise<T>;
  resolve(value: T): void;
  reject(error: unknown): void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

/** A Save toggle over a fake server whose replies the test releases one by one. */
function harness(initial = false, extra: Partial<SingleFlightSyncOptions<boolean, { saved: boolean }>> = {}) {
  const requests: { value: boolean; reply: Deferred<{ saved: boolean }> }[] = [];
  const shown: boolean[] = [];
  const failures: { confirmed: boolean; attempted: boolean }[] = [];
  const sync = createSingleFlightSync<boolean, { saved: boolean }>({
    initial,
    send: (value) => {
      const reply = deferred<{ saved: boolean }>();
      requests.push({ value, reply });
      return reply.promise;
    },
    confirmedOf: (reply) => reply.saved,
    onShow: (value) => shown.push(value),
    onFailure: (_error, confirmed, attempted) => failures.push({ confirmed, attempted }),
    ...extra,
  });
  return { sync, requests, shown, failures };
}

describe('single-flight optimistic sync', () => {
  test('a tap shows at once and sends one request', async () => {
    const { sync, requests, shown } = harness(false);
    sync.set(true);
    expect(shown).toEqual([true]);
    expect(requests.map((r) => r.value)).toEqual([true]);
    requests[0].reply.resolve({ saved: true });
    await flush();
    expect(sync.confirmed).toBe(true);
    expect(sync.inFlight).toBe(false);
  });

  test('a double tap while in flight sends no overlapping request, then sends the wanted value', async () => {
    const { sync, requests, shown } = harness(false);
    sync.set(true);
    sync.set(false);
    expect(requests).toHaveLength(1);
    expect(shown.at(-1)).toBe(false);
    requests[0].reply.resolve({ saved: true });
    await flush();
    // Server is at true, the user wants false: one more request.
    expect(requests.map((r) => r.value)).toEqual([true, false]);
    requests[1].reply.resolve({ saved: false });
    await flush();
    expect(sync.confirmed).toBe(false);
    expect(shown.at(-1)).toBe(false);
  });

  test('tapping back to the confirmed value before the reply sends nothing more', async () => {
    const { sync, requests } = harness(false);
    sync.set(true);
    sync.set(false);
    sync.set(true);
    requests[0].reply.resolve({ saved: true });
    await flush();
    expect(requests).toHaveLength(1);
    expect(sync.wanted).toBe(true);
  });

  test('a failure rolls back to the confirmed value, not the previous optimistic one', async () => {
    const { sync, requests, shown, failures } = harness(false);
    sync.set(true);
    requests[0].reply.resolve({ saved: true });
    await flush();
    sync.set(false);
    sync.set(true);
    sync.set(false);
    requests[1].reply.reject(new Error('offline'));
    await flush();
    expect(shown.at(-1)).toBe(true);
    expect(sync.wanted).toBe(true);
    expect(failures).toEqual([{ confirmed: true, attempted: false }]);
    // The rollback drops the pending tap: nothing is retried behind the toast.
    expect(requests).toHaveLength(2);
  });

  test('offline twice: each failure rolls back and reports once', async () => {
    const { sync, requests, failures, shown } = harness(false);
    sync.set(true);
    requests[0].reply.reject(new Error('offline'));
    await flush();
    sync.set(true);
    requests[1].reply.reject(new Error('offline'));
    await flush();
    expect(failures).toHaveLength(2);
    expect(shown).toEqual([true, false, true, false]);
    expect(sync.confirmed).toBe(false);
  });

  test('a read sent before a write cannot overwrite the write once it lands', async () => {
    const { sync, requests, shown } = harness(false);
    // The focus GET starts...
    const readStartedAt = sync.generation;
    // ...a Save runs and settles...
    sync.set(true);
    requests[0].reply.resolve({ saved: true });
    await flush();
    expect(sync.inFlight).toBe(false);
    // ...then the slow GET lands with the old value.
    expect(sync.observe(false, readStartedAt)).toBe(true);
    expect(sync.confirmed).toBe(true);
    expect(sync.wanted).toBe(true);
    expect(shown.at(-1)).toBe(true);
    // A read started after the write is taken.
    expect(sync.observe(false, sync.generation)).toBe(false);
    expect(sync.confirmed).toBe(false);
  });

  test('a server that settles elsewhere wins over the value sent', async () => {
    const { sync, requests, shown } = harness(false);
    sync.set(true);
    requests[0].reply.resolve({ saved: false });
    await flush();
    expect(sync.confirmed).toBe(false);
    expect(shown.at(-1)).toBe(false);
    expect(requests).toHaveLength(1);
  });

  test('a fresh read is taken while idle and ignored while a write is in flight', async () => {
    const { sync, requests } = harness(true);
    // Unsaved from the Saved list, then back: the fresh read wins.
    expect(sync.observe(false)).toBe(false);
    expect(sync.confirmed).toBe(false);
    sync.set(true);
    expect(sync.observe(false)).toBe(true);
    requests[0].reply.resolve({ saved: true });
    await flush();
    expect(sync.confirmed).toBe(true);
  });

  test('a send that throws synchronously counts as a failure', async () => {
    const failures: unknown[] = [];
    const sync = createSingleFlightSync<boolean, void>({
      initial: false,
      send: () => {
        throw new Error('boom');
      },
      onShow: () => {},
      onFailure: (error) => failures.push(error),
    });
    sync.set(true);
    await flush();
    expect(failures).toHaveLength(1);
    expect(sync.wanted).toBe(false);
  });

  test('after dispose, replies are dropped and taps send nothing', async () => {
    const onReply = jest.fn();
    const { sync, requests, shown } = harness(false, { onReply });
    sync.set(true);
    sync.dispose();
    requests[0].reply.resolve({ saved: true });
    await flush();
    expect(onReply).not.toHaveBeenCalled();
    expect(shown).toEqual([true]);
    sync.set(false);
    sync.set(true);
    await flush();
    expect(requests).toHaveLength(1);
    expect(shown).toEqual([true]);
  });

  test('no failure toast when the user had already gone back to the confirmed value', async () => {
    const { sync, requests, failures, shown } = harness(false);
    sync.set(true);
    sync.set(false);
    requests[0].reply.reject(new Error('offline'));
    await flush();
    expect(failures).toEqual([]);
    expect(shown.at(-1)).toBe(false);
    expect(requests).toHaveLength(1);
  });

  test('a custom equality compares structured values', async () => {
    const sent: { status: string; day: string | null }[] = [];
    const sync = createSingleFlightSync<{ status: string; day: string | null }, void>({
      initial: { status: 'OPEN', day: null },
      send: async (value) => {
        sent.push(value);
      },
      equal: (a, b) => a.status === b.status && a.day === b.day,
      onShow: () => {},
      onFailure: () => {},
    });
    sync.set({ status: 'OPEN', day: null });
    expect(sent).toHaveLength(0);
    sync.set({ status: 'BUSY', day: '2027-01-15' });
    await flush();
    expect(sent).toEqual([{ status: 'BUSY', day: '2027-01-15' }]);
  });
});
