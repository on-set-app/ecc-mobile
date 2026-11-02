import { blockersFromBookings, parseCloseBlockers, unnamedBlockerCount } from './close-blockers';

// Mirrors what `api.ts` throws — matched structurally, so the test does not
// need to import ApiError (and with it expo-constants).
function makeError(params: Record<string, unknown> | undefined) {
  return {
    name: 'ApiError',
    status: 409,
    code: 'PROJECT_HAS_LIVE_BOOKINGS',
    message: 'Project has live bookings',
    params,
  };
}

const oneBlocker = {
  bookingId: 'bk1',
  status: 'ACCEPTED',
  roleTitle: 'بطل أول',
  talentDisplayName: 'Nour',
};

describe('parseCloseBlockers', () => {
  it('reads the count and the named blockers', () => {
    const result = parseCloseBlockers(makeError({ liveBookingCount: 1, blockers: [oneBlocker] }));

    expect(result).toEqual({ total: 1, named: [oneBlocker] });
  });

  it('keeps the true total when more bookings exist than were named', () => {
    const result = parseCloseBlockers(makeError({ liveBookingCount: 9, blockers: [oneBlocker] }));

    expect(result?.total).toBe(9);
    expect(result?.named).toHaveLength(1);
  });

  it('returns null for a different error code', () => {
    const other = {
      ...makeError({ liveBookingCount: 1, blockers: [oneBlocker] }),
      code: 'PROJECT_INVALID_TRANSITION',
    };

    expect(parseCloseBlockers(other)).toBeNull();
  });

  it('returns null for an error that carries no code at all', () => {
    expect(parseCloseBlockers(new Error('network down'))).toBeNull();
    expect(parseCloseBlockers(null)).toBeNull();
    expect(parseCloseBlockers('PROJECT_HAS_LIVE_BOOKINGS')).toBeNull();
  });

  it('returns null when the server sent no params', () => {
    expect(parseCloseBlockers(makeError(undefined))).toBeNull();
  });

  it('returns null rather than a partial list when one blocker is malformed', () => {
    // Listing two of three and letting the producer fix those is how you
    // send someone back into the same wall.
    const result = parseCloseBlockers(
      makeError({
        liveBookingCount: 3,
        blockers: [oneBlocker, { bookingId: 'bk2' }, oneBlocker],
      }),
    );

    expect(result).toBeNull();
  });

  it('returns null when the count is missing, zero, or not a number', () => {
    expect(parseCloseBlockers(makeError({ blockers: [oneBlocker] }))).toBeNull();
    expect(
      parseCloseBlockers(makeError({ liveBookingCount: 0, blockers: [] })),
    ).toBeNull();
    expect(
      parseCloseBlockers(makeError({ liveBookingCount: '2', blockers: [oneBlocker] })),
    ).toBeNull();
  });

  it('returns null when blockers is not an array', () => {
    expect(
      parseCloseBlockers(makeError({ liveBookingCount: 2, blockers: 'two' })),
    ).toBeNull();
  });
});

describe('unnamedBlockerCount', () => {
  it('reports how many were left unnamed', () => {
    expect(unnamedBlockerCount({ total: 9, named: [oneBlocker] })).toBe(8);
  });

  it('is zero when everything was named', () => {
    expect(unnamedBlockerCount({ total: 1, named: [oneBlocker] })).toBe(0);
  });

  it('never goes negative if the server names more than it counted', () => {
    expect(unnamedBlockerCount({ total: 1, named: [oneBlocker, oneBlocker] })).toBe(0);
  });
});

describe('blockersFromBookings', () => {
  const booking = (status: string, id = status) => ({
    id,
    status,
    role: { title: 'Lead' },
    talent: { displayName: 'Ziad' },
  });

  it('names the ISSUED and ACCEPTED bookings that would block a close', () => {
    const result = blockersFromBookings([
      booking('ISSUED'),
      booking('ACCEPTED'),
      booking('COMPLETED'),
      booking('CANCELLED'),
    ]);
    expect(result?.total).toBe(2);
    expect(result?.named.map((b) => b.status)).toEqual(['ISSUED', 'ACCEPTED']);
    expect(result?.named[0]).toMatchObject({ roleTitle: 'Lead', talentDisplayName: 'Ziad' });
  });

  it('returns null when nothing is live, so the close can be confirmed', () => {
    expect(blockersFromBookings([booking('COMPLETED')])).toBeNull();
    expect(blockersFromBookings([])).toBeNull();
  });
});
