// apiRequest's handling of an error body that is not JSON (a gateway's or
// proxy's HTML page). Only the contract B8 calls opt in to reading it as an
// ApiError with its status; every other caller keeps the parse error.
import type { ApiError as ApiErrorType, apiRequest as apiRequestType } from './api';

jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: null } }));
jest.mock('../store/session', () => ({
  clearSession: jest.fn(),
  getAccessToken: () => 'token',
  getRefreshToken: () => null,
  setSession: jest.fn(),
}));
jest.mock('./conditional-get', () => ({ conditionalGet: jest.fn() }));

(globalThis as { __DEV__?: boolean }).__DEV__ = false;
// Required after __DEV__ is set: the module reads it on load.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ApiError, apiRequest } = require('./api') as {
  ApiError: typeof ApiErrorType;
  apiRequest: typeof apiRequestType;
};

const HTML_404 = '<html><body>404 Not Found</body></html>';

function respond(status: number, text: string) {
  globalThis.fetch = jest.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    text: () => Promise.resolve(text),
  }) as unknown as typeof fetch;
}

describe('a non-JSON error body', () => {
  it('still throws the parse error for a caller that did not opt in', async () => {
    respond(404, HTML_404);
    const failure = apiRequest('/me/talent-profile').catch((err: unknown) => err);
    await expect(failure).resolves.toBeInstanceOf(SyntaxError);
    await expect(failure).resolves.not.toBeInstanceOf(ApiError);
  });

  it('is an ApiError with its status for a call that opted in', async () => {
    respond(405, HTML_404);
    const failure = apiRequest('/support', { method: 'POST', body: {}, nonJsonErrorAsApiError: true }).catch(
      (err: unknown) => err,
    );
    await expect(failure).resolves.toBeInstanceOf(ApiError);
    await expect(failure).resolves.toMatchObject({ status: 405, code: undefined });
  });

  it('a JSON error reads the same either way', async () => {
    const body = JSON.stringify({ code: 'NOT_FOUND', title: 'Not found' });
    for (const nonJsonErrorAsApiError of [false, true]) {
      respond(404, body);
      await expect(apiRequest('/x', { nonJsonErrorAsApiError })).rejects.toMatchObject({
        status: 404,
        code: 'NOT_FOUND',
      });
    }
  });
});
