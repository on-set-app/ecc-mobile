import { BLOCK_NOTE_MAX, BlockProducerInput, BlockReasonValues } from '../shared/dto/block';
import { CreateReportInput } from '../shared/dto/report';
import {
  BLOCK_RESULT_TOAST_MS,
  EMPTY_BLOCK_DRAFT,
  blockNoteProblem,
  blockNoteRequired,
  blockResultSummary,
  blockResultText,
  blockResultToastMs,
  buildBlockRequest,
  fallbackReportInput,
  readBlockResponse,
  reportReasonForBlock,
  runBlock,
  type BlockDraft,
  type BlockOutcome,
} from './producer-block';

const PRODUCER = 'prod_1';
const draft = (over: Partial<BlockDraft> = {}): BlockDraft => ({ ...EMPTY_BLOCK_DRAFT, ...over });
const COUNTS = {
  withdrawnApplications: 0,
  declinedBookings: 0,
  declinedInvitations: 0,
  closedThreads: 0,
  cancelledBookings: 0,
};

describe('block reasons', () => {
  it('are the owner seven, in display order', () => {
    expect(BlockReasonValues).toEqual([
      'UNPROFESSIONAL',
      'HARASSMENT',
      'SCAM',
      'PAYMENT',
      'UNSAFE',
      'NOT_INTERESTED',
      'OTHER',
    ]);
  });
});

describe('blockNoteProblem', () => {
  it('needs a note only for Something else', () => {
    expect(blockNoteRequired('OTHER')).toBe(true);
    for (const reason of BlockReasonValues.filter((r) => r !== 'OTHER')) {
      expect(blockNoteRequired(reason)).toBe(false);
      expect(blockNoteProblem(draft({ reason }))).toBeNull();
    }
    expect(blockNoteRequired(null)).toBe(false);
    expect(blockNoteProblem(draft())).toBeNull();
  });

  it('refuses Something else with no words, spaces included', () => {
    expect(blockNoteProblem(draft({ reason: 'OTHER' }))).toBe('required');
    expect(blockNoteProblem(draft({ reason: 'OTHER', note: '   \n ' }))).toBe('required');
    expect(blockNoteProblem(draft({ reason: 'OTHER', note: 'Asked for money' }))).toBeNull();
  });

  it('caps the trimmed note at the server limit', () => {
    expect(blockNoteProblem(draft({ note: 'a'.repeat(BLOCK_NOTE_MAX) }))).toBeNull();
    expect(blockNoteProblem(draft({ note: `  ${'a'.repeat(BLOCK_NOTE_MAX)}  ` }))).toBeNull();
    expect(blockNoteProblem(draft({ note: 'a'.repeat(BLOCK_NOTE_MAX + 1) }))).toBe('tooLong');
    expect(blockNoteProblem(draft({ reason: 'OTHER', note: 'a'.repeat(BLOCK_NOTE_MAX + 1) }))).toBe('tooLong');
  });
});

describe('buildBlockRequest', () => {
  it('sends only the producer and the switch when nothing was picked', () => {
    expect(buildBlockRequest(PRODUCER, draft())).toEqual({ producerId: PRODUCER, alsoReport: false });
  });

  it('sends the reason, the trimmed note and the switch', () => {
    expect(
      buildBlockRequest(PRODUCER, draft({ reason: 'PAYMENT', note: '  Never paid  ', alsoReport: true })),
    ).toEqual({ producerId: PRODUCER, reason: 'PAYMENT', note: 'Never paid', alsoReport: true });
  });

  it('leaves out a blank note', () => {
    expect(buildBlockRequest(PRODUCER, draft({ reason: 'UNSAFE', note: '   ' }))).toEqual({
      producerId: PRODUCER,
      reason: 'UNSAFE',
      alsoReport: false,
    });
  });

  it('builds bodies the contract schema accepts, and the refusal it would give', () => {
    expect(BlockProducerInput.safeParse(buildBlockRequest(PRODUCER, draft({ reason: 'OTHER', note: 'x' }))).success).toBe(true);
    const refused = BlockProducerInput.safeParse(buildBlockRequest(PRODUCER, draft({ reason: 'OTHER' })));
    expect(refused.success).toBe(false);
    expect(refused.error?.issues[0]?.path).toEqual(['note']);
  });
});

describe('readBlockResponse', () => {
  it('reads the set-3 counts', () => {
    expect(readBlockResponse({ ...COUNTS, closedThreads: 2, reportId: 'r1' })).toEqual({
      server: 'current',
      counts: { ...COUNTS, closedThreads: 2 },
      reportId: 'r1',
    });
  });

  it.each([
    ['a count', 2],
    ['a list', [{ bookingId: 'b1' }, { bookingId: 'b2', projectTitle: 'P' }]],
  ])('reads the cancelled bookings as %s', (_label, cancelledBookings) => {
    expect(readBlockResponse({ ...COUNTS, cancelledBookings, reportId: null })).toEqual({
      server: 'current',
      counts: { ...COUNTS, cancelledBookings: 2 },
      reportId: null,
    });
  });

  it.each([-1, 'two', { count: 2 }, null])('keeps the reportId when cancelled bookings is %p', (cancelledBookings) => {
    expect(readBlockResponse({ ...COUNTS, cancelledBookings, reportId: 'r1' })).toEqual({
      server: 'current',
      counts: COUNTS,
      reportId: 'r1',
    });
  });

  it('reads a set-3 answer without cancelled bookings as none', () => {
    const { cancelledBookings: _omitted, ...set3 } = COUNTS;
    expect(readBlockResponse({ ...set3, reportId: null })).toEqual({ server: 'current', counts: COUNTS, reportId: null });
  });

  it.each([undefined, null, ''])('reads the empty body %p as an older server', (payload) => {
    expect(readBlockResponse(payload)).toEqual({ server: 'legacy' });
  });

  it.each([{}, { withdrawnApplications: 1 }, { ...COUNTS, closedThreads: -1, reportId: null }])(
    'reads the unreadable body %p as a set-3 server that claims nothing',
    (payload) => {
      expect(readBlockResponse(payload)).toEqual({ server: 'current', counts: COUNTS, reportId: null });
    },
  );
});

describe('report fallback (§4.3 mapping)', () => {
  it.each([
    ['HARASSMENT', 'HARASSMENT'],
    ['SCAM', 'FAKE_PROFILE'],
    ['UNPROFESSIONAL', 'OTHER'],
    ['PAYMENT', 'OTHER'],
    ['UNSAFE', 'OTHER'],
    ['NOT_INTERESTED', 'OTHER'],
    ['OTHER', 'OTHER'],
  ] as const)('%s files as %s', (block, report) => {
    expect(reportReasonForBlock(block)).toBe(report);
  });

  it('files no reason as OTHER', () => {
    expect(reportReasonForBlock(null)).toBe('OTHER');
    expect(reportReasonForBlock(undefined)).toBe('OTHER');
  });

  it('files nothing when the switch is off', () => {
    expect(fallbackReportInput(PRODUCER, draft({ reason: 'SCAM' }))).toBeNull();
  });

  it('reports the producer profile with the note', () => {
    const input = fallbackReportInput(PRODUCER, draft({ reason: 'SCAM', note: ' Fake fee ', alsoReport: true }));
    expect(input).toEqual({
      subjectType: 'PRODUCER_PROFILE',
      subjectId: PRODUCER,
      reason: 'FAKE_PROFILE',
      notes: 'Fake fee',
    });
    expect(CreateReportInput.safeParse(input).success).toBe(true);
    expect(fallbackReportInput(PRODUCER, draft({ alsoReport: true }))).toEqual({
      subjectType: 'PRODUCER_PROFILE',
      subjectId: PRODUCER,
      reason: 'OTHER',
    });
  });
});

describe('runBlock', () => {
  const deps = (payload: unknown, report: () => Promise<unknown> = async () => ({ id: 'r9' })) => ({
    block: jest.fn(async () => payload),
    report: jest.fn(report),
  });

  it('takes a set-3 answer as it is and never files a report itself', async () => {
    const d = deps({ ...COUNTS, withdrawnApplications: 1, reportId: 'r1' });
    const outcome = await runBlock(PRODUCER, draft({ reason: 'HARASSMENT', alsoReport: true }), d);
    expect(d.block).toHaveBeenCalledWith({ producerId: PRODUCER, reason: 'HARASSMENT', alsoReport: true });
    expect(d.report).not.toHaveBeenCalled();
    expect(outcome).toEqual({ server: 'current', counts: { ...COUNTS, withdrawnApplications: 1 }, reportId: 'r1' });
  });

  it('on an older server files the report the talent asked for', async () => {
    const d = deps(undefined);
    const outcome = await runBlock(PRODUCER, draft({ reason: 'HARASSMENT', alsoReport: true }), d);
    expect(d.report).toHaveBeenCalledWith({
      subjectType: 'PRODUCER_PROFILE',
      subjectId: PRODUCER,
      reason: 'HARASSMENT',
    });
    expect(outcome).toEqual({ server: 'legacy', report: 'sent' });
  });

  it('on an older server files nothing when not asked', async () => {
    const d = deps(null);
    expect(await runBlock(PRODUCER, draft({ reason: 'SCAM' }), d)).toEqual({ server: 'legacy', report: 'not-asked' });
    expect(d.report).not.toHaveBeenCalled();
  });

  it('keeps the block when the fallback report fails', async () => {
    const d = deps(undefined, async () => {
      throw new Error('offline');
    });
    expect(await runBlock(PRODUCER, draft({ alsoReport: true }), d)).toEqual({ server: 'legacy', report: 'failed' });
  });

  it.each([{}, { withdrawnApplications: 1 }, { ...COUNTS, declinedBookings: 'two', reportId: 'r1' }])(
    'files no report of its own after the unreadable body %p, and says only "Blocked."',
    async (payload) => {
      const d = deps(payload);
      const outcome = await runBlock(PRODUCER, draft({ reason: 'SCAM', alsoReport: true }), d);
      expect(d.report).not.toHaveBeenCalled();
      expect(blockResultSummary(outcome)).toEqual({ severity: 'success', lines: [{ key: 'block.blockedToast' }] });
    },
  );

  it('lets a refused block through to the sheet', async () => {
    const d = {
      block: jest.fn(async () => {
        throw new Error('409');
      }),
      report: jest.fn(),
    };
    await expect(runBlock(PRODUCER, draft({ alsoReport: true }), d)).rejects.toThrow('409');
    expect(d.report).not.toHaveBeenCalled();
  });
});

describe('blockResultSummary', () => {
  const current = (counts: Partial<typeof COUNTS>, reportId: string | null = null): BlockOutcome => ({
    server: 'current',
    counts: { ...COUNTS, ...counts },
    reportId,
  });

  it('says each count that is not zero, in order, then the report', () => {
    expect(
      blockResultSummary(current({ closedThreads: 3, withdrawnApplications: 2, declinedInvitations: 1 }, 'r1')),
    ).toEqual({
      severity: 'success',
      lines: [
        { key: 'block.blockedToast' },
        { key: 'block.result.withdrawnApplications', count: 2 },
        { key: 'block.result.declinedInvitations', count: 1 },
        { key: 'block.result.closedThreads', count: 3 },
        { key: 'block.result.reported' },
      ],
    });
  });

  it('says the cancelled bookings first', () => {
    expect(blockResultSummary(current({ cancelledBookings: 1, closedThreads: 1 })).lines).toEqual([
      { key: 'block.blockedToast' },
      { key: 'block.result.cancelledBookings', count: 1 },
      { key: 'block.result.closedThreads', count: 1 },
    ]);
  });

  it('says only "Blocked." when nothing changed', () => {
    expect(blockResultSummary(current({}))).toEqual({ severity: 'success', lines: [{ key: 'block.blockedToast' }] });
  });

  it('claims no counts on an older server', () => {
    expect(blockResultSummary({ server: 'legacy', report: 'not-asked' })).toEqual({
      severity: 'success',
      lines: [{ key: 'block.blockedToast' }],
    });
    expect(blockResultSummary({ server: 'legacy', report: 'sent' }).lines).toEqual([
      { key: 'block.blockedToast' },
      { key: 'block.result.reported' },
    ]);
  });

  it('warns when the fallback report did not go through', () => {
    expect(blockResultSummary({ server: 'legacy', report: 'failed' })).toEqual({
      severity: 'warning',
      lines: [{ key: 'block.result.reportFailed' }],
    });
  });

  it('joins the translated sentences and holds a longer toast up longer', () => {
    const summary = blockResultSummary(current({ declinedBookings: 2 }));
    const t = (key: string, options?: { count: number }) => (options ? `${key}:${options.count}` : key);
    expect(blockResultText(summary, t)).toBe('block.blockedToast block.result.declinedBookings:2');
    expect(blockResultToastMs(summary)).toBe(BLOCK_RESULT_TOAST_MS);
    expect(blockResultToastMs(blockResultSummary(current({})))).toBeUndefined();
  });
});
