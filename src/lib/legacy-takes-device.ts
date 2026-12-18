import { Directory, Paths } from 'expo-file-system';

import { LEGACY_TAKES_DIR_NAME, removeLegacyTakes } from './legacy-takes';

/** Deletes {documentDirectory}/takes, best-effort (see legacy-takes.ts). */
export function clearLegacyTakes(): boolean {
  return removeLegacyTakes(() => new Directory(Paths.document, LEGACY_TAKES_DIR_NAME));
}
