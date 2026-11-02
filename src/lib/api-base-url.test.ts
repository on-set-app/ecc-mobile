import { PRODUCTION_API_URL, resolveApiBaseUrl } from './api-base-url';

describe('resolveApiBaseUrl', () => {
  test('dev builds reach the API on the host that served the bundle', () => {
    expect(
      resolveApiBaseUrl({ isDev: true, hostUri: '192.168.1.20:8082', envUrl: 'http://10.0.0.1:3000/v1' }),
    ).toBe('http://192.168.1.20:3000/v1');
  });

  test('dev builds without a Metro host fall back to the env, then localhost', () => {
    expect(resolveApiBaseUrl({ isDev: true, envUrl: 'http://10.0.0.1:3000/v1' })).toBe(
      'http://10.0.0.1:3000/v1',
    );
    expect(resolveApiBaseUrl({ isDev: true })).toBe('http://localhost:3000/v1');
  });

  test('release builds use production when the env is unset or blank', () => {
    expect(resolveApiBaseUrl({ isDev: false })).toBe(PRODUCTION_API_URL);
    expect(resolveApiBaseUrl({ isDev: false, envUrl: '  ' })).toBe(PRODUCTION_API_URL);
    expect(PRODUCTION_API_URL).toBe('https://api.on-set.app/v1');
  });

  test('release builds ignore the Metro host and honour an explicit env URL', () => {
    expect(
      resolveApiBaseUrl({
        isDev: false,
        hostUri: '192.168.1.20:8082',
        envUrl: 'https://staging.on-set.app/v1',
      }),
    ).toBe('https://staging.on-set.app/v1');
  });
});
