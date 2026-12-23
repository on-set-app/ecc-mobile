import {
  bookingDetailActions,
  detailFactCells,
  FACTS_ROW_STACK_FONT_SCALE,
  factsRowStacks,
  roleDetailActions,
  roleMatchNote,
  shootFact,
  shootFactLine,
  talentShootSteps,
  withKeptProducerPhone,
  WITHDRAWABLE_APPLICATION_STATUSES,
} from './detail-layout';

const NOW = new Date(2026, 11, 19, 12);

describe('shootFact', () => {
  it('counts every day of a range, both ends included', () => {
    const fact = shootFact(
      {
        shootMode: 'RANGE',
        shootDays: [],
        shootStart: new Date(2027, 0, 12, 9).toISOString(),
        shootEnd: new Date(2027, 0, 14, 18).toISOString(),
      },
      'en',
      NOW,
    );
    expect(fact?.days).toBe(3);
    expect(fact?.span).toMatch(/12.*14/);
  });

  it('lists separate shoot days with gaps one by one, never as a span', () => {
    const fact = shootFact(
      {
        shootMode: 'DAYS',
        shootDays: ['2026-12-28', '2026-12-21', '2026-12-24', '2026-12-21'],
        shootStart: '2026-12-21T00:00:00.000Z',
        shootEnd: '2026-12-28T00:00:00.000Z',
      },
      'en',
      NOW,
    );
    expect(fact).toEqual({ span: '21, 24, 28 Dec', days: 3 });
    expect(fact?.span).not.toMatch(/[–-]/);
  });

  it('lists every day with gaps however many there are, with no count in the value', () => {
    const days = ['2026-12-21', '2026-12-23', '2026-12-25', '2026-12-27', '2026-12-29', '2027-01-02'];
    const fact = shootFact({ shootMode: 'DAYS', shootDays: days, shootStart: null, shootEnd: null }, 'en', NOW);
    expect(fact?.days).toBe(6);
    expect(fact?.span).not.toMatch(/days/);
    for (const d of ['21', '23', '25', '27', '29', '2 Jan']) expect(fact?.span).toContain(d);
  });

  it('reads separate days that run without a gap as their span', () => {
    const fact = shootFact(
      { shootMode: 'DAYS', shootDays: ['2026-12-23', '2026-12-21', '2026-12-22'], shootStart: null, shootEnd: null },
      'en',
      NOW,
    );
    expect(fact?.days).toBe(3);
    expect(fact?.span).toMatch(/21\s*–\s*23/);
  });

  it('ignores stray shootDays on a RANGE shoot and counts the range', () => {
    const fact = shootFact(
      {
        shootMode: 'RANGE',
        shootDays: ['2026-12-21', '2026-12-28'],
        shootStart: new Date(2026, 11, 21, 9).toISOString(),
        shootEnd: new Date(2026, 11, 24, 18).toISOString(),
      },
      'en',
      NOW,
    );
    expect(fact?.days).toBe(4);
    expect(fact?.span).toMatch(/21\s*–\s*24/);
  });

  it('says one day for a single listed day, with the date alone', () => {
    const fact = shootFact(
      { shootMode: 'DAYS', shootDays: ['2026-12-21'], shootStart: null, shootEnd: null },
      'en',
      NOW,
    );
    expect(fact).toEqual({ span: expect.stringMatching(/21/), days: 1 });
    expect(fact?.span).not.toMatch(/–/);
  });

  it('gives no count for a window with no end, and no cell with no dates', () => {
    const open = shootFact(
      { shootMode: 'RANGE', shootDays: [], shootStart: new Date(2026, 11, 21).toISOString(), shootEnd: null },
      'en',
      NOW,
    );
    expect(open?.days).toBeNull();
    expect(shootFact({ shootMode: 'RANGE', shootDays: [], shootStart: null, shootEnd: null }, 'en', NOW)).toBeNull();
    expect(shootFact({ shootStart: 'not a date', shootEnd: null }, 'en', NOW)).toBeNull();
  });

  it('writes Latin digits in Arabic too', () => {
    const fact = shootFact(
      { shootMode: 'DAYS', shootDays: ['2026-12-21', '2026-12-22'], shootStart: null, shootEnd: null },
      'ar',
      NOW,
    );
    expect(fact?.span).toMatch(/21/);
    expect(fact?.span).not.toMatch(/[٠-٩]/);
  });
});

describe('factsRowStacks', () => {
  it('keeps the cells side by side up to the threshold and stacks them from it', () => {
    expect(factsRowStacks(1)).toBe(false);
    expect(factsRowStacks(1.3)).toBe(false);
    expect(factsRowStacks(FACTS_ROW_STACK_FONT_SCALE)).toBe(true);
    expect(factsRowStacks(2.4)).toBe(true);
  });

  it('keeps the side-by-side row for a broken scale', () => {
    expect(factsRowStacks(Number.NaN)).toBe(false);
    expect(factsRowStacks(Number.POSITIVE_INFINITY)).toBe(false);
  });
});

describe('detailFactCells', () => {
  const t = (key: string, options?: Record<string, unknown>) =>
    options ? `${key}:${JSON.stringify(options)}` : key;

  it('reads Pay, Shoot dates, Where, with the day count under the dates', () => {
    expect(
      detailFactCells({ pay: 'EGP 4,000', shoot: { span: '12–14 Jan', days: 3 }, place: 'Giza' }, t),
    ).toEqual([
      { key: 'pay', label: 'bookings.payLabel', value: 'EGP 4,000' },
      {
        key: 'shoot',
        label: 'bookings.shootDatesLabel',
        value: '12–14 Jan',
        caption: 'roles.shootDaysCount:{"count":3}',
      },
      { key: 'where', label: 'offerCard.whereLabel', value: 'Giza' },
    ]);
  });

  it('leaves out what is not known, and the caption with no day count', () => {
    expect(detailFactCells({ pay: null, shoot: { span: '12 Jan', days: null }, place: '' }, t)).toEqual([
      { key: 'shoot', label: 'bookings.shootDatesLabel', value: '12 Jan' },
    ]);
    expect(detailFactCells({ pay: null, shoot: null, place: null }, t)).toEqual([]);
  });
});

describe('roleDetailActions', () => {
  it('offers Apply only while the role is open', () => {
    expect(roleDetailActions({ applyState: 'open', myApplicationStatus: null, applicationId: null }).primary).toBe('apply');
    expect(roleDetailActions({ applyState: 'ended', myApplicationStatus: null, applicationId: null }).primary).toBe('ended');
    expect(roleDetailActions({ applyState: 'deadlinePassed', myApplicationStatus: null, applicationId: null }).primary).toBe(
      'closed',
    );
    expect(roleDetailActions({ applyState: 'closed', myApplicationStatus: null, applicationId: null }).primary).toBe(
      'unavailable',
    );
    expect(
      roleDetailActions({ applyState: 'applied', myApplicationStatus: 'BOOKED', applicationId: 'a1' }).primary,
    ).toBe('applied');
  });

  it('offers Withdraw for a live application whose id was handed over', () => {
    for (const status of WITHDRAWABLE_APPLICATION_STATUSES) {
      expect(roleDetailActions({ applyState: 'applied', myApplicationStatus: status, applicationId: 'a1' }).canWithdraw).toBe(
        true,
      );
      expect(roleDetailActions({ applyState: 'applied', myApplicationStatus: status, applicationId: undefined }).canWithdraw).toBe(
        false,
      );
    }
    for (const status of ['BOOKED', 'REJECTED', 'WITHDRAWN']) {
      expect(roleDetailActions({ applyState: 'applied', myApplicationStatus: status, applicationId: 'a1' }).canWithdraw).toBe(
        false,
      );
    }
    expect(roleDetailActions({ applyState: 'open', myApplicationStatus: null, applicationId: 'a1' }).canWithdraw).toBe(false);
  });
});

describe('roleMatchNote', () => {
  const ahead = new Date(2026, 11, 30, 12).toISOString();
  const past = new Date(2026, 11, 1, 12).toISOString();

  it('shows the tier only while the talent can apply', () => {
    expect(roleMatchNote({ applyState: 'open', tier: 'STRONG', applyDeadline: null, now: NOW })).toEqual({
      tier: 'STRONG',
      applyBy: null,
    });
    expect(roleMatchNote({ applyState: 'applied', tier: 'STRONG', applyDeadline: null, now: NOW })).toBeNull();
    expect(roleMatchNote({ applyState: 'open', tier: 'NONE', applyDeadline: null, now: NOW })).toBeNull();
  });

  it('shows the apply-by date while it is ahead, with or without a tier', () => {
    expect(roleMatchNote({ applyState: 'open', tier: 'NONE', applyDeadline: ahead, now: NOW })).toEqual({
      tier: null,
      applyBy: ahead,
    });
    expect(roleMatchNote({ applyState: 'applied', tier: 'GOOD', applyDeadline: ahead, now: NOW })).toEqual({
      tier: null,
      applyBy: ahead,
    });
    expect(roleMatchNote({ applyState: 'deadlinePassed', tier: 'GOOD', applyDeadline: past, now: NOW })).toBeNull();
  });
});

describe('bookingDetailActions', () => {
  const base = { shootStart: null, shootEnd: null, now: NOW } as const;

  it('gives the talent Accept in the bar and Decline in the page on an offer', () => {
    expect(bookingDetailActions({ ...base, status: 'ISSUED', viewer: 'TALENT', closed: false })).toEqual({
      primary: { action: 'accept' },
      decline: true,
      more: false,
    });
    for (const status of ['ACCEPTED', 'DECLINED', 'CANCELLED', 'COMPLETED'] as const) {
      expect(bookingDetailActions({ ...base, status, viewer: 'TALENT', closed: false })).toEqual({
        primary: null,
        decline: false,
        more: false,
      });
    }
  });

  it('gives the producer Mark complete once accepted, waiting for the shoot to end', () => {
    const soon = bookingDetailActions({
      ...base,
      status: 'ACCEPTED',
      viewer: 'PRODUCER',
      closed: false,
      shootEnd: new Date(2026, 11, 25).toISOString(),
    });
    expect(soon.primary).toEqual({ action: 'complete', tooEarly: true, shootEnd: expect.any(String) });
    expect(soon.more).toBe(true);
    const done = bookingDetailActions({
      ...base,
      status: 'ACCEPTED',
      viewer: 'PRODUCER',
      closed: false,
      shootStart: new Date(2026, 11, 1).toISOString(),
    });
    expect(done.primary).toEqual({ action: 'complete', tooEarly: false, shootEnd: expect.any(String) });
    expect(bookingDetailActions({ ...base, status: 'ACCEPTED', viewer: 'PRODUCER', closed: false }).primary).toEqual({
      action: 'complete',
      tooEarly: false,
      shootEnd: null,
    });
  });

  it('keeps Cancel behind "…" for the producer while the booking is live', () => {
    expect(bookingDetailActions({ ...base, status: 'ISSUED', viewer: 'PRODUCER', closed: false })).toEqual({
      primary: null,
      decline: false,
      more: true,
    });
    expect(bookingDetailActions({ ...base, status: 'COMPLETED', viewer: 'PRODUCER', closed: false }).more).toBe(false);
  });

  it('gives an admin no actions', () => {
    for (const status of ['ISSUED', 'ACCEPTED'] as const) {
      expect(bookingDetailActions({ ...base, status, viewer: 'ADMIN', closed: false })).toEqual({
        primary: null,
        decline: false,
        more: false,
      });
    }
  });

  it('shows nothing on a closed booking', () => {
    for (const viewer of ['TALENT', 'PRODUCER'] as const) {
      for (const status of ['ISSUED', 'ACCEPTED'] as const) {
        expect(bookingDetailActions({ ...base, status, viewer, closed: true })).toEqual({
          primary: null,
          decline: false,
          more: false,
        });
      }
    }
  });
});

describe('shootFactLine', () => {
  const t = (key: string, opts?: Record<string, unknown>): string =>
    key === 'roles.shootDaysCount' ? `${String(opts?.count)} days` : key;
  it('adds the day count when it is known', () => {
    expect(shootFactLine({ span: '12–14 Jan', days: 3 }, t)).toBe('12–14 Jan · 3 days');
    expect(shootFactLine({ span: 'From 12 Jan', days: null }, t)).toBe('From 12 Jan');
  });
});

describe('talentShootSteps', () => {
  const role = (shootStart: string | null, shootEnd: string | null) =>
    ({ shootStart, shootEnd }) as never;
  const accepted = {
    status: 'ACCEPTED',
    role: null,
    talentAttendanceConfirmedAt: null,
    talentCompletedAt: null,
  } as const;

  it('offers both on an accepted booking without dates', () => {
    expect(talentShootSteps({ booking: accepted, closed: false, now: NOW })).toEqual({
      confirmAttendance: true,
      markDone: true,
    });
  });

  it('hides both when an older server leaves the keys out', () => {
    const { talentAttendanceConfirmedAt: _a, talentCompletedAt: _c, ...older } = accepted;
    expect(talentShootSteps({ booking: older, closed: false, now: NOW })).toEqual({
      confirmAttendance: false,
      markDone: false,
    });
  });

  it('hides both off ACCEPTED and on a closed booking', () => {
    for (const status of ['ISSUED', 'DECLINED', 'CANCELLED', 'COMPLETED'] as const) {
      expect(talentShootSteps({ booking: { ...accepted, status }, closed: false, now: NOW })).toEqual({
        confirmAttendance: false,
        markDone: false,
      });
    }
    expect(talentShootSteps({ booking: accepted, closed: true, now: NOW })).toEqual({
      confirmAttendance: false,
      markDone: false,
    });
  });

  it('drops each once it is done', () => {
    const done = {
      ...accepted,
      talentAttendanceConfirmedAt: '2026-12-02T09:00:00.000Z',
      talentCompletedAt: '2026-12-18T09:00:00.000Z',
    };
    expect(talentShootSteps({ booking: done, closed: false, now: NOW })).toEqual({
      confirmAttendance: false,
      markDone: false,
    });
  });

  it('waits for the last shoot day to end, as the producer does', () => {
    const upcoming = { ...accepted, role: role(new Date(2026, 11, 18).toISOString(), new Date(2026, 11, 25).toISOString()) };
    expect(talentShootSteps({ booking: upcoming, closed: false, now: NOW }).markDone).toBe(false);
    expect(talentShootSteps({ booking: upcoming, closed: false, now: NOW }).confirmAttendance).toBe(true);
    const today = { ...accepted, role: role(new Date(2026, 11, 19).toISOString(), null) };
    expect(talentShootSteps({ booking: today, closed: false, now: NOW }).markDone).toBe(false);
    const over = { ...accepted, role: role(new Date(2026, 11, 10).toISOString(), new Date(2026, 11, 12).toISOString()) };
    expect(talentShootSteps({ booking: over, closed: false, now: NOW }).markDone).toBe(true);
  });
});

describe('withKeptProducerPhone', () => {
  const booking = { id: 'b1', status: 'ACCEPTED' } as never as Parameters<typeof withKeptProducerPhone>[0];

  it('keeps the phone on screen when the answer leaves it out', () => {
    const previous = { ...booking, producerPhone: '+201001234567' };
    const updated = { ...booking, talentAttendanceConfirmedAt: '2026-12-20T09:00:00.000Z' };
    expect(withKeptProducerPhone(previous, updated)).toEqual({ ...updated, producerPhone: '+201001234567' });
  });

  it('takes the answer when it carries the key, even as null', () => {
    const previous = { ...booking, producerPhone: '+201001234567' };
    const updated = { ...booking, producerPhone: null };
    expect(withKeptProducerPhone(previous, updated)).toBe(updated);
  });

  it('adds nothing when no phone was on screen', () => {
    const updated = { ...booking, talentCompletedAt: '2026-12-20T09:00:00.000Z' };
    expect(withKeptProducerPhone(booking, updated)).toBe(updated);
  });
});
