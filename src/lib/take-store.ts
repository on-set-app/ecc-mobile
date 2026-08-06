import { Directory, File, Paths } from 'expo-file-system';

// Relative, not the `@/` alias: the jest "logic" project has no
// moduleNameMapper, so aliased imports resolve in tsc but not under test.
import { TAPE_LOCAL_TAKE_RETENTION_DAYS } from '../shared/constants/tape';

// =============================================================================
// Local take store (ON-SET Phase 5).
// -----------------------------------------------------------------------------
// The studio lets a talent record several takes before choosing one to send.
// Those takes live only on the device until they pick one, so this module
// owns a small on-disk store under:
//
//   {documentDirectory}/takes/{tapeRequestId}/
//     takes.json          <- metadata, newest last
//     {takeId}.mp4        <- the recordings
//
// Two rules that are easy to get wrong and expensive to debug:
//
//  1. NEVER persist an absolute file URI. On iOS the app container path
//     changes between installs and OS upgrades, so a stored absolute URI
//     silently rots into a path that no longer exists. We store the file
//     NAME and rebuild the URI on read.
//
//  2. Metadata is written AFTER the recording is safely in place. If the app
//     dies mid-save we would rather lose the metadata for a file that exists
//     than keep metadata pointing at a file that does not.
//
// The expo-file-system API is synchronous, so these functions are too.
// =============================================================================

const TAKES_ROOT = 'takes';
const METADATA_FILE = 'takes.json';
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface Take {
  readonly id: string;
  /** Absolute URI, rebuilt on every read — never persisted. See rule 1. */
  readonly uri: string;
  readonly durationMs: number;
  /** ISO timestamp. Also drives the retention sweep. */
  readonly recordedAt: string;
  readonly sizeBytes: number;
}

/** What actually goes to disk — no absolute paths. */
interface StoredTake {
  readonly id: string;
  readonly fileName: string;
  readonly durationMs: number;
  readonly recordedAt: string;
  readonly sizeBytes: number;
}

function rootDir(): Directory {
  return new Directory(Paths.document, TAKES_ROOT);
}

function requestDir(tapeRequestId: string): Directory {
  return new Directory(rootDir(), tapeRequestId);
}

function ensureDir(dir: Directory): void {
  if (!dir.exists) dir.create({ intermediates: true });
}

function readStored(tapeRequestId: string): StoredTake[] {
  const meta = new File(requestDir(tapeRequestId), METADATA_FILE);
  if (!meta.exists) return [];
  try {
    const parsed: unknown = JSON.parse(meta.textSync());
    if (!Array.isArray(parsed)) return [];
    // Tolerate anything malformed rather than crashing the studio: a
    // corrupt metadata file must cost the talent their take list, not
    // their ability to record a new one.
    return parsed.filter(isStoredTake);
  } catch {
    return [];
  }
}

function isStoredTake(value: unknown): value is StoredTake {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === 'string' &&
    typeof v.fileName === 'string' &&
    typeof v.durationMs === 'number' &&
    typeof v.recordedAt === 'string' &&
    typeof v.sizeBytes === 'number'
  );
}

function writeStored(tapeRequestId: string, takes: StoredTake[]): void {
  const dir = requestDir(tapeRequestId);
  ensureDir(dir);
  const meta = new File(dir, METADATA_FILE);
  if (!meta.exists) meta.create();
  meta.write(JSON.stringify(takes));
}

function hydrate(tapeRequestId: string, stored: StoredTake): Take {
  return {
    id: stored.id,
    uri: new File(requestDir(tapeRequestId), stored.fileName).uri,
    durationMs: stored.durationMs,
    recordedAt: stored.recordedAt,
    sizeBytes: stored.sizeBytes,
  };
}

/** Takes for one request, oldest first. Drops entries whose file vanished. */
export function listTakes(tapeRequestId: string): Take[] {
  const dir = requestDir(tapeRequestId);
  if (!dir.exists) return [];
  const stored = readStored(tapeRequestId);
  const alive = stored.filter((s) => new File(dir, s.fileName).exists);
  // Self-heal: if the OS reclaimed files under storage pressure, prune the
  // metadata so the UI never offers a take that cannot be played.
  if (alive.length !== stored.length) writeStored(tapeRequestId, alive);
  return alive.map((s) => hydrate(tapeRequestId, s));
}

/**
 * Move a freshly recorded file into the store.
 *
 * The camera writes to the cache directory, which the OS may purge at any
 * time — so this moves rather than copies, and does it before the metadata
 * write (rule 2).
 */
export function saveTake(
  tapeRequestId: string,
  input: { uri: string; durationMs: number },
  now: Date = new Date(),
): Take {
  const dir = requestDir(tapeRequestId);
  ensureDir(dir);

  const source = new File(input.uri);
  const id = `${now.getTime()}`;
  const extension = source.extension || '.mp4';
  const fileName = `${id}${extension}`;

  const destination = new File(dir, fileName);
  source.move(destination);

  const stored: StoredTake = {
    id,
    fileName,
    durationMs: input.durationMs,
    recordedAt: now.toISOString(),
    sizeBytes: destination.size ?? 0,
  };

  // Metadata last — see rule 2.
  writeStored(tapeRequestId, [...readStored(tapeRequestId), stored]);
  return hydrate(tapeRequestId, stored);
}

export function deleteTake(tapeRequestId: string, takeId: string): void {
  const dir = requestDir(tapeRequestId);
  if (!dir.exists) return;
  const stored = readStored(tapeRequestId);
  const target = stored.find((s) => s.id === takeId);
  if (target) {
    const file = new File(dir, target.fileName);
    if (file.exists) file.delete();
  }
  const remaining = stored.filter((s) => s.id !== takeId);
  if (remaining.length === 0) {
    // Last take gone: drop the whole directory rather than leaving an
    // empty shell with a stale metadata file in it.
    dir.delete();
    return;
  }
  writeStored(tapeRequestId, remaining);
}

/** Everything for one request — called once the tape has been sent. */
export function clearRequest(tapeRequestId: string): void {
  const dir = requestDir(tapeRequestId);
  if (dir.exists) dir.delete();
}

/**
 * Retention sweep, run at app start.
 *
 * Deletes any request directory whose newest take is older than
 * TAPE_LOCAL_TAKE_RETENTION_DAYS. That constant is quoted verbatim in the
 * studio's copy — if you change one, change both in the same commit.
 *
 * A directory with no readable metadata is swept too: it is either corrupt
 * or orphaned, and either way it is only consuming the talent's storage.
 *
 * @returns how many request directories were removed.
 */
export function sweepOldTakes(now: Date = new Date()): number {
  const root = rootDir();
  if (!root.exists) return 0;

  const cutoff = now.getTime() - TAPE_LOCAL_TAKE_RETENTION_DAYS * MS_PER_DAY;
  let removed = 0;

  for (const entry of root.list()) {
    if (!(entry instanceof Directory)) continue;
    const stored = readStored(entry.name);
    const newest = stored.reduce(
      (max, s) => Math.max(max, Date.parse(s.recordedAt) || 0),
      0,
    );
    if (newest === 0 || newest < cutoff) {
      entry.delete();
      removed += 1;
    }
  }

  return removed;
}
