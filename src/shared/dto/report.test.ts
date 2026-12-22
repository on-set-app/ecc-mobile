import { CreateReportInput, GeneralReportInputSchema, ReportView, TargetedReportInputSchema } from './report';
import { safeMultiLineText, safeOneLineText } from './safe-text';
import { CreateSupportRequestInputSchema } from './support';

const GENERAL = {
  subjectType: 'GENERAL',
  reason: 'SUSPICIOUS_CASTING',
  notes: 'A casting call asked me to pay for an audition slot.',
  consents: [{ kind: 'REPORT_GOOD_FAITH', version: '2026-12-21' }],
};

describe('CreateReportInput', () => {
  it('takes a targeted report exactly as before', () => {
    const targeted = { subjectType: 'PRODUCER_PROFILE', subjectId: 'p1', reason: 'SPAM', notes: ' hi ' };
    expect(CreateReportInput.parse(targeted)).toEqual({ ...targeted, notes: 'hi' });
    expect(CreateReportInput.safeParse({ subjectType: 'PROJECT', subjectId: 'p1', reason: 'OTHER' }).success).toBe(
      true,
    );
    expect(TargetedReportInputSchema.safeParse({ subjectType: 'PROJECT', reason: 'OTHER' }).success).toBe(false);
  });

  it('keeps the two GENERAL-only reasons off targeted reports', () => {
    for (const reason of ['SUSPICIOUS_CASTING', 'PRIVACY_CONCERN']) {
      expect(CreateReportInput.safeParse({ subjectType: 'MESSAGE', subjectId: 'm1', reason }).success).toBe(false);
    }
  });

  it('takes a GENERAL report with notes and the tick, and no subjectId at all', () => {
    expect(CreateReportInput.safeParse(GENERAL).success).toBe(true);
    expect(GeneralReportInputSchema.safeParse({ ...GENERAL, subjectId: null }).success).toBe(false);
    expect(GeneralReportInputSchema.safeParse({ ...GENERAL, reason: 'SPAM' }).success).toBe(false);
    expect(GeneralReportInputSchema.safeParse({ ...GENERAL, consents: [] }).success).toBe(false);
    expect(GeneralReportInputSchema.safeParse({ ...GENERAL, notes: 'too short' }).success).toBe(false);
    expect(GeneralReportInputSchema.safeParse({ ...GENERAL, notes: '\u200B'.repeat(20) }).success).toBe(false);
  });
});

describe('ReportView', () => {
  it('reads a GENERAL report with no subject', () => {
    const view = {
      id: 'r1',
      subjectType: 'GENERAL',
      subjectId: null,
      reason: 'PRIVACY_CONCERN',
      notes: 'Someone shared my number [hidden]',
      flagged: true,
      status: 'OPEN',
      priority: 'NORMAL',
      createdAt: '2026-12-22T10:00:00.000Z',
      resolvedAt: null,
      resolutionNote: null,
    };
    expect(ReportView.safeParse(view).success).toBe(true);
    expect(ReportView.safeParse({ ...view, subjectType: 'PROJECT', subjectId: 'p1', reason: 'SPAM' }).success).toBe(
      true,
    );
  });
});

describe('safe text', () => {
  it('one line: breaks and tabs become spaces, invisibles go', () => {
    expect(safeOneLineText(' a\r\nb\tc\u202E\u200Bd\uFEFF ')).toBe('a b cd');
  });

  it('multi-line: every break becomes LF, other controls go', () => {
    expect(safeMultiLineText('a\r\nb\rc\u2028d\u2029e\u0007\u00AD\t f ')).toBe('a\nb\nc\nd\ne  f');
  });

  it('bounds a support request after the clean-up', () => {
    expect(CreateSupportRequestInputSchema.safeParse({ subject: 'Hi\u200B\u200B', message: 'm'.repeat(10) }).success).toBe(
      false,
    );
    expect(CreateSupportRequestInputSchema.parse({ subject: ' Upload\nstuck ', message: 'The upload stops.' })).toEqual({
      subject: 'Upload stuck',
      message: 'The upload stops.',
    });
  });
});
