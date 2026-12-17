import type { VerificationView } from '../shared/dto/verification';

/** A later failed/pending attempt must not inherit an older approval. */
export function latestIdentityVerification(rows: readonly VerificationView[]): VerificationView | null {
  return rows
    .filter((row) => row.kind === 'NATIONAL_ID' || row.kind === 'PASSPORT')
    .reduce<VerificationView | null>((latest, row) =>
      !latest || Date.parse(row.createdAt) > Date.parse(latest.createdAt) ? row : latest, null);
}

/**
 * A producer's identity check: the national ID only. A passport no longer
 * counts for a producer ("national ID only"), so a passport row is as if
 * nothing were on record: it must not block a new capture or set the status.
 */
export function latestProducerIdentityVerification(rows: readonly VerificationView[]): VerificationView | null {
  return latestIdentityVerification(rows.filter((row) => row.kind === 'NATIONAL_ID'));
}

export function identityVerificationStatusKey(row: VerificationView): string {
  if (row.status === 'APPROVED') {
    return row.providerEnvironment === 'sandbox' ? 'testApproved' : 'approved';
  }
  if (row.status === 'PENDING') {
    return row.providerStatus === 'In Review' || row.provider !== 'DIDIT' ? 'reviewing' : 'pending';
  }
  return row.status === 'REJECTED' ? 'rejected' : 'expired';
}

/** Reconcile a delayed provider decision while the checklist is visible.
 * At most four reads, five seconds apart; no background or overlapping work. */
export function watchIdentityVerification(
  load: () => Promise<VerificationView | null>,
  onResult: (row: VerificationView | null) => void,
  onError: () => void,
): () => void {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let checks = 0;
  const check = async () => {
    ++checks;
    try {
      const row = await load();
      if (stopped) return;
      onResult(row);
      if (row?.provider === 'DIDIT' && row.status === 'PENDING' &&
          row.providerStatus !== 'In Review' && checks < 4) {
        timer = setTimeout(() => { void check(); }, 5_000);
      }
    } catch {
      if (!stopped) onError();
    }
  };
  void check();
  return () => { stopped = true; clearTimeout(timer); };
}
