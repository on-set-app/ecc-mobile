import AsyncStorage from '@react-native-async-storage/async-storage';

import { parseSeenMap, withSeen, type SeenMap } from './client-links';

// =============================================================================
// Which client picks the producer has already opened (R-18's picks banner).
// -----------------------------------------------------------------------------
// Kept on the device on purpose: it only decides whether a banner shows, so
// a second phone showing it once more is harmless and needs no server state.
// =============================================================================

export const CLIENT_LINK_SEEN_STORAGE_KEY = 'ecc.clientLinkPicksSeen.v1';

export async function getSeenPicks(): Promise<SeenMap> {
  try {
    return parseSeenMap(await AsyncStorage.getItem(CLIENT_LINK_SEEN_STORAGE_KEY));
  } catch {
    return {};
  }
}

async function writeSeen(linkId: string, submittedAt: string): Promise<SeenMap> {
  const next = withSeen(await getSeenPicks(), linkId, submittedAt);
  try {
    await AsyncStorage.setItem(CLIENT_LINK_SEEN_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // The banner is a convenience; nothing else depends on this write.
  }
  return next;
}

// Each mark is a read-modify-write of one key, so two at once (a refresh
// landing while the screen opens) would lose one. They run one after another.
let queue: Promise<unknown> = Promise.resolve();

/** Best effort: a storage failure only means the banner may show again. */
export function markPicksSeen(linkId: string, submittedAt: string): Promise<SeenMap> {
  const run = queue.then(() => writeSeen(linkId, submittedAt));
  queue = run.catch(() => undefined);
  return run;
}
