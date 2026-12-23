import { useSyncExternalStore } from 'react';

import { createSkillsDraftStore } from '../lib/skills-draft';
import type { SkillPick } from '../shared/dto/talent';

// The app's one skills draft, shared by Edit profile and its Skills page
// (rules in src/lib/skills-draft.ts).
export const skillsDraft = createSkillsDraftStore();

/** The picks being edited, or null when no Edit profile is open. */
export function useSkillsDraft(): readonly SkillPick[] | null {
  return useSyncExternalStore(skillsDraft.subscribe, skillsDraft.read, skillsDraft.read);
}
