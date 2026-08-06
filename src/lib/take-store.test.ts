// =============================================================================
// take-store tests.
//
// expo-file-system is a native module, and these tests run in the node
// project, so the filesystem is faked in memory. The fake mirrors only the
// surface take-store.ts actually uses — File/Directory with synchronous
// create/delete/exists/write/textSync/move/list/size — and it is deliberately
// strict about URIs so the "never persist an absolute path" rule is testable.
// =============================================================================

interface MockEntry {
  content: string;
  size: number;
}

const files = new Map<string, MockEntry>();
const dirs = new Set<string>();

function joinUri(parts: unknown[]): string {
  const joined = parts
    .map((p) => (typeof p === 'string' ? p : (p as { uri: string }).uri))
    .join('/');
  // Collapse duplicate separators in the PATH only — collapsing them
  // everywhere would turn `file:///doc` into `file:/doc`.
  const schemeEnd = joined.indexOf('://');
  if (schemeEnd === -1) return joined.replace(/\/{2,}/g, '/');
  const scheme = joined.slice(0, schemeEnd + 3);
  return scheme + joined.slice(schemeEnd + 3).replace(/\/{2,}/g, '/');
}

class MockDirectory {
  readonly uri: string;
  constructor(...parts: unknown[]) {
    this.uri = joinUri(parts);
  }
  get name(): string {
    return this.uri.split('/').filter(Boolean).pop() ?? '';
  }
  get exists(): boolean {
    return dirs.has(this.uri);
  }
  create(options?: { intermediates?: boolean }): void {
    dirs.add(this.uri);
    if (!options?.intermediates) return;
    // Real create({intermediates:true}) materialises the parent chain, and
    // the sweep depends on the `takes/` root actually existing.
    const schemeEnd = this.uri.indexOf('://');
    // `file:///doc` is scheme `file://` plus the absolute path `/doc` — the
    // leading slash has to survive the rebuild or every parent uri is wrong
    // by one character and nothing matches.
    const scheme = this.uri.slice(0, schemeEnd + 3);
    const segments = this.uri.slice(schemeEnd + 3).split('/').filter(Boolean);
    for (let i = 1; i < segments.length; i += 1) {
      dirs.add(`${scheme}/${segments.slice(0, i).join('/')}`);
    }
  }
  delete(): void {
    dirs.delete(this.uri);
    for (const key of [...files.keys()]) {
      if (key.startsWith(`${this.uri}/`)) files.delete(key);
    }
    for (const key of [...dirs]) {
      if (key.startsWith(`${this.uri}/`)) dirs.delete(key);
    }
  }
  list(): MockDirectory[] {
    const children = new Set<string>();
    for (const key of dirs) {
      if (key.startsWith(`${this.uri}/`)) {
        const rest = key.slice(this.uri.length + 1);
        if (!rest.includes('/')) children.add(key);
      }
    }
    return [...children].map((uri) => new MockDirectory(uri));
  }
}

class MockFile {
  readonly uri: string;
  constructor(...parts: unknown[]) {
    this.uri = joinUri(parts);
  }
  get extension(): string {
    const base = this.uri.split('/').pop() ?? '';
    const dot = base.lastIndexOf('.');
    return dot === -1 ? '' : base.slice(dot);
  }
  get exists(): boolean {
    return files.has(this.uri);
  }
  get size(): number {
    return files.get(this.uri)?.size ?? 0;
  }
  create(): void {
    if (!files.has(this.uri)) files.set(this.uri, { content: '', size: 0 });
  }
  write(content: string): void {
    files.set(this.uri, { content, size: content.length });
  }
  textSync(): string {
    return files.get(this.uri)?.content ?? '';
  }
  delete(): void {
    files.delete(this.uri);
  }
  move(destination: MockFile): void {
    const entry = files.get(this.uri);
    if (!entry) throw new Error(`move: missing source ${this.uri}`);
    files.delete(this.uri);
    files.set(destination.uri, entry);
  }
}

// doMock (not mock) because jest hoists `jest.mock` factories above these
// class declarations, and a hoisted factory referencing them hits the
// temporal dead zone. doMock runs in place, so the classes already exist.
jest.doMock('expo-file-system', () => ({
  Directory: MockDirectory,
  File: MockFile,
  Paths: { document: 'file:///doc', cache: 'file:///cache' },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { clearRequest, deleteTake, listTakes, saveTake, sweepOldTakes } =
  require('./take-store') as typeof import('./take-store');

const REQ = 'tr1';
const NOW = new Date('2026-08-06T10:00:00.000Z');

/** Put a recording in the camera's cache directory, ready to be saved. */
function stageRecording(name: string, bytes = 1024): string {
  const uri = `file:///cache/${name}`;
  files.set(uri, { content: 'x'.repeat(bytes), size: bytes });
  return uri;
}

beforeEach(() => {
  files.clear();
  dirs.clear();
});

describe('saveTake', () => {
  it('moves the recording out of the purgeable cache directory', () => {
    const uri = stageRecording('rec.mp4');
    const take = saveTake(REQ, { uri, durationMs: 12_000 }, NOW);

    expect(files.has(uri)).toBe(false);
    expect(files.has(take.uri)).toBe(true);
    expect(take.durationMs).toBe(12_000);
    expect(take.sizeBytes).toBe(1024);
  });

  it('persists a file NAME, never an absolute uri', () => {
    saveTake(REQ, { uri: stageRecording('rec.mp4'), durationMs: 1000 }, NOW);

    const metadata = files.get('file:///doc/takes/tr1/takes.json');
    expect(metadata).toBeDefined();
    const parsed = JSON.parse(metadata!.content) as Record<string, unknown>[];
    // An absolute container path rots across iOS reinstalls — the store must
    // rebuild uris on read instead of trusting anything on disk.
    expect(parsed[0]).not.toHaveProperty('uri');
    expect(parsed[0].fileName).toBe(`${NOW.getTime()}.mp4`);
  });

  it('keeps takes in recording order', () => {
    saveTake(REQ, { uri: stageRecording('a.mp4'), durationMs: 1000 }, NOW);
    saveTake(
      REQ,
      { uri: stageRecording('b.mp4'), durationMs: 2000 },
      new Date(NOW.getTime() + 60_000),
    );

    expect(listTakes(REQ).map((t) => t.durationMs)).toEqual([1000, 2000]);
  });
});

describe('listTakes', () => {
  it('is empty for a request that was never recorded against', () => {
    expect(listTakes('never')).toEqual([]);
  });

  it('prunes metadata when the OS reclaimed the underlying file', () => {
    const take = saveTake(
      REQ,
      { uri: stageRecording('a.mp4'), durationMs: 1000 },
      NOW,
    );
    saveTake(
      REQ,
      { uri: stageRecording('b.mp4'), durationMs: 2000 },
      new Date(NOW.getTime() + 60_000),
    );
    files.delete(take.uri);

    // The UI must never offer a take that cannot be played.
    const remaining = listTakes(REQ);
    expect(remaining).toHaveLength(1);
    expect(remaining[0].durationMs).toBe(2000);
    expect(JSON.parse(files.get('file:///doc/takes/tr1/takes.json')!.content)).toHaveLength(1);
  });

  it('survives a corrupt metadata file instead of throwing', () => {
    saveTake(REQ, { uri: stageRecording('a.mp4'), durationMs: 1000 }, NOW);
    files.set('file:///doc/takes/tr1/takes.json', { content: '{not json', size: 9 });

    // Losing the take list is acceptable; losing the ability to record is not.
    expect(listTakes(REQ)).toEqual([]);
  });
});

describe('deleteTake', () => {
  it('removes the file and its metadata entry', () => {
    const first = saveTake(
      REQ,
      { uri: stageRecording('a.mp4'), durationMs: 1000 },
      NOW,
    );
    saveTake(
      REQ,
      { uri: stageRecording('b.mp4'), durationMs: 2000 },
      new Date(NOW.getTime() + 60_000),
    );

    deleteTake(REQ, first.id);

    expect(files.has(first.uri)).toBe(false);
    expect(listTakes(REQ)).toHaveLength(1);
  });

  it('drops the whole directory when the last take goes', () => {
    const only = saveTake(
      REQ,
      { uri: stageRecording('a.mp4'), durationMs: 1000 },
      NOW,
    );
    deleteTake(REQ, only.id);

    expect(dirs.has('file:///doc/takes/tr1')).toBe(false);
    expect(files.has('file:///doc/takes/tr1/takes.json')).toBe(false);
  });
});

describe('clearRequest', () => {
  it('removes everything for one request and leaves others alone', () => {
    saveTake(REQ, { uri: stageRecording('a.mp4'), durationMs: 1000 }, NOW);
    saveTake('tr2', { uri: stageRecording('b.mp4'), durationMs: 1000 }, NOW);

    clearRequest(REQ);

    expect(listTakes(REQ)).toEqual([]);
    expect(listTakes('tr2')).toHaveLength(1);
  });
});

describe('sweepOldTakes', () => {
  it('removes takes past the retention window and keeps fresh ones', () => {
    saveTake(REQ, { uri: stageRecording('old.mp4'), durationMs: 1000 }, NOW);
    saveTake(
      'tr2',
      { uri: stageRecording('new.mp4'), durationMs: 1000 },
      new Date(NOW.getTime() + 6 * 24 * 60 * 60 * 1000),
    );

    // 8 days after the first recording, 2 days after the second.
    const removed = sweepOldTakes(new Date(NOW.getTime() + 8 * 24 * 60 * 60 * 1000));

    expect(removed).toBe(1);
    expect(listTakes(REQ)).toEqual([]);
    expect(listTakes('tr2')).toHaveLength(1);
  });

  it('keeps a take recorded exactly at the boundary', () => {
    saveTake(REQ, { uri: stageRecording('a.mp4'), durationMs: 1000 }, NOW);

    const removed = sweepOldTakes(
      new Date(NOW.getTime() + 7 * 24 * 60 * 60 * 1000),
    );

    expect(removed).toBe(0);
    expect(listTakes(REQ)).toHaveLength(1);
  });

  it('sweeps an orphaned directory with no readable metadata', () => {
    dirs.add('file:///doc/takes');
    dirs.add('file:///doc/takes/orphan');

    expect(sweepOldTakes(NOW)).toBe(1);
    expect(dirs.has('file:///doc/takes/orphan')).toBe(false);
  });

  it('is a no-op before anything has ever been recorded', () => {
    expect(sweepOldTakes(NOW)).toBe(0);
  });
});
