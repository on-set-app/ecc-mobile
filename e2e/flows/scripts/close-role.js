// Flow 29's producer: closes the role the talent is applying to, while the application form is
// open, so sending it meets a role that no longer takes applications. Signs in as the verified demo
// producer on the local backend (the run's password) and closes ROLE_ID, as Close role does. Maestro
// runs it (runScript, GraalJS) with API_URL, PRODUCER_EMAIL, PASSWORD_VALUE and ROLE_ID. Local only:
// any other host is refused. Anything unexpected fails the step.

var LOCAL_API = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?\//;
if (!LOCAL_API.test(API_URL + '/')) {
  throw new Error('API_URL must be a local address, got ' + API_URL);
}

// Maestro's http calls answer { status, body, headers }.
function expectOk(response, what) {
  if (response.status < 200 || response.status > 299) {
    throw new Error(what + ' failed: ' + response.status + ' ' + response.body);
  }
  return response.body ? json(response.body) : null;
}

var signedIn = expectOk(
  http.post(API_URL + '/auth/password/login', {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: PRODUCER_EMAIL, password: PASSWORD_VALUE }),
  }),
  'Producer sign-in',
);
expectOk(
  http.post(API_URL + '/roles/' + ROLE_ID + '/close', {
    headers: { Authorization: 'Bearer ' + signedIn.accessToken, 'Content-Type': 'application/json' },
    body: '{}',
  }),
  'Closing role ' + ROLE_ID,
);
output.closedRole = ROLE_ID;
