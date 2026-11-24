import {
  CONDITIONAL_GET_TIMEOUT_MS,
  conditionalGet,
  ConditionalGetHttpError,
  ConditionalGetTimeoutError,
} from './conditional-get';

const URL = 'https://api.example.test/v1/taxonomy/skills';

function response(status: number, body = '', etag: string | null = null): Response {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (name: string) => (name.toLowerCase() === 'etag' ? etag : null) },
    text: async () => body,
  } as unknown as Response;
}

type FetchMock = jest.Mock<Promise<Response>, [string, RequestInit]>;

const fetchReturning = (res: Response): FetchMock =>
  jest.fn<Promise<Response>, [string, RequestInit]>(async () => res);

describe('conditionalGet', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('returns the payload and the served ETag', async () => {
    const fetchImpl = fetchReturning(response(200, '{"revision":3}', '"skills-r3"'));
    const result = await conditionalGet(URL, null, { fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(result).toEqual({ status: 'ok', etag: '"skills-r3"', payload: { revision: 3 } });
    const init = fetchImpl.mock.calls[0][1];
    expect(init.headers).toEqual({ Accept: 'application/json' });
  });

  it('revalidates with If-None-Match and reports 304 as not-modified', async () => {
    const fetchImpl = fetchReturning(response(304));
    const result = await conditionalGet(URL, '"skills-r3"', {
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result).toEqual({ status: 'not-modified' });
    expect(fetchImpl.mock.calls[0][1].headers).toEqual({
      Accept: 'application/json',
      'If-None-Match': '"skills-r3"',
    });
  });

  it('rejects other statuses', async () => {
    const fetchImpl = fetchReturning(response(503, 'down'));
    await expect(
      conditionalGet(URL, null, { fetchImpl: fetchImpl as unknown as typeof fetch }),
    ).rejects.toEqual(expect.any(ConditionalGetHttpError));
  });

  it('aborts and rejects a hung request at the timeout', async () => {
    jest.useFakeTimers();
    let signal: AbortSignal | undefined;
    const fetchImpl: FetchMock = jest.fn((_url: string, init: RequestInit) => {
      signal = init.signal ?? undefined;
      return new Promise<Response>(() => undefined); // never settles, ignores the signal
    });
    const pending = conditionalGet(URL, null, { fetchImpl: fetchImpl as unknown as typeof fetch });
    const settled = expect(pending).rejects.toEqual(expect.any(ConditionalGetTimeoutError));
    jest.advanceTimersByTime(CONDITIONAL_GET_TIMEOUT_MS - 1);
    expect(signal?.aborted).toBe(false);
    jest.advanceTimersByTime(1);
    await settled;
    expect(signal?.aborted).toBe(true);
  });

  it('clears its timer once the request settles', async () => {
    jest.useFakeTimers();
    const fetchImpl = fetchReturning(response(304));
    await conditionalGet(URL, null, { fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(jest.getTimerCount()).toBe(0);
  });
});
