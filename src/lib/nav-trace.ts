// =============================================================================
// Navigation trace — DIAGNOSTIC ONLY (the lost tap after the notification
// primer). Not for main.
// -----------------------------------------------------------------------------
// One line per event, "[navtrace] <seq> <ms> <event> <detail>", through
// console.info: a Release build sends it to the unified log
// (com.facebook.react.log, category javascript), which e2e/scripts/run.sh
// prints after each flow. The order and the times show whether a tab press
// reached JavaScript at all, whether the navigator took it, and what moved
// the app afterwards.
// =============================================================================

let seq = 0;

export function navTrace(event: string, detail?: Record<string, unknown>): void {
  seq += 1;
  const line = `[navtrace] ${seq} ${Date.now() % 1_000_000} ${event}${detail ? ` ${JSON.stringify(detail)}` : ''}`;
  console.info(line);
}

interface NavStateLike {
  index?: number;
  routes?: readonly { name: string; state?: NavStateLike }[];
}

/**
 * A navigation state as one short line: each navigator's routes, the
 * focused one starred, nested navigators in brackets.
 * `{index:1, routes:[(tabs){index:0, routes:[hub, me]}, notification-primer]}`
 * → `(tabs)[hub*,me] notification-primer*`
 */
export function describeNavState(state: NavStateLike | undefined): string {
  if (!state?.routes) return '-';
  return state.routes
    .map((route, i) => {
      const star = i === state.index ? '*' : '';
      const inner = route.state?.routes ? `[${describeNavState(route.state).split(' ').join(',')}]` : '';
      return `${route.name}${inner}${star}`;
    })
    .join(' ');
}
