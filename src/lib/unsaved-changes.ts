// =============================================================================
// Unsaved changes — the rules behind "Discard your changes?" (the
// useDiscardGuard hook, src/design/use-discard-guard.ts, asks it).
// -----------------------------------------------------------------------------
// A form is dirty when what is typed differs from what was loaded. Forms
// hold Sets (a role's dialects), which JSON.stringify writes as {} — so two
// different picks would compare equal. formSnapshot writes a Set as its
// sorted values instead (a Date as its ISO string), sorts object keys and
// drops undefined ones, so the comparison is about the values only.
// =============================================================================

function normalise(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Set) {
    return [...value].map(normalise).sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1));
  }
  if (value instanceof Map) {
    return normalise(Object.fromEntries(value));
  }
  if (Array.isArray(value)) return value.map(normalise);
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(record)
        .filter((key) => record[key] !== undefined)
        .sort()
        .map((key) => [key, normalise(record[key])]),
    );
  }
  return value;
}

/** A stable string for a form's values: equal strings, equal forms. */
export function formSnapshot(value: unknown): string {
  return JSON.stringify(normalise(value)) ?? 'undefined';
}

/** Whether a form differs from the one it was loaded as. Nothing loaded yet is never dirty. */
export function isFormDirty<T>(loaded: T | null | undefined, current: T | null | undefined): boolean {
  if (loaded === null || loaded === undefined || current === null || current === undefined) return false;
  return formSnapshot(loaded) !== formSnapshot(current);
}

export interface DiscardGuardState {
  /** False while the screen is loading or failed to load: Back just goes back. */
  readonly enabled: boolean;
  /** Only the screen on top asks; one further down is removed on purpose. */
  readonly focused: boolean;
  /** Set once the screen is leaving on purpose (a save, Discard, sign-out). */
  readonly released: boolean;
  readonly dirty: boolean;
  /** A save in flight: leaving is held (silently) until it settles. */
  readonly busy: boolean;
}

export const DISCARD_GUARD = {
  /** Leaving goes ahead. */
  OFF: 'off',
  /** Leaving is held and the question is asked. */
  ASK: 'ask',
  /** Leaving is held without a question: a save is in flight. */
  HOLD: 'hold',
} as const satisfies Record<string, string>;

export type DiscardGuard = (typeof DISCARD_GUARD)[keyof typeof DISCARD_GUARD];

export function discardGuard(state: DiscardGuardState): DiscardGuard {
  if (!state.enabled || !state.focused || state.released) return DISCARD_GUARD.OFF;
  if (state.busy) return DISCARD_GUARD.HOLD;
  return state.dirty ? DISCARD_GUARD.ASK : DISCARD_GUARD.OFF;
}
