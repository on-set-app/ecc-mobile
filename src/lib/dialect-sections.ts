// Relative imports: jest's logic project resolves no path aliases.
import {
  DIALECT_GROUPS,
  DIALECT_OTHER,
  DIALECT_PICKER_ORDER,
  DialectGroupIds,
  type Dialect,
} from '../shared/enums';

// =============================================================================
// Dialect pickers as grouped lists (production round 2, decision 12).
// -----------------------------------------------------------------------------
// Fourteen dialects read as a wall of chips. Every picker now lists them in
// the shared order: an "Egyptian dialects" group, an "Arabic dialects"
// group, then "Other" on its own, untitled. The ids and their order come
// from the contract (DIALECT_GROUPS); the client only names the groups.
// =============================================================================

export const DIALECT_SECTION_IDS = {
  EGYPTIAN: DialectGroupIds.Egyptian,
  ARABIC: DialectGroupIds.Arabic,
  OTHER: DIALECT_OTHER,
} as const satisfies Record<string, string>;

export type DialectSectionId = (typeof DIALECT_SECTION_IDS)[keyof typeof DIALECT_SECTION_IDS];

export interface DialectSection {
  readonly id: DialectSectionId;
  /** i18n key of the group header; null for the untitled Other section. */
  readonly titleKey: string | null;
  readonly dialects: readonly Dialect[];
}

const GROUP_TITLE_PREFIX = 'dialects.groups';

/** The picker's sections: Egyptian, Arabic, then Other. */
export function dialectSections(): DialectSection[] {
  return [
    ...DIALECT_GROUPS.map((group) => ({
      id: group.id,
      titleKey: `${GROUP_TITLE_PREFIX}.${group.id}`,
      dialects: group.dialects,
    })),
    { id: DIALECT_SECTION_IDS.OTHER, titleKey: null, dialects: [DIALECT_OTHER] },
  ];
}

const PICKER_ORDER_SET: ReadonlySet<string> = new Set(DIALECT_PICKER_ORDER);

/**
 * Stored dialects in picker order, once each — for display lists. A value
 * this build does not know (a newer server) goes last rather than vanishing.
 */
export function sortDialects<T extends string>(values: readonly T[]): T[] {
  const present = new Set<string>(values);
  const known = DIALECT_PICKER_ORDER.filter((dialect) => present.has(dialect)) as string[] as T[];
  const unknown = [...new Set(values.filter((value) => !PICKER_ORDER_SET.has(value)))];
  return [...known, ...unknown];
}

/**
 * Pick or unpick one dialect. Past `max` an add is refused and the SAME
 * list comes back; an unpick always works.
 */
export function toggleDialect(
  list: readonly Dialect[],
  dialect: Dialect,
  max?: number,
): readonly Dialect[] {
  if (list.includes(dialect)) return list.filter((d) => d !== dialect);
  if (max !== undefined && list.length >= max) return list;
  return [...list, dialect];
}
