import { AUTH_ERROR_CODES } from './auth-error-codes';

// =============================================================================
// 403 ACCOUNT_TYPE_REQUIRED, from any call (B1). A typeless account (signed
// up, type not chosen yet) gets it from every route that needs a type. The
// stored session may still say the type is set (another device, an older
// session), so wherever it comes from, the app sends the person to Choose
// your account. api.ts reports every refusal here; app/_layout.tsx installs
// the handler (mark the session typeless, open the root gate). Pure, so jest
// reaches it: one report per burst of parallel calls.
// =============================================================================

const ACCOUNT_TYPE_REQUIRED_STATUS = 403;

/** Gets the access token the refused request carried (null: none). */
type Handler = (refusedAccessToken: string | null) => Promise<void> | void;

let handler: Handler | null = null;
let running: Promise<void> | null = null;
let runningToken: string | null = null;
/** A refusal with another token, waiting for the run in flight. */
let queuedToken: { token: string | null } | null = null;

/** Install (or, with null, remove) what the app does about it. */
export function setAccountTypeRequiredHandler(next: Handler | null): void {
  handler = next;
}

/** The refusal is 403 ACCOUNT_TYPE_REQUIRED. */
export function isAccountTypeRequired(status: number, code: string | undefined): boolean {
  return status === ACCOUNT_TYPE_REQUIRED_STATUS && code === AUTH_ERROR_CODES.AccountTypeRequired;
}

/**
 * Called by api.ts for every refusal. Runs the handler for an
 * ACCOUNT_TYPE_REQUIRED, once while one run is in flight (a screen's
 * parallel loads all answer it). A refusal made with a different token than
 * the run in flight (that run's token may be stale, and the handler will
 * ignore it) is kept and run right after, so the real 403 is not lost. The
 * refusal is still thrown to the caller.
 */
export function reportRefusal(status: number, code: string | undefined, accessToken: string | null = null): void {
  if (!isAccountTypeRequired(status, code) || !handler) return;
  if (running) {
    if (accessToken !== runningToken) queuedToken = { token: accessToken };
    return;
  }
  start(accessToken);
}

function start(accessToken: string | null): void {
  const run = handler;
  if (!run) return;
  runningToken = accessToken;
  running = (async () => {
    try {
      await run(accessToken);
    } catch {
      // The next refusal tries again.
    } finally {
      running = null;
      runningToken = null;
      const next = queuedToken;
      queuedToken = null;
      if (next) start(next.token);
    }
  })();
}
