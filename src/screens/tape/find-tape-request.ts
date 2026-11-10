import { listApplicationTapeRequests, listMyTapeRequests } from '@/src/lib/tape-client';
import type { TapeRequestView } from '@/src/shared/dto/tape-request';
import { TapeRequestStatuses } from '@/src/shared/enums';

/**
 * One tape request by id, through the routes a talent can read: its
 * application's list first, then the open inbox, then the sent ones.
 * Shared by the request screen (T-14) and the sides reader (T-08).
 */
export async function findTapeRequest(
  id: string,
  applicationId?: string,
): Promise<TapeRequestView | null> {
  if (applicationId) {
    const rows = await listApplicationTapeRequests(applicationId);
    const hit = rows.find((row) => row.id === id);
    if (hit) return hit;
  }
  const inbox = await listMyTapeRequests();
  const open = inbox.items.find((row) => row.id === id);
  if (open) return open;
  const sent = await listMyTapeRequests({ status: TapeRequestStatuses.Submitted });
  return sent.items.find((row) => row.id === id) ?? null;
}
