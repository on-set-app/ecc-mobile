import {
  parseVerificationChecks,
  verificationPage,
  verificationSummary,
  type VerificationCheckRow,
} from './verification-checks';

const wire = (over: Record<string, unknown> = {}) => ({
  id: 'v1',
  kind: 'FILM_SYNDICATE',
  status: 'PENDING',
  createdAt: '2026-12-01T10:00:00.000Z',
  reviewedAt: null,
  rejectionReason: null,
  ...over,
});

const one = (over: Record<string, unknown> = {}): VerificationCheckRow => {
  const [row] = parseVerificationChecks([wire(over)]);
  if (!row) throw new Error('row was dropped');
  return row;
};

describe('parseVerificationChecks: status → row', () => {
  it.each([
    ['PENDING', 'inReview'],
    ['APPROVED', 'approved'],
    ['REJECTED', 'rejected'],
    ['EXPIRED', 'expired'],
  ] as const)('%s reads as %s', (status, state) => {
    expect(one({ status }).state).toBe(state);
  });

  it('keeps the kind, the submitted date and the decided date', () => {
    const row = one({ status: 'APPROVED', reviewedAt: '2026-12-03T09:00:00.000Z' });
    expect(row).toEqual({
      id: 'v1',
      kind: 'FILM_SYNDICATE',
      state: 'approved',
      submittedAt: '2026-12-01T10:00:00.000Z',
      decidedAt: '2026-12-03T09:00:00.000Z',
      rejectionReason: null,
    });
  });

  it('shows the rejection reason only on a rejected check', () => {
    expect(one({ status: 'REJECTED', rejectionReason: ' Blurry scan ' }).rejectionReason).toBe('Blurry scan');
    expect(one({ status: 'REJECTED', rejectionReason: '  ' }).rejectionReason).toBeNull();
    expect(one({ status: 'REJECTED', rejectionReason: null }).rejectionReason).toBeNull();
    expect(one({ status: 'APPROVED', rejectionReason: 'stale' }).rejectionReason).toBeNull();
  });

  it('turns an unknown status into a generic row instead of failing', () => {
    const row = one({ status: 'NEEDS_MORE_INFO' });
    expect(row.state).toBe('unknown');
    expect(row.kind).toBe('FILM_SYNDICATE');
  });

  it('turns an unknown kind into a generic row instead of failing', () => {
    const row = one({ kind: 'TAX_CARD', status: 'APPROVED' });
    expect(row.kind).toBeNull();
    expect(row.state).toBe('approved');
  });

  it('survives a row where both kind and status are unknown or missing', () => {
    expect(one({ kind: 42, status: undefined })).toMatchObject({ kind: null, state: 'unknown' });
  });

  it('reads the alternative timestamp names and prefers the explicit ones', () => {
    const row = one({
      submittedAt: '2026-12-02T10:00:00.000Z',
      reviewedAt: undefined,
      decidedAt: '2026-12-04T10:00:00.000Z',
    });
    expect(row.submittedAt).toBe('2026-12-02T10:00:00.000Z');
    expect(row.decidedAt).toBe('2026-12-04T10:00:00.000Z');
  });

  it('tolerates missing or malformed timestamps (old server)', () => {
    const row = one({ createdAt: undefined, reviewedAt: 'not a date' });
    expect(row.submittedAt).toBeNull();
    expect(row.decidedAt).toBeNull();
  });

  it('ignores extra fields it does not read', () => {
    expect(one({ documentUrl: 'https://x.test', reviewedBy: 'admin', provider: 'DIDIT' })).not.toHaveProperty(
      'documentUrl',
    );
  });

  it('drops entries without an id and anything that is not a list', () => {
    expect(parseVerificationChecks([wire({ id: undefined }), null, 'x', wire({ id: 'ok' })]).map((r) => r.id)).toEqual([
      'ok',
    ]);
    expect(parseVerificationChecks(null)).toEqual([]);
    expect(parseVerificationChecks({ items: [] })).toEqual([]);
  });

  it('lists the newest submission first; undated rows keep server order at the end', () => {
    const rows = parseVerificationChecks([
      wire({ id: 'old', createdAt: '2026-11-01T10:00:00.000Z' }),
      wire({ id: 'undated-a', createdAt: undefined }),
      wire({ id: 'new', createdAt: '2026-12-05T10:00:00.000Z' }),
      wire({ id: 'undated-b', createdAt: undefined }),
    ]);
    expect(rows.map((r) => r.id)).toEqual(['new', 'old', 'undated-a', 'undated-b']);
  });
});

describe('verificationPage', () => {
  const rowsOf = (...items: Record<string, unknown>[]) => parseVerificationChecks(items.map(wire));

  it('is the empty state with Start when nothing was submitted', () => {
    for (const audience of ['producer', 'talent'] as const) {
      expect(verificationPage([], audience)).toEqual({
        rows: [],
        empty: true,
        approvedWithoutChecks: false,
        action: { type: 'start' },
      });
      expect(verificationPage([], audience, { verified: false }).empty).toBe(true);
    }
  });

  it('is approved, not empty, for a verified account with no check rows', () => {
    // Verified before checks were recorded, or by an admin: the Me row says
    // "Approved" (verificationSummary), and so must the page — never "Start".
    expect(verificationPage([], 'producer', { verified: true })).toEqual({
      rows: [],
      empty: false,
      approvedWithoutChecks: true,
      action: { type: 'another' },
    });
    expect(verificationPage([], 'talent', { verified: true }).action).toBeNull();
  });

  it('lists the checks as they are when a verified account has rows', () => {
    const rows = rowsOf({ status: 'REJECTED' });
    const page = verificationPage(rows, 'producer', { verified: true });
    expect(page.approvedWithoutChecks).toBe(false);
    expect(page.empty).toBe(false);
    expect(page.rows).toEqual(rows);
    expect(page.action).toEqual(verificationPage(rows, 'producer').action);
  });

  it('offers a producer nothing while a check is in review', () => {
    const page = verificationPage(rowsOf({ status: 'PENDING' }), 'producer');
    expect(page.empty).toBe(false);
    expect(page.action).toBeNull();
  });

  it('lets a talent reopen the identity check while one is pending', () => {
    expect(verificationPage(rowsOf({ kind: 'NATIONAL_ID', status: 'PENDING' }), 'talent').action).toEqual({
      type: 'continue',
    });
  });

  it('offers Resubmit, with the kind, when the latest check was rejected or expired', () => {
    expect(verificationPage(rowsOf({ status: 'REJECTED' }), 'producer').action).toEqual({
      type: 'resubmit',
      kind: 'FILM_SYNDICATE',
    });
    expect(verificationPage(rowsOf({ kind: 'PASSPORT', status: 'EXPIRED' }), 'talent').action).toEqual({
      type: 'resubmit',
      kind: 'PASSPORT',
    });
  });

  it('does not offer Resubmit for an old rejection that a newer check replaced', () => {
    const rows = rowsOf(
      { id: 'a', status: 'REJECTED', createdAt: '2026-11-01T10:00:00.000Z' },
      { id: 'b', status: 'PENDING', createdAt: '2026-12-01T10:00:00.000Z' },
    );
    expect(verificationPage(rows, 'producer').action).toBeNull();
  });

  it('lets an approved producer add another check; an approved talent is done', () => {
    expect(verificationPage(rowsOf({ status: 'APPROVED' }), 'producer').action).toEqual({ type: 'another' });
    expect(verificationPage(rowsOf({ kind: 'NATIONAL_ID', status: 'APPROVED' }), 'talent').action).toBeNull();
  });

  it('offers nothing when it cannot read the latest state', () => {
    expect(verificationPage(rowsOf({ status: 'SOMETHING_NEW' }), 'producer').action).toBeNull();
  });

  it('resubmits an unknown kind without a preselected kind', () => {
    expect(verificationPage(rowsOf({ kind: 'TAX_CARD', status: 'REJECTED' }), 'producer').action).toEqual({
      type: 'resubmit',
      kind: null,
    });
  });
});

describe('verificationSummary (the Me row)', () => {
  const rowsOf = (...items: Record<string, unknown>[]) => parseVerificationChecks(items.map(wire));

  it('is "not submitted" with no checks', () => {
    expect(verificationSummary([])).toEqual({ state: 'notSubmitted', rejectionReason: null });
  });

  it('follows the newest check, not an older approval', () => {
    const rows = rowsOf(
      { id: 'a', status: 'APPROVED', createdAt: '2026-11-01T10:00:00.000Z' },
      { id: 'b', status: 'REJECTED', rejectionReason: 'Expired licence', createdAt: '2026-12-01T10:00:00.000Z' },
    );
    expect(verificationSummary(rows)).toEqual({ state: 'rejected', rejectionReason: 'Expired licence' });
  });

  it('says in review while anything is pending', () => {
    expect(verificationSummary(rowsOf({ status: 'PENDING' })).state).toBe('inReview');
  });

  it('trusts the profile flag: a verified account reads approved', () => {
    expect(verificationSummary([], { verified: true }).state).toBe('approved');
    expect(verificationSummary(rowsOf({ status: 'REJECTED', rejectionReason: 'x' }), { verified: true })).toEqual({
      state: 'approved',
      rejectionReason: null,
    });
  });

  it('skips rows it cannot read, and reports unknown only when nothing else is known', () => {
    const rows = rowsOf(
      { id: 'a', status: 'APPROVED', createdAt: '2026-11-01T10:00:00.000Z' },
      { id: 'b', status: 'SOMETHING_NEW', createdAt: '2026-12-01T10:00:00.000Z' },
    );
    expect(verificationSummary(rows).state).toBe('approved');
    expect(verificationSummary(rowsOf({ status: 'SOMETHING_NEW' })).state).toBe('unknown');
  });
});
