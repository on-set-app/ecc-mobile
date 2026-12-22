// A 401 refreshes once, retries with a newer token when the session has one,
// and signs out only when the refused refresh token is still the stored one.
// (jest.mock calls below are hoisted above these imports by babel-jest.)
import { clearSession, getAccessToken, getRefreshToken, setRefreshedSession } from '../store/session';
import { apiRequest, refreshSessionNow } from './api';

// api.ts reads React Native's __DEV__ at import time; its first import sets it.
jest.mock('./api-base-url', () => {
  (globalThis as { __DEV__?: boolean }).__DEV__ = false;
  return { resolveApiBaseUrl: () => 'https://api.test/v1' };
});
jest.mock('./account-type-required', () => ({ reportRefusal: jest.fn() }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { hostUri: 'localhost:8081' } } }));
jest.mock('../store/session', () => ({
  clearSession: jest.fn(async () => undefined),
  getAccessToken: jest.fn(),
  getRefreshToken: jest.fn(),
  setRefreshedSession: jest.fn(async () => true),
}));

const mockAccess = jest.mocked(getAccessToken);
const mockRefresh = jest.mocked(getRefreshToken);
const mockSetRefreshed = jest.mocked(setRefreshedSession);
const mockClear = jest.mocked(clearSession);

function response(status: number, body?: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
    json: async () => body,
  };
}

const fetchMock = jest.fn();
(globalThis as { fetch: unknown }).fetch = fetchMock;

function authHeaders(): (string | undefined)[] {
  return fetchMock.mock.calls
    .filter(([url]) => !String(url).endsWith('/auth/refresh'))
    .map(([, init]) => (init as { headers: Record<string, string> }).headers.Authorization);
}

beforeEach(() => {
  jest.clearAllMocks();
  fetchMock.mockReset();
});

describe('apiRequest on a 401', () => {
  it('retries with the newer token the session already holds, without refreshing', async () => {
    mockAccess.mockReturnValueOnce('old').mockReturnValue('new');
    fetchMock.mockResolvedValueOnce(response(401)).mockResolvedValueOnce(response(200, { ok: true }));
    await expect(apiRequest('/me')).resolves.toEqual({ ok: true });
    expect(authHeaders()).toEqual(['Bearer old', 'Bearer new']);
    expect(mockClear).not.toHaveBeenCalled();
  });

  it('refreshes once and retries', async () => {
    let token = 'old';
    mockAccess.mockImplementation(() => token);
    mockRefresh.mockReturnValue('r1');
    mockSetRefreshed.mockImplementation(async () => {
      token = 'new';
      return true;
    });
    fetchMock
      .mockResolvedValueOnce(response(401))
      .mockResolvedValueOnce(response(200, { accessToken: 'new', refreshToken: 'r2' }))
      .mockResolvedValueOnce(response(200, { ok: true }));
    await expect(apiRequest('/me')).resolves.toEqual({ ok: true });
    expect(mockSetRefreshed).toHaveBeenCalledWith({ accessToken: 'new', refreshToken: 'r2' }, 'r1');
    expect(authHeaders()).toEqual(['Bearer old', 'Bearer new']);
  });

  it('signs out when the refused refresh token is still the stored one', async () => {
    mockAccess.mockReturnValue('old');
    mockRefresh.mockReturnValue('r1');
    fetchMock.mockResolvedValueOnce(response(401)).mockResolvedValueOnce(response(401)).mockResolvedValue(response(401));
    await expect(apiRequest('/me')).rejects.toMatchObject({ status: 401 });
    expect(mockClear).toHaveBeenCalledTimes(1);
  });

  it('keeps a session that was replaced while the refresh was refused', async () => {
    mockAccess.mockReturnValue('old');
    mockRefresh.mockReturnValueOnce('r1').mockReturnValue('r9');
    fetchMock.mockResolvedValue(response(401));
    await expect(apiRequest('/me')).rejects.toMatchObject({ status: 401 });
    expect(mockClear).not.toHaveBeenCalled();
  });
});

describe('a refresh that says nothing about the token', () => {
  it.each([
    ['a 5xx', 500],
    ['a busy server (503 AUTH_BUSY)', 503],
    ['the 429 limit', 429],
  ])('keeps the session on %s', async (_label, status) => {
    mockAccess.mockReturnValue('old');
    mockRefresh.mockReturnValue('r1');
    fetchMock
      .mockResolvedValueOnce(response(401))
      .mockResolvedValueOnce(response(status, { code: 'AUTH_BUSY' }));
    await expect(apiRequest('/me')).rejects.toMatchObject({ status: 401 });
    expect(mockClear).not.toHaveBeenCalled();
  });

  it.each([400, 401, 403])('signs out on a %i refusal of the stored refresh token', async (status) => {
    mockAccess.mockReturnValue('old');
    mockRefresh.mockReturnValue('r1');
    fetchMock.mockResolvedValueOnce(response(401)).mockResolvedValueOnce(response(status));
    await expect(apiRequest('/me')).rejects.toMatchObject({ status: 401 });
    expect(mockClear).toHaveBeenCalledTimes(1);
  });
});

describe('refreshSessionNow', () => {
  it('shares one refresh between parallel callers', async () => {
    mockRefresh.mockReturnValue('r1');
    mockSetRefreshed.mockResolvedValue(true);
    let answer: (value: unknown) => void = () => undefined;
    fetchMock.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const first = refreshSessionNow();
    const second = refreshSessionNow();
    answer(response(200, { accessToken: 'new', refreshToken: 'r2' }));
    await expect(Promise.all([first, second])).resolves.toEqual([true, true]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
