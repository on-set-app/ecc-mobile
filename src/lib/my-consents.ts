import { isConsentContextType, isConsentKind } from '../shared/constants/consents';
import {
  MyConsentPageEnvelope,
  MyConsentViewSchema,
  type MyConsentPage,
  type MyConsentView,
} from '../shared/dto/consent';

// =============================================================================
// "Your agreements" (GET /v1/me/consents): the signed-in user's stored ticks
// and legal acceptances, newest first, read-only.
// -----------------------------------------------------------------------------
// The list of kinds grows on the server (sign-up tick, guardian consent), so
// a kind or context this build does not know reads generically instead of
// failing, and a row that does not parse is dropped on its own.
// =============================================================================

export const MY_CONSENTS_PAGE_SIZE = 20;

/** The page, keeping every item that parses; null when the envelope itself is wrong. */
export function readMyConsentPage(payload: unknown): MyConsentPage | null {
  const envelope = MyConsentPageEnvelope.safeParse(payload);
  if (!envelope.success) return null;
  const items: MyConsentView[] = [];
  for (const raw of envelope.data.items) {
    const item = MyConsentViewSchema.safeParse(raw);
    if (item.success) items.push(item.data);
  }
  return { items, nextCursor: envelope.data.nextCursor };
}

/** Pages appended in order, a row already shown (same id) never twice. */
export function appendConsentPage(shown: readonly MyConsentView[], page: MyConsentPage): MyConsentView[] {
  const seen = new Set(shown.map((item) => item.id));
  return [...shown, ...page.items.filter((item) => !seen.has(item.id))];
}

export const CONSENT_UNKNOWN_KIND_KEY = 'consents.kinds.unknown';

export interface ConsentRowCopy {
  /** The row's title: the short name of what was agreed to. */
  readonly titleKey: string;
  /** What it was given for ("For an application"), or null (Terms, Privacy, an unknown type). */
  readonly contextKey: string | null;
}

export function consentRowCopy(item: Pick<MyConsentView, 'kind' | 'context'>): ConsentRowCopy {
  const titleKey = isConsentKind(item.kind) ? `consents.kinds.${item.kind}` : CONSENT_UNKNOWN_KIND_KEY;
  const type = item.context?.type;
  const contextKey = type && isConsentContextType(type) ? `consents.contexts.${type}` : null;
  return { titleKey, contextKey };
}
