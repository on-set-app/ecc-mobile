// =============================================================================
// Single-flight optimistic sync: one value the user flips (a Save toggle, a
// work status) written to the server one request at a time.
// -----------------------------------------------------------------------------
// It keeps two values:
//   - wanted: what the user last chose, shown at once;
//   - confirmed: what the server last confirmed.
// One request runs at a time. When it settles and wanted still differs from
// confirmed (the user tapped again meanwhile), it sends wanted. A failure
// rolls the shown value back to confirmed (never to an earlier optimistic
// value) and reports it once. Since requests never overlap, a slow first
// reply can't land after a newer one and undo it. Pure: no React.
// =============================================================================

export interface SingleFlightSyncOptions<V, R> {
  /** The server's value before any tap. */
  readonly initial: V;
  /** Writes one value; resolves with the server's reply. */
  readonly send: (value: V) => Promise<R>;
  /** The confirmed value a reply stands for (default: the value sent). */
  readonly confirmedOf?: (reply: R, sent: V) => V;
  readonly equal?: (a: V, b: V) => boolean;
  /** The value to show changed (a tap, a rollback, or a newer server value). */
  readonly onShow: (value: V) => void;
  /** A request succeeded, with its reply (e.g. the saved profile). */
  readonly onReply?: (reply: R) => void;
  /**
   * A request failed; the shown value is back at `confirmed`. Not called
   * when the user had already gone back to `confirmed` (nothing to undo).
   */
  readonly onFailure: (error: unknown, confirmed: V, attempted: V) => void;
}

export interface SingleFlightSync<V> {
  /** The user chose `value`: show it, and write it when nothing is in flight. */
  set(value: V): void;
  /**
   * A fresh server read landed. Pass the `generation` read when the request
   * started: the read is taken (confirmed and shown) only while idle and if
   * no write started since, else ignored (a write's reply is newer than a
   * read sent before it). Returns the value to show.
   */
  observe(server: V, startedAt?: number): V;
  /** Stop calling back (the screen went away); in-flight replies are dropped. */
  dispose(): void;
  readonly wanted: V;
  readonly confirmed: V;
  readonly inFlight: boolean;
  /** Counts the writes started; capture it before a read (see observe). */
  readonly generation: number;
}

export function createSingleFlightSync<V, R>(options: SingleFlightSyncOptions<V, R>): SingleFlightSync<V> {
  const equal = options.equal ?? Object.is;
  const confirmedOf = options.confirmedOf ?? ((_reply: R, sent: V) => sent);
  let wanted = options.initial;
  let confirmed = options.initial;
  let inFlight = false;
  let disposed = false;
  let generation = 0;

  const pump = (): void => {
    if (disposed || inFlight || equal(wanted, confirmed)) return;
    const sent = wanted;
    inFlight = true;
    generation += 1;
    let request: Promise<R>;
    try {
      request = options.send(sent);
    } catch (error) {
      request = Promise.reject(error);
    }
    request.then(
      (reply) => {
        inFlight = false;
        if (disposed) return;
        confirmed = confirmedOf(reply, sent);
        options.onReply?.(reply);
        if (equal(wanted, confirmed)) {
          // The server may have answered differently from what was sent.
          options.onShow(wanted);
          return;
        }
        if (equal(wanted, sent)) {
          // The server settled on another value than the one asked for:
          // take its word rather than ask again.
          wanted = confirmed;
          options.onShow(confirmed);
          return;
        }
        pump();
      },
      (error: unknown) => {
        inFlight = false;
        if (disposed) return;
        const undone = !equal(wanted, confirmed);
        wanted = confirmed;
        options.onShow(confirmed);
        if (undone) options.onFailure(error, confirmed, sent);
      },
    );
  };

  return {
    set(value) {
      if (disposed) return;
      wanted = value;
      options.onShow(value);
      pump();
    },
    observe(server, startedAt) {
      if (disposed || inFlight) return wanted;
      if (startedAt !== undefined && startedAt !== generation) return wanted;
      confirmed = server;
      wanted = server;
      return server;
    },
    dispose() {
      disposed = true;
    },
    get wanted() {
      return wanted;
    },
    get confirmed() {
      return confirmed;
    },
    get inFlight() {
      return inFlight;
    },
    get generation() {
      return generation;
    },
  };
}
