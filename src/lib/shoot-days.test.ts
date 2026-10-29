import {
  buildScheduleEditPatch,
  buildSchedulePatch,
  earliestShootIso,
  groupConsecutiveDays,
  rangeToShootDays,
  scheduleFormFromProject,
  shootDaysToRange,
  switchShootMode,
  toggleShootDay,
  type ShootScheduleForm,
} from './shoot-days';
import { UpdateProjectInput } from '../shared/dto/project';

const RANGE_FORM: ShootScheduleForm = {
  mode: 'RANGE',
  shootStart: '2027-03-01T00:00:00.000Z',
  shootEnd: '2027-03-03T00:00:00.000Z',
  shootDays: [],
};

describe('toggleShootDay', () => {
  it('adds a day in sorted position', () => {
    expect(toggleShootDay(['2027-03-05'], '2027-03-01')).toEqual({
      days: ['2027-03-01', '2027-03-05'],
      capped: false,
    });
  });

  it('removes a day that is already chosen', () => {
    expect(toggleShootDay(['2027-03-01', '2027-03-05'], '2027-03-01').days).toEqual(['2027-03-05']);
  });

  it('refuses to add past the cap but still allows removal', () => {
    const full = ['2027-03-01', '2027-03-02'];
    expect(toggleShootDay(full, '2027-03-09', 2)).toEqual({
      days: full,
      capped: true,
    });
    expect(toggleShootDay(full, '2027-03-02', 2).days).toEqual(['2027-03-01']);
  });
});

describe('carry-over', () => {
  it('expands a range into its days', () => {
    expect(rangeToShootDays(RANGE_FORM.shootStart, RANGE_FORM.shootEnd)).toEqual([
      '2027-03-01',
      '2027-03-02',
      '2027-03-03',
    ]);
  });

  it('caps a long range at 60 days', () => {
    const days = rangeToShootDays('2027-01-01T00:00:00.000Z', '2027-12-31T00:00:00.000Z');
    expect(days).toHaveLength(60);
    expect(days[0]).toBe('2027-01-01');
  });

  it('returns nothing for an unset range', () => {
    expect(rangeToShootDays(null, null)).toEqual([]);
  });

  it('spans first..last day when going back to a range', () => {
    expect(shootDaysToRange(['2027-03-09', '2027-03-02'])).toEqual({
      shootStart: '2027-03-02T00:00:00.000Z',
      shootEnd: '2027-03-09T00:00:00.000Z',
    });
    expect(shootDaysToRange([])).toBeNull();
  });

  it('RANGE → DAYS → RANGE round-trips', () => {
    const days = switchShootMode(RANGE_FORM, 'DAYS');
    expect(days.mode).toBe('DAYS');
    expect(days.shootDays).toEqual(['2027-03-01', '2027-03-02', '2027-03-03']);
    const back = switchShootMode(days, 'RANGE');
    expect(back.shootStart).toBe(RANGE_FORM.shootStart);
    expect(back.shootEnd).toBe(RANGE_FORM.shootEnd);
  });

  it('keeps previously chosen days when the range is empty', () => {
    const form: ShootScheduleForm = {
      mode: 'RANGE',
      shootStart: null,
      shootEnd: null,
      shootDays: ['2027-04-01'],
    };
    expect(switchShootMode(form, 'DAYS').shootDays).toEqual(['2027-04-01']);
  });

  it('is a no-op for the current mode', () => {
    expect(switchShootMode(RANGE_FORM, 'RANGE')).toBe(RANGE_FORM);
  });
});

describe('earliestShootIso', () => {
  it('is shootStart in RANGE and the first day in DAYS', () => {
    expect(earliestShootIso(RANGE_FORM)).toBe(RANGE_FORM.shootStart);
    expect(
      earliestShootIso({
        ...RANGE_FORM,
        mode: 'DAYS',
        shootDays: ['2027-05-09', '2027-05-02'],
      }),
    ).toBe('2027-05-02T00:00:00.000Z');
  });
});

describe('buildSchedulePatch', () => {
  it('sends RANGE with the window', () => {
    expect(buildSchedulePatch(RANGE_FORM)).toEqual({
      shootMode: 'RANGE',
      shootStart: RANGE_FORM.shootStart,
      shootEnd: RANGE_FORM.shootEnd,
    });
  });

  it('sends DAYS with only the days, and the schema derives the window', () => {
    const patch = buildSchedulePatch({
      ...RANGE_FORM,
      mode: 'DAYS',
      shootDays: ['2099-01-09', '2099-01-02'],
    });
    expect(patch).toEqual({
      shootMode: 'DAYS',
      shootDays: ['2099-01-02', '2099-01-09'],
    });
    const parsed = UpdateProjectInput.safeParse(patch);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.shootStart).toBe('2099-01-02T00:00:00.000Z');
      expect(parsed.data.shootEnd).toBe('2099-01-09T00:00:00.000Z');
    }
  });

  it('falls back to an empty RANGE when DAYS has nothing picked', () => {
    expect(buildSchedulePatch({ ...RANGE_FORM, mode: 'DAYS', shootDays: [] })).toEqual({
      shootMode: 'RANGE',
      shootStart: null,
      shootEnd: null,
    });
  });
});

describe('groupConsecutiveDays', () => {
  it('merges adjacent days, across a month boundary too', () => {
    expect(groupConsecutiveDays(['2027-03-31', '2027-04-01', '2027-04-05', '2027-03-30'])).toEqual([
      { start: '2027-03-30', end: '2027-04-01' },
      { start: '2027-04-05', end: '2027-04-05' },
    ]);
  });
});

describe('scheduleFormFromProject', () => {
  it('seeds DAYS and ignores stray days on a RANGE project', () => {
    expect(
      scheduleFormFromProject({
        shootMode: 'DAYS',
        shootDays: ['2027-01-03', '2027-01-01'],
        shootStart: '2027-01-01T00:00:00.000Z',
        shootEnd: '2027-01-03T00:00:00.000Z',
      }).shootDays,
    ).toEqual(['2027-01-01', '2027-01-03']);
    expect(
      scheduleFormFromProject({
        shootMode: 'RANGE',
        shootDays: ['2027-01-03'],
        shootStart: null,
        shootEnd: null,
      }).shootDays,
    ).toEqual([]);
  });
});

describe('buildScheduleEditPatch', () => {
  const loadedRange = {
    shootMode: 'RANGE' as const,
    shootDays: [],
    shootStart: '2026-10-20T00:00:00.000Z',
    shootEnd: '2026-11-05T00:00:00.000Z',
    applyDeadline: '2026-10-15T00:00:00.000Z',
  };
  const loadedDays = {
    shootMode: 'DAYS' as const,
    shootDays: ['2026-10-20', '2026-11-02'],
    shootStart: '2026-10-20T00:00:00.000Z',
    shootEnd: '2026-11-02T00:00:00.000Z',
    applyDeadline: '2026-10-15T00:00:00.000Z',
  };

  it('sends no schedule fields when nothing about the schedule changed', () => {
    const form = scheduleFormFromProject(loadedRange);
    expect(buildScheduleEditPatch(form, loadedRange.applyDeadline, loadedRange)).toEqual({});
  });

  it('sends no schedule fields for an untouched DAYS project', () => {
    const form = scheduleFormFromProject(loadedDays);
    expect(buildScheduleEditPatch(form, loadedDays.applyDeadline, loadedDays)).toEqual({});
  });

  it('treats the same instant in another ISO spelling as unchanged', () => {
    const form = { ...scheduleFormFromProject(loadedRange), shootEnd: '2026-11-05T00:00:00Z' };
    expect(buildScheduleEditPatch(form, '2026-10-15T00:00:00Z', loadedRange)).toEqual({});
  });

  it('sends only the moved bound (with the mode) on a RANGE project', () => {
    const form = { ...scheduleFormFromProject(loadedRange), shootEnd: '2026-11-09T00:00:00.000Z' };
    expect(buildScheduleEditPatch(form, loadedRange.applyDeadline, loadedRange)).toEqual({
      shootMode: 'RANGE',
      shootEnd: '2026-11-09T00:00:00.000Z',
    });
  });

  it('sends the deadline only when it changed', () => {
    const form = scheduleFormFromProject(loadedRange);
    expect(buildScheduleEditPatch(form, '2026-10-18T00:00:00.000Z', loadedRange)).toEqual({
      applyDeadline: '2026-10-18T00:00:00.000Z',
    });
    expect(buildScheduleEditPatch(form, null, loadedRange)).toEqual({ applyDeadline: null });
  });

  it('sends mode + the full day list when DAYS changed', () => {
    const form = { ...scheduleFormFromProject(loadedDays), shootDays: ['2026-11-02', '2026-11-04', '2026-10-20'] };
    expect(buildScheduleEditPatch(form, loadedDays.applyDeadline, loadedDays)).toEqual({
      shootMode: 'DAYS',
      shootDays: ['2026-10-20', '2026-11-02', '2026-11-04'],
    });
  });

  it('sends the whole new schedule when the mode flips', () => {
    const form = switchShootMode(scheduleFormFromProject(loadedDays), 'RANGE');
    expect(buildScheduleEditPatch(form, loadedDays.applyDeadline, loadedDays)).toEqual({
      shootMode: 'RANGE',
      shootStart: '2026-10-20T00:00:00.000Z',
      shootEnd: '2026-11-02T00:00:00.000Z',
    });
  });
});
