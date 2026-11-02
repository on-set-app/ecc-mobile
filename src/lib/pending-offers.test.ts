import { pendingOffersOf } from './pending-offers';

const booking = (id: string, status: string, issuedAt: string) =>
  ({ id, status, issuedAt }) as never;

describe('pendingOffersOf', () => {
  it('keeps only offers still waiting for an answer, oldest first', () => {
    const rows = [
      booking('b1', 'ACCEPTED', '2026-10-01T00:00:00.000Z'),
      booking('b2', 'ISSUED', '2026-10-05T00:00:00.000Z'),
      booking('b3', 'ISSUED', '2026-10-02T00:00:00.000Z'),
      booking('b4', 'CANCELLED', '2026-10-03T00:00:00.000Z'),
    ];
    expect(pendingOffersOf(rows).map((b) => b.id)).toEqual(['b3', 'b2']);
  });

  it('is empty when nothing is pending', () => {
    expect(pendingOffersOf([])).toEqual([]);
  });
});
