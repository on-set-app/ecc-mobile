import type { TokenPair } from '../shared/dto/auth';
import type { PlanView } from '../shared/dto/plan';

/**
 * Read the session saved on the device, or null when it is unusable.
 *
 * Checks only what the app cannot run without (both tokens, the user's id
 * and role) so a pair saved by an older version still signs in. A damaged
 * value used to sign the app "in" with no user, and every screen that read
 * the role crashed.
 */
export function parseStoredPair(raw: string | null): TokenPair | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const pair = value as Partial<TokenPair>;
  const user = pair.user as Partial<TokenPair['user']> | undefined;
  const ok =
    typeof pair.accessToken === 'string' &&
    pair.accessToken.length > 0 &&
    typeof pair.refreshToken === 'string' &&
    pair.refreshToken.length > 0 &&
    typeof user === 'object' &&
    user !== null &&
    typeof user.id === 'string' &&
    typeof user.role === 'string';
  return ok ? (value as TokenPair) : null;
}

/** A name the app can show: a string with something in it. */
function hasName(fullName: string | null | undefined): fullName is string {
  return typeof fullName === 'string' && fullName.trim() !== '';
}

/**
 * The pair to store when the server hands the app a new one (sign-in, token
 * refresh, POST /auth/account-type) while `previous` is stored.
 *
 * A name the name step saved only on this device (a server without PATCH
 * /me answered 404/405/501) must survive the server's next `fullName: null`,
 * or the root gate would send the user back to the name step after every
 * refresh. So for the same account, a missing or blank name from the server
 * keeps the stored one; a name from the server always wins; another account
 * is taken as it comes. Likewise a server older than contract B4 sends no
 * plan: the stored plan (and when it changed) is kept.
 */
export function mergeIncomingPair(previous: TokenPair | null, incoming: TokenPair): TokenPair {
  if (!previous || previous.user.id !== incoming.user.id) return incoming;
  let user = incoming.user;
  if (user.plan === undefined && previous.user.plan !== undefined) {
    user = { ...user, plan: previous.user.plan, planChangedAt: previous.user.planChangedAt };
  }
  if (!hasName(user.fullName) && hasName(previous.user.fullName)) {
    user = { ...user, fullName: previous.user.fullName };
  }
  return user === incoming.user ? incoming : { ...incoming, user };
}

/**
 * The stored pair with the account's plan as GET / PUT /v1/me/plan answered
 * it (contract B4). The next token response carries the plan too, so this
 * only keeps the session current between them.
 */
export function pairWithPlan(pair: TokenPair, view: PlanView): TokenPair {
  if (pair.user.plan === view.plan && pair.user.planChangedAt === view.planChangedAt) return pair;
  return { ...pair, user: { ...pair.user, plan: view.plan, planChangedAt: view.planChangedAt } };
}
