import type { SkillPick } from '../shared/dto/talent';

// =============================================================================
// The skills draft — the picks Edit profile is holding while its Skills page
// is open. Pure; the app's one instance is src/store/skills-draft.ts.
// -----------------------------------------------------------------------------
// Edit profile saves everything in one PATCH. Its skills are picked on their
// own pushed page, so the picks live here between the two screens:
//   Edit profile loads   → start(picks)   (the profile's picks)
//   the Skills page      → read / set     (every tick and level)
//   Edit profile reads   → read           (the draft wins over its form)
//   Edit profile leaves  → clear()        (saved or thrown away)
// Nothing is written to the server from here; the Save on Edit profile
// sends the picks with the rest of the form, so Cancel still discards them.
// =============================================================================

export interface SkillsDraftStore {
  /** The picks being edited, or null when no Edit profile is open. */
  read(): readonly SkillPick[] | null;
  /** Edit profile opened with these picks. */
  start(picks: readonly SkillPick[]): void;
  /** A change on the Skills page. Ignored when no draft is open. */
  set(picks: readonly SkillPick[]): void;
  /** Edit profile closed. */
  clear(): void;
  subscribe(listener: () => void): () => void;
}

export function createSkillsDraftStore(): SkillsDraftStore {
  let picks: readonly SkillPick[] | null = null;
  const listeners = new Set<() => void>();
  const emit = () => {
    for (const listener of listeners) listener();
  };
  return {
    read: () => picks,
    start(next) {
      picks = [...next];
      emit();
    },
    set(next) {
      if (picks === null) return;
      picks = [...next];
      emit();
    },
    clear() {
      if (picks === null) return;
      picks = null;
      emit();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
