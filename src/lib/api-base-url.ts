// Where the app reaches the backend. Pure, so it is testable without Expo.

export const PRODUCTION_API_URL = 'https://api.on-set.app/v1';

const DEV_API_PORT = 3000;
const API_PATH_PREFIX = '/v1';

export interface ApiBaseUrlInput {
  /** `__DEV__`: true under Metro, false in release (TestFlight) builds. */
  isDev: boolean;
  /** `Constants.expoConfig.hostUri`: the host:port Metro served the bundle from. */
  hostUri?: string | null;
  /** `process.env.EXPO_PUBLIC_API_URL`, inlined at bundle time. */
  envUrl?: string | null;
}

/**
 * Dev resilience: this machine hops networks constantly (home wifi ↔
 * hotspot), which used to strand the baked-in EXPO_PUBLIC_API_URL on a
 * dead IP after every hop. In dev we instead derive the API host from
 * wherever Metro served the bundle (the phone reached THAT address to load
 * the app, so the backend on the same machine is reachable there too).
 *
 * Release builds never use the Metro host or localhost: an explicit
 * EXPO_PUBLIC_API_URL wins (staging), otherwise production.
 */
export function resolveApiBaseUrl({ isDev, hostUri, envUrl }: ApiBaseUrlInput): string {
  const explicit = envUrl?.trim() || undefined;
  if (isDev) {
    const host = hostUri?.split(':')[0];
    if (host) return `http://${host}:${DEV_API_PORT}${API_PATH_PREFIX}`;
    return explicit ?? `http://localhost:${DEV_API_PORT}${API_PATH_PREFIX}`;
  }
  return explicit ?? PRODUCTION_API_URL;
}
