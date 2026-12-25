// Flow 39's lost connection: ACTION "stop" stops the local backend, so the app's requests are
// refused at once as an unreachable server's are; "start" starts it again and answers once it is
// healthy. Maestro runs it (runScript, GraalJS) with SWITCH_URL and ACTION. The switch is
// scripts/backend-switch.mjs, which scripts/run.sh starts for this flow's tries only; after each
// try, pass or fail, run.sh makes sure the backend is up again. Local only: any other host is
// refused. Anything unexpected fails the step.

var LOCAL_SWITCH = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?$/;
if (!LOCAL_SWITCH.test(SWITCH_URL)) {
  throw new Error('SWITCH_URL must be a local address, got ' + SWITCH_URL);
}
if (ACTION !== 'stop' && ACTION !== 'start') {
  throw new Error('ACTION must be stop or start, got ' + ACTION);
}

// Maestro's http calls answer { status, body, headers }. A start waits for the backend's health
// check (up to two minutes), well inside Maestro's call timeout.
var response = http.post(SWITCH_URL + '/' + ACTION, {
  headers: { 'Content-Type': 'application/json' },
  body: '{}',
});
if (response.status !== 200) {
  throw new Error('The backend switch could not ' + ACTION + ' the backend: ' + response.status + ' ' + response.body);
}
output.backend = json(response.body).backend;
