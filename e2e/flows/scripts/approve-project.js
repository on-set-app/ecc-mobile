// Flow 17's moderator: approves the project the flow just sent to review, as the seed's admin on
// the local backend, so the flow can see it go live. Maestro runs it (runScript, GraalJS) with
// API_URL, ADMIN_EMAIL, ADMIN_PASSWORD and PROJECT_TITLE; scripts/setup.mjs gave the admin the
// run's password. Local only: any other host is refused. Anything unexpected fails the step.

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
  http.post(API_URL + '/admin/auth/login', {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  }),
  'Admin sign-in',
);
var headers = {
  Authorization: 'Bearer ' + signedIn.accessToken,
  'Content-Type': 'application/json',
};

var pending = expectOk(
  http.get(API_URL + '/admin/projects?status=PENDING_REVIEW', { headers: headers }),
  'Reading the review queue',
);
var matches = pending.filter(function (project) {
  return project.title === PROJECT_TITLE;
});
if (matches.length !== 1) {
  throw new Error('Expected one project in review named "' + PROJECT_TITLE + '", found ' + matches.length);
}

var approved = expectOk(
  http.post(API_URL + '/admin/projects/' + matches[0].id + '/approve', { headers: headers, body: '{}' }),
  'Approving "' + PROJECT_TITLE + '"',
);
if (approved.status !== 'PUBLISHED') {
  throw new Error('"' + PROJECT_TITLE + '" is ' + approved.status + ' after approval, not PUBLISHED');
}
output.approvedProject = matches[0].id;
