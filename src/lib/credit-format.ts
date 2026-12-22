import type { ProjectTypeIndexEntry } from './project-type-store';
import { localizedLabel } from './project-types';

// =============================================================================
// A self-added credit's format (UX phase B9): a key of the live project type
// list, stored as text. Its label comes from the list (archived types
// included, so an older credit keeps its words); a key the list does not
// hold, or no key, gives no label and the line leaves the format out.
// =============================================================================

export function creditFormatLabel(
  key: string | null | undefined,
  index: ReadonlyMap<string, ProjectTypeIndexEntry>,
  lang: 'en' | 'ar',
): string | null {
  if (!key) return null;
  const entry = index.get(key);
  if (!entry) return null;
  const label = localizedLabel(entry.label, lang);
  return label.length > 0 ? label : null;
}

/** The B9 keys of a new credit: only those chosen (an absent key is "not said"). */
export function creditFormatBody(value: {
  readonly projectTypeKey: string | null;
  readonly billing: string | null;
}): { projectTypeKey?: string; billing?: string } {
  return {
    ...(value.projectTypeKey !== null ? { projectTypeKey: value.projectTypeKey } : {}),
    ...(value.billing !== null ? { billing: value.billing } : {}),
  };
}

/** The server refused the credit's format: unknown or archived (400 PROJECT_TYPE_INVALID). */
export function isProjectTypeRefusal(err: { readonly code?: string }): boolean {
  return err.code === 'PROJECT_TYPE_INVALID';
}
