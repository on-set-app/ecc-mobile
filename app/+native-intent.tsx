import { redirectedSystemPath } from '@/src/lib/system-path';

// Incoming links: a retired route with one landing for everyone opens that
// screen directly instead of mounting its redirect (src/lib/system-path.ts).
// Any other link reaches the router unchanged.
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    return redirectedSystemPath(path) ?? path;
  } catch {
    return path;
  }
}
