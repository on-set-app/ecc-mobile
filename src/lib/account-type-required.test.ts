import {
  isAccountTypeRequired,
  reportRefusal,
  setAccountTypeRequiredHandler,
} from './account-type-required';

afterEach(() => setAccountTypeRequiredHandler(null));

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('403 ACCOUNT_TYPE_REQUIRED from any call', () => {
  it('is that code on a 403 only', () => {
    expect(isAccountTypeRequired(403, 'ACCOUNT_TYPE_REQUIRED')).toBe(true);
    expect(isAccountTypeRequired(403, 'ACCOUNT_SUSPENDED')).toBe(false);
    expect(isAccountTypeRequired(400, 'ACCOUNT_TYPE_REQUIRED')).toBe(false);
  });

  it('runs the handler (open Choose your account)', async () => {
    const handler = jest.fn();
    setAccountTypeRequiredHandler(handler);
    reportRefusal(403, 'ACCOUNT_TYPE_REQUIRED');
    await flush();
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('passes the access token the refused request carried', async () => {
    const handler = jest.fn();
    setAccountTypeRequiredHandler(handler);
    reportRefusal(403, 'ACCOUNT_TYPE_REQUIRED', 'token-1');
    await flush();
    expect(handler).toHaveBeenCalledWith('token-1');
  });

  it('runs it once for a burst of parallel refusals, again after', async () => {
    let release: () => void = () => undefined;
    const handler = jest.fn(() => new Promise<void>((resolve) => (release = resolve)));
    setAccountTypeRequiredHandler(handler);
    reportRefusal(403, 'ACCOUNT_TYPE_REQUIRED');
    reportRefusal(403, 'ACCOUNT_TYPE_REQUIRED');
    reportRefusal(403, 'ACCOUNT_TYPE_REQUIRED');
    expect(handler).toHaveBeenCalledTimes(1);
    release();
    await flush();
    reportRefusal(403, 'ACCOUNT_TYPE_REQUIRED');
    expect(handler).toHaveBeenCalledTimes(2);
    release();
    await flush();
  });

  it('runs a refusal with the current token after a run from a stale one, not dropping it', async () => {
    let release: () => void = () => undefined;
    const handler = jest.fn((_token: string | null) => new Promise<void>((resolve) => (release = resolve)));
    setAccountTypeRequiredHandler(handler);
    reportRefusal(403, 'ACCOUNT_TYPE_REQUIRED', 'stale');
    reportRefusal(403, 'ACCOUNT_TYPE_REQUIRED', 'current');
    reportRefusal(403, 'ACCOUNT_TYPE_REQUIRED', 'stale');
    expect(handler).toHaveBeenCalledTimes(1);
    release();
    await flush();
    expect(handler.mock.calls.map(([token]) => token)).toEqual(['stale', 'current']);
    release();
    await flush();
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('ignores every other refusal, and does nothing with no handler', async () => {
    const handler = jest.fn();
    reportRefusal(403, 'ACCOUNT_TYPE_REQUIRED');
    setAccountTypeRequiredHandler(handler);
    reportRefusal(404, 'NOT_FOUND');
    reportRefusal(401, undefined);
    await flush();
    expect(handler).not.toHaveBeenCalled();
  });

  it('survives a failing handler', async () => {
    const handler = jest.fn(async () => {
      throw new Error('storage');
    });
    setAccountTypeRequiredHandler(handler);
    reportRefusal(403, 'ACCOUNT_TYPE_REQUIRED');
    await flush();
    reportRefusal(403, 'ACCOUNT_TYPE_REQUIRED');
    await flush();
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
