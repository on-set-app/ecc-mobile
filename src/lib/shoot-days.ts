import { SHOOT_DAYS_MAX, normalizeShootDays, shootDayToIso } from '../shared/dto/project';
import { ShootModes, type ShootMode } from '../shared/enums';

import { addDays, expandRange } from './calendar-days';

// =============================================================================
// Shoot schedule form logic (production round 1, decision 3).
// -----------------------------------------------------------------------------
// The logistics step lets a producer describe a shoot two ways: a continuous
// RANGE (every day start..end) or separate DAYS (an explicit list). This
// module owns the pure parts — toggling a day, carrying a selection over when
// the producer flips the mode, and turning the form into exactly the fields
// the UpdateProjectInput contract expects. Days are `YYYY-MM-DD` strings and
// never become instants (see calendar-days.ts for why).
// =============================================================================

export interface ShootScheduleForm {
  mode: ShootMode;
  /** ISO datetimes, as the DateRangeField emits them. RANGE only. */
  shootStart: string | null;
  shootEnd: string | null;
  /** Sorted, unique `YYYY-MM-DD`. DAYS only. */
  shootDays: string[];
}

export interface ToggleResult {
  days: string[];
  /** True when the tap was refused because the list is already full. */
  capped: boolean;
}

/** Add or remove `day`. Adding past `max` is refused, not truncated. */
export function toggleShootDay(
  days: readonly string[],
  day: string,
  max: number = SHOOT_DAYS_MAX,
): ToggleResult {
  if (days.includes(day)) {
    return { days: days.filter((d) => d !== day), capped: false };
  }
  if (days.length >= max) return { days: [...days], capped: true };
  return { days: normalizeShootDays([...days, day]), capped: false };
}

function isoDay(iso: string | null | undefined): string | null {
  return iso ? iso.slice(0, 10) : null;
}

/** Every day of a range, capped at `max` (the first `max` days win). */
export function rangeToShootDays(
  startIso: string | null | undefined,
  endIso: string | null | undefined,
  max: number = SHOOT_DAYS_MAX,
): string[] {
  const start = isoDay(startIso);
  const end = isoDay(endIso) ?? start;
  if (!start || !end) return [];
  return expandRange(start, end).slice(0, max);
}

/** The window a list of days spans, in the DateField ISO encoding. */
export function shootDaysToRange(
  days: readonly string[],
): { shootStart: string; shootEnd: string } | null {
  if (days.length === 0) return null;
  const sorted = normalizeShootDays(days);
  return {
    shootStart: shootDayToIso(sorted[0]),
    shootEnd: shootDayToIso(sorted[sorted.length - 1]),
  };
}

/**
 * Flip the mode, carrying the selection across so a producer who changes
 * their mind does not start over: RANGE → DAYS fills each day of the range;
 * DAYS → RANGE spans first..last. The other side is kept if the source is
 * empty, so toggling back and forth never loses data.
 */
export function switchShootMode(form: ShootScheduleForm, next: ShootMode): ShootScheduleForm {
  if (form.mode === next) return form;
  if (next === ShootModes.Days) {
    const carried = rangeToShootDays(form.shootStart, form.shootEnd);
    return {
      ...form,
      mode: next,
      shootDays: carried.length > 0 ? carried : form.shootDays,
    };
  }
  const range = shootDaysToRange(form.shootDays);
  return range ? { ...form, mode: next, ...range } : { ...form, mode: next };
}

/** The day applications must close by: shootStart, or the first chosen day. */
export function earliestShootIso(form: ShootScheduleForm): string | null {
  if (form.mode === ShootModes.Days) {
    return shootDaysToRange(form.shootDays)?.shootStart ?? null;
  }
  return form.shootStart;
}

/**
 * Exactly the schedule fields the contract expects. shootMode is always sent:
 * the server refuses a window patch on a DAYS project without it, and RANGE
 * is what clears stored days. DAYS omits shootStart/shootEnd — the schema
 * derives them from the days.
 */
export type SchedulePatch =
  | { shootMode: 'RANGE'; shootStart: string | null; shootEnd: string | null }
  | { shootMode: 'DAYS'; shootDays: string[] };

export function buildSchedulePatch(form: ShootScheduleForm): SchedulePatch {
  if (form.mode === ShootModes.Days) {
    if (form.shootDays.length === 0) {
      // No days picked yet = no schedule. RANGE with nulls is the only way
      // to say "unknown" without tripping "DAYS requires shootDays".
      return { shootMode: ShootModes.Range, shootStart: null, shootEnd: null };
    }
    return {
      shootMode: ShootModes.Days,
      shootDays: normalizeShootDays(form.shootDays),
    };
  }
  return {
    shootMode: ShootModes.Range,
    shootStart: form.shootStart ?? null,
    shootEnd: form.shootEnd ?? null,
  };
}

/** Group days into consecutive runs — the compact summary renders these. */
export function groupConsecutiveDays(days: readonly string[]): { start: string; end: string }[] {
  return normalizeShootDays(days).reduce<{ start: string; end: string }[]>((runs, day) => {
    const last = runs[runs.length - 1];
    if (last && addDays(last.end, 1) === day) {
      return [...runs.slice(0, -1), { start: last.start, end: day }];
    }
    return [...runs, { start: day, end: day }];
  }, []);
}

/** Seed the form from a stored project. */
export function scheduleFormFromProject(project: {
  shootMode: ShootMode;
  shootDays: readonly string[];
  shootStart: string | null;
  shootEnd: string | null;
}): ShootScheduleForm {
  return {
    mode: project.shootMode,
    shootStart: project.shootStart,
    shootEnd: project.shootEnd,
    shootDays: project.shootMode === ShootModes.Days ? normalizeShootDays(project.shootDays) : [],
  };
}

/** The schedule as last loaded from the server (a ProjectView subset). */
export interface LoadedSchedule {
  shootMode: ShootMode;
  shootDays: readonly string[];
  shootStart: string | null;
  shootEnd: string | null;
  applyDeadline: string | null;
}

export type ScheduleEditPatch = Partial<{
  shootMode: ShootMode;
  shootDays: string[];
  shootStart: string | null;
  shootEnd: string | null;
  applyDeadline: string | null;
}>;

/** Two ISO values naming the same moment, whatever their spelling. */
export function sameInstant(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return (a ?? null) === (b ?? null);
  return new Date(a).getTime() === new Date(b).getTime();
}

/**
 * The schedule part of an edit to an existing project: only what changed
 * against what was loaded. Re-sending an unchanged shootStart fails "cannot
 * be in the past" once the shoot has started, and an unchanged deadline is
 * not re-judged by the server (SET1-CONTRACT §G "On update") — so saving
 * just an address on a live call must not carry them.
 *
 *   - a mode flip or a changed DAYS list sends the full buildSchedulePatch
 *     (the contract: shootDays needs shootMode; DAYS needs the days);
 *   - RANGE → RANGE sends shootMode plus only the moved bound(s);
 *   - applyDeadline is sent only when it moved.
 */
export function buildScheduleEditPatch(
  form: ShootScheduleForm,
  applyDeadline: string | null,
  loaded: LoadedSchedule,
): ScheduleEditPatch {
  const next = buildSchedulePatch(form);
  const deadline = sameInstant(applyDeadline, loaded.applyDeadline) ? {} : { applyDeadline };

  if (next.shootMode !== loaded.shootMode) return { ...next, ...deadline };

  if (next.shootMode === ShootModes.Days) {
    const unchanged = next.shootDays.join(',') === normalizeShootDays(loaded.shootDays).join(',');
    return unchanged ? deadline : { ...next, ...deadline };
  }

  const bounds: ScheduleEditPatch = {
    ...(sameInstant(next.shootStart, loaded.shootStart) ? {} : { shootStart: next.shootStart }),
    ...(sameInstant(next.shootEnd, loaded.shootEnd) ? {} : { shootEnd: next.shootEnd }),
  };
  if (Object.keys(bounds).length === 0) return deadline;
  return { shootMode: next.shootMode, ...bounds, ...deadline };
}
