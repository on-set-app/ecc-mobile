// Relative imports: jest's logic project resolves no path aliases.
import type { TabBarRole, TabRoute } from './tab-bar-layout';

// =============================================================================
// Notification counts (GET /v1/me/badges): what each tab and the in-page
// entry leading to it shows. Pure, so jest reaches every rule;
// src/store/badges.ts wires it to the API and the app.
//   * Messages: chats with something unread (both roles).
//   * Roles (talent): invitations that arrived since the invitations list
//     was last opened (POST /v1/me/badges/seen {tab:"roles"} clears it).
//   * Today (talent): offers waiting for an answer.
//   * Projects (producer): new applicants, the project cards' "new" count.
//   * Profile, Account and Talent: never a number.
// A count of 0 or null shows nothing; above 99 the badge reads "99+" (the
// screen reader hears the exact number). Digits are always Latin.
//
// An older server without the route answers 404: no badges at all, no
// error, and the route is not asked again for a while.
// =============================================================================

export interface Badges {
  messages: number;
  roles: number | null;
  today: number | null;
  projects: number | null;
}

export const NO_BADGES: Badges = Object.freeze({ messages: 0, roles: null, today: null, projects: null });

/** Above this the badge reads "99+". */
export const BADGE_CAP = 99;

/** A whole number ≥ 0, or null for anything else. */
function countOrNull(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.max(0, Math.floor(value));
}

/** The server's answer, read leniently: anything missing or malformed is no count. */
export function readBadges(body: unknown): Badges {
  if (typeof body !== 'object' || body === null) return NO_BADGES;
  const raw = body as Record<string, unknown>;
  return {
    messages: countOrNull(raw.messages) ?? 0,
    roles: countOrNull(raw.roles),
    today: countOrNull(raw.today),
    projects: countOrNull(raw.projects),
  };
}

export function badgesEqual(a: Badges, b: Badges): boolean {
  return a.messages === b.messages && a.roles === b.roles && a.today === b.today && a.projects === b.projects;
}

/** The text a badge shows: null for nothing (0, null, malformed), "99+" above the cap. */
export function badgeText(count: number | null | undefined): string | null {
  if (typeof count !== 'number' || !Number.isFinite(count)) return null;
  const whole = Math.floor(count);
  if (whole <= 0) return null;
  return whole > BADGE_CAP ? `${BADGE_CAP}+` : String(whole);
}

/** U+2066 LEFT-TO-RIGHT ISOLATE and U+2069 POP DIRECTIONAL ISOLATE. */
const LTR_ISOLATE = '\u2066';
const POP_ISOLATE = '\u2069';

/**
 * The value handed to the system tab bar's badge. On Android the bar turns a
 * plain number into a localized one (Arabic-Indic digits on an Arabic phone)
 * and "99+" would read "+99" in a right-to-left bar; a left-to-right isolate
 * around it keeps it as written. iOS shows the string as given.
 */
export function tabBadgeValue(count: number | null | undefined, platform: string): string | null {
  const text = badgeText(count);
  if (text === null) return null;
  return platform === 'android' ? `${LTR_ISOLATE}${text}${POP_ISOLATE}` : text;
}

/** Which count a tab of the role's bar carries; null for a tab that never has one. */
export function tabBadgeCount(route: TabRoute, role: TabBarRole, badges: Badges): number | null {
  switch (route) {
    case 'messages':
      return badges.messages;
    case 'hub':
      return role === 'talent' ? badges.today : null;
    case 'explore':
      return role === 'talent' ? badges.roles : null;
    case 'projects':
      return role === 'producer' ? badges.projects : null;
    default:
      return null;
  }
}

/**
 * A segment's label with its count: "Invited 3", "Unread 99+". The system
 * segmented control cannot carry a badge, so the number goes into the label,
 * and the drawn segment (Arabic, Android) says it the same way. The number
 * is isolated left-to-right so "99+" reads the same in Arabic. No count, the
 * label alone.
 */
export function labelWithCount(label: string, count: number | null | undefined): string {
  const text = badgeText(count);
  return text === null ? label : `${label} ${LTR_ISOLATE}${text}${POP_ISOLATE}`;
}

/** A whole count above zero, or null: what the screen-reader label names. */
export function spokenCount(count: number | null | undefined): number | null {
  return badgeText(count) === null ? null : Math.floor(count as number);
}

// -----------------------------------------------------------------------------
// The store
// -----------------------------------------------------------------------------

/** Two reads inside this window share one answer, unless forced. */
export const BADGES_MIN_INTERVAL_MS = 5_000;
/** After a 404 (an older server) the route is left alone this long. */
export const BADGES_UNSUPPORTED_RETRY_MS = 30 * 60_000;

export type BadgesSeenTab = { tab: 'roles' } | { tab: 'projects'; roleId?: string };

export interface BadgesStore {
  getSnapshot(): Badges;
  subscribe(listener: () => void): () => void;
  /** Read the counts. Never rejects. */
  refresh(options?: { force?: boolean }): Promise<void>;
  /** Tell the server a list was opened; its fresh answer replaces the counts. Never rejects. */
  markSeen(input: BadgesSeenTab): Promise<void>;
  /** Signed out: nothing shows, and whatever is on its way is dropped. */
  clear(): void;
}

/** Whether a failure is the route missing (an older server). */
export function isMissingRoute(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { status?: unknown }).status === 404;
}

export function createBadgesStore(deps: {
  fetchBadges: () => Promise<unknown>;
  postSeen: (input: BadgesSeenTab) => Promise<unknown>;
  now?: () => number;
}): BadgesStore {
  const now = deps.now ?? Date.now;
  const listeners = new Set<() => void>();
  let snapshot: Badges = NO_BADGES;
  let latest = 0;
  let answeredAt: number | null = null;
  let unsupportedUntil: number | null = null;
  let inFlight: Promise<void> | null = null;

  function set(next: Badges) {
    if (badgesEqual(next, snapshot)) return;
    snapshot = next;
    for (const listener of Array.from(listeners)) listener();
  }

  function onFailure(error: unknown) {
    if (isMissingRoute(error)) {
      unsupportedUntil = now() + BADGES_UNSUPPORTED_RETRY_MS;
      answeredAt = null;
      set(NO_BADGES);
    }
    // Offline or a server error: the counts on screen stay as they are.
  }

  async function ask(): Promise<void> {
    const request = ++latest;
    try {
      const body = await deps.fetchBadges();
      if (request !== latest) return;
      answeredAt = now();
      unsupportedUntil = null;
      set(readBadges(body));
    } catch (error) {
      if (request !== latest) return;
      onFailure(error);
    }
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    refresh(options = {}) {
      if (unsupportedUntil !== null && now() < unsupportedUntil) return Promise.resolve();
      if (!options.force) {
        if (inFlight) return inFlight;
        if (answeredAt !== null && now() - answeredAt < BADGES_MIN_INTERVAL_MS) return Promise.resolve();
      }
      const run = ask().finally(() => {
        if (inFlight === run) inFlight = null;
      });
      inFlight = run;
      return run;
    },
    async markSeen(input) {
      if (unsupportedUntil !== null && now() < unsupportedUntil) return;
      const request = ++latest;
      try {
        const body = await deps.postSeen(input);
        if (request !== latest) return;
        answeredAt = now();
        set(readBadges(body));
      } catch (error) {
        if (request !== latest) return;
        onFailure(error);
      }
    },
    clear() {
      ++latest;
      answeredAt = null;
      unsupportedUntil = null;
      inFlight = null;
      set(NO_BADGES);
    },
  };
}
