import { ConflictInfo } from './availability';
import { BookingView } from './booking';
import { DiscoverRoleView } from './discovery';
import { HubInvitation } from './hub';
import { InvitationView } from './invitation';

// =============================================================================
// Round 4 set 2 — the Calendar is gone and the `conflict` fields stay one
// more release with fixed values: `null` on discover, booking and
// invitation reads, `{status: 'NONE', items: []}` on hub invitations. These
// are the shapes the deployed backend sends; the schemas must take them.
// =============================================================================

describe('conflict fields after the Calendar removal', () => {
  it.each([
    ['discover role', DiscoverRoleView],
    ['booking', BookingView],
    ['invitation', InvitationView],
  ] as const)('%s accepts conflict: null', (_name, schema) => {
    expect(schema.shape.conflict.safeParse(null).success).toBe(true);
  });

  it('hub invitation accepts the empty NONE result', () => {
    const parsed = HubInvitation.safeParse({
      id: 'inv1',
      roleId: 'r1',
      roleTitle: 'Lead',
      projectId: 'p1',
      projectTitle: 'Ramadan Ad',
      producerName: 'Studio',
      createdAt: '2026-12-12T10:00:00.000Z',
      conflict: { status: 'NONE', items: [] },
    });
    expect(parsed.success).toBe(true);
  });

  it('hub invitation does not take null: the hub always sends an object', () => {
    expect(HubInvitation.shape.conflict.safeParse(null).success).toBe(false);
    expect(ConflictInfo.safeParse({ status: 'NONE', items: [] }).success).toBe(true);
  });
});
