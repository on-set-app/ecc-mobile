import type {
  BlockedProducerList,
  CreateTalentProfileInput,
  ExternalCreditInput,
  ExternalCreditView,
  SaveTalentResult,
  TalentPublicView,
  TalentSearchQuery,
  TalentSearchResult,
  UpdateTalentPrivacyInput,
  UpdateTalentProfileInput,
} from '../shared/dto/talent';
import type { BlockProducerInput } from '../shared/dto/block';
import type { GuardianSetupBody } from '../shared/dto/guardian';
import { ROLE_CRITERIA } from '../shared/dto/role-criteria';
import type { TalentPrompt } from '../shared/enums';
import { noteOwnTalentProfile } from '../store/talent-types';
import { apiRequest } from './api';
import { talentCategoryFilterValue } from './talent-types';

export function createTalentProfile(input: CreateTalentProfileInput): Promise<TalentPublicView> {
  return apiRequest<TalentPublicView>('/talents/me', { method: 'POST', body: input });
}

/**
 * B7: a guardian account sets up its child's profile (switch on). 201, or
 * 200 with the same view for a repeat of the same body; the refusals are in
 * src/shared/dto/guardian.ts and placed by src/lib/guardian-setup.ts.
 */
export function setUpGuardianProfile(input: GuardianSetupBody): Promise<TalentPublicView> {
  return apiRequest<TalentPublicView>('/talents/me/guardian-setup', { method: 'POST', body: input }).then(noted);
}

/**
 * Round 4 set 3 (§1.4): every owner-profile answer says whether the server
 * knows the nine talent types (it sends `pendingPrompts`); the talent-side
 * pickers read that from the talent-types store.
 */
function noted(view: TalentPublicView): TalentPublicView {
  noteOwnTalentProfile(view);
  return view;
}

export function getOwnTalentProfile(): Promise<TalentPublicView> {
  return apiRequest<TalentPublicView>('/talents/me', { method: 'GET' }).then(noted);
}

/**
 * PATCH /talents/me: absent keys stay as they are, null erases. Since the
 * talent profile phase the input also carries playing age, training, recent
 * brands, not-open-to, chest/waist/hips and the work status (B1).
 */
export function updateTalentProfile(input: UpdateTalentProfileInput): Promise<TalentPublicView> {
  return apiRequest<TalentPublicView>('/talents/me', { method: 'PATCH', body: input }).then(noted);
}

/**
 * "Not now" on a one-time prompt (round 4 set 3, §1.3): stored server-side,
 * so the prompt stays gone on every device. 204, idempotent.
 */
export function dismissTalentPrompt(prompt: TalentPrompt): Promise<void> {
  return apiRequest<void>(`/talents/me/prompts/${encodeURIComponent(prompt)}/dismiss`, {
    method: 'POST',
  });
}

/**
 * Phase 4 external work — self-added credits, capped at EXTERNAL_CREDITS_MAX
 * server-side (400 `talent-external-credit-limit` past the cap).
 */
export function addExternalCredit(input: ExternalCreditInput): Promise<ExternalCreditView> {
  return apiRequest<ExternalCreditView>('/talents/me/external-credits', {
    method: 'POST',
    body: input,
  });
}

export function deleteExternalCredit(id: string): Promise<void> {
  return apiRequest<void>(`/talents/me/external-credits/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

/**
 * Producer-side talent search. Backend returns 403 with code
 * `producer-not-approved-for-search` when canSearchTalent is false; the
 * Discover screen surfaces that as a locked state, not an error toast.
 */
/** One value or a repeatable key's list, as repeated keys. */
function appendAll(search: URLSearchParams, key: string, value: string | readonly string[] | undefined): void {
  if (value === undefined) return;
  for (const item of typeof value === 'string' ? [value] : value) search.append(key, item);
}

/** The talent search's query string (GET /v1/talents and its count). */
function talentSearchParams(query: Partial<TalentSearchQuery>): URLSearchParams {
  const search = new URLSearchParams();
  // The shown category (the design's 5): Model goes as MODEL, which the
  // server matches against every modeling type (§1.2).
  const category = query.category;
  if (category !== undefined) {
    const values = typeof category === 'string' ? [category] : category;
    appendAll(search, 'category', values.map((c) => talentCategoryFilterValue(c)));
  }
  if (query.gender) search.set('gender', query.gender);
  appendAll(search, 'governorate', query.governorate);
  if (query.ageMin !== undefined) search.set('ageMin', String(query.ageMin));
  if (query.ageMax !== undefined) search.set('ageMax', String(query.ageMax));
  if (query.openToTravel !== undefined)
    search.set('openToTravel', String(query.openToTravel));
  if (query.q) search.set('q', query.q);
  // UX phase B3a: the look and level filters (build and hair colour may be
  // a list once the server takes several).
  for (const criterion of ROLE_CRITERIA) appendAll(search, criterion, query[criterion]);
  // Search plan seams (TalentSearchSeamFields): set only by
  // toTalentSearchQuery, and only once the server takes them.
  appendAll(search, 'skills', query.skills);
  appendAll(search, 'languages', query.languages);
  appendAll(search, 'dialects', query.dialects);
  if (query.heightMin !== undefined) search.set('heightMin', String(query.heightMin));
  if (query.heightMax !== undefined) search.set('heightMax', String(query.heightMax));
  if (query.freeFrom) search.set('freeFrom', query.freeFrom);
  if (query.hasReel) search.set('hasReel', 'true');
  if (query.sort) search.set('sort', query.sort);
  if (query.includeMaybe) search.set('includeMaybe', 'true');
  return search;
}

export function searchTalent(
  query: Partial<TalentSearchQuery> = {},
): Promise<TalentSearchResult> {
  const search = talentSearchParams(query);
  if (query.cursor) search.set('cursor', query.cursor);
  search.set('limit', String(query.limit ?? 20));
  // Backend route: GET /v1/talents (PRODUCER-gated, query-string only).
  // Wired via TalentSearchController, not the same /talents/:id detail route.
  return apiRequest<TalentSearchResult>(
    `/talents?${search.toString()}`,
    { method: 'GET' },
  );
}

/**
 * Search plan seam: GET /v1/talents/count, a route today's server does not
 * have (404). Same filters and `q`; `suggest` asks for `without` when
 * nothing matches. The answer is returned unread; read it with
 * readTalentSearchCount (src/lib/talent-search-filters.ts).
 */
export function countTalent(
  query: Partial<TalentSearchQuery>,
  options: { suggest?: boolean } = {},
): Promise<unknown> {
  const search = talentSearchParams(query);
  if (options.suggest) search.set('suggest', 'true');
  return apiRequest<unknown>(`/talents/count?${search.toString()}`, { method: 'GET' });
}

/**
 * Block a producer: they stop seeing this talent in search and cannot
 * invite them. `producerId` is the producer PROFILE id. Idempotent.
 * Round 4 set 3 (SET3-CONTRACT §4.1): the body carries an optional reason,
 * note and "also report"; a set-3 server answers with the cascade counts,
 * an older one with no body. Read the answer with `readBlockResponse`
 * (src/lib/producer-block.ts), so it is returned unread here.
 */
export function blockProducer(input: BlockProducerInput): Promise<unknown> {
  return apiRequest<unknown>('/talents/me/block', { method: 'POST', body: input });
}

/**
 * Simplification step 2: what blocking this producer would cancel (the
 * talent's accepted bookings with them whose shoot has not ended). The
 * payload is returned unread; read it with `readBlockPreview`
 * (src/lib/block-preview.ts), which tolerates an older or odd answer.
 */
export function getBlockPreview(producerId: string): Promise<unknown> {
  return apiRequest<unknown>(`/talents/me/block-preview?producerId=${encodeURIComponent(producerId)}`, {
    method: 'GET',
  });
}

/** Undo a block. Idempotent — unblocking someone not blocked is a no-op. */
export function unblockProducer(producerId: string): Promise<void> {
  return apiRequest<void>(`/talents/me/block/${encodeURIComponent(producerId)}`, {
    method: 'DELETE',
  });
}

/**
 * P-10: who can see the profile (and the other privacy settings). Answers
 * with the owner view, which carries the saved `visibility`.
 */
export function updateTalentPrivacy(input: UpdateTalentPrivacyInput): Promise<TalentPublicView> {
  return apiRequest<TalentPublicView>('/talents/me/privacy', { method: 'PATCH', body: input });
}

/** N-07: the talent's own blocks, newest first (server-capped). */
export function listBlockedProducers(): Promise<BlockedProducerList> {
  return apiRequest<BlockedProducerList>('/talents/me/blocks', { method: 'GET' });
}

/**
 * Talent profile phase (B5): a producer saves a talent. Idempotent; PRODUCER
 * only. A talent the producer can't open answers like the profile read
 * (404 / TALENT_PROFILE_UNAVAILABLE); past 500 saved → 409 SAVED_TALENT_LIMIT.
 */
export function saveTalent(id: string): Promise<SaveTalentResult> {
  return apiRequest<SaveTalentResult>(`/talents/${encodeURIComponent(id)}/save`, { method: 'POST' });
}

/** Undo a save. Idempotent. */
export function unsaveTalent(id: string): Promise<SaveTalentResult> {
  return apiRequest<SaveTalentResult>(`/talents/${encodeURIComponent(id)}/save`, { method: 'DELETE' });
}
