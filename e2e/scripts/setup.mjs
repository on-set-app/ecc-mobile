#!/usr/bin/env node
// Prepares what one flow needs on the local test backend, so every flow starts by itself:
//   node setup.mjs <flow> <lang>
// Prints Maestro `-e NAME=value` arguments, NUL-separated (as strings-env.mjs does), for the
// accounts, names and titles the flow uses. Progress goes to stderr.
//
// Before every flow:
//   * the sign-in, sign-up and password-reset counters are emptied (the backend allows a few an
//     hour from one address, and every flow signs in from the same simulator);
//   * the seeded "[E2E]" projects are moved forward when their shoot is less than 30 days away,
//     so their roles never close under the flows as the calendar moves on.
// Then the flow's own starting point is made through the backend's API as the real accounts
// would make it (sign up, apply, shortlist, offer, accept, decline, messages, projects, client
// links, saved and closed roles, photos, blocks' bookings, the bell's notices: every notice comes
// from the event itself; the seed's admin approves projects). The database is written directly
// only for those counters and dates, for flow 11's shoot and flow 29's deadline moved into the
// past (as time would), and for demo data an API can't put back:
//   * the seed's admin gets the run's password when the seed gave it none (17, 19, 23, 24);
//   * flow 18's seeded rejected film goes back to how the seed made it;
//   * flow 24's older client link is made to have expired;
//   * flow 26's unverified producer loses what it filed, so it starts with nothing sent.
//
// Local only: the API and the database must be on this machine; anything else is refused.
// Demo accounts and demo data only; the repository and the run's artifacts are public.
import { execFileSync } from 'node:child_process';
import { randomBytes, randomInt, scryptSync } from 'node:crypto';
import { readFileSync } from 'node:fs';

const API = process.env.E2E_API ?? 'http://localhost:3000/v1';
const DB = process.env.E2E_DATABASE_URL ?? '';
const CODE = process.env.E2E_CODE ?? '000000';
const PASSWORD = process.env.E2E_PASSWORD ?? '';

const log = (...parts) => process.stderr.write(`[setup] ${parts.join(' ')}\n`);
const fail = (message) => {
  log(`error: ${message}`);
  process.exit(1);
};

const isLocal = (url) => {
  try {
    return ['localhost', '127.0.0.1', '::1', '[::1]'].includes(new URL(url).hostname);
  } catch {
    return false;
  }
};
if (!isLocal(API)) fail(`E2E_API must be a local address, got ${API}`);
if (!isLocal(DB)) fail('E2E_DATABASE_URL must point at a local database');
if (!PASSWORD) fail('E2E_PASSWORD is not set');

// ── The demo data (ecc-backend prisma/seed) ──────────────────────────────────────────────────
const PRODUCER = 'studio@demo.on-set.app';
// The named demo talents, one per language: flow 04 resets their passwords in the app.
const NAMED_TALENT = {
  en: { email: 'sara@demo.on-set.app', name: 'سارة' },
  ar: { email: 'mohamed@demo.on-set.app', name: 'محمد' },
};
// Seeded talents with public, adult, active profiles and no stage name (the app shows the
// display name). Each flow takes the first one not yet on its role, so a second try of a flow
// gets a fresh talent and nothing is ever undone.
const TALENTS = [
  'ahmed.el.gendy.2',
  'nour.el.sherif.3',
  'sara.mansour.1',
  'tarek.helmy.16',
  'salma.badr.17',
  'farah.zaki.21',
  'mostafa.el.ghareeb.22',
  'hana.shalaby.27',
  'mai.el.feky.35',
  'adham.el.sakka.38',
  'rodina.samir.43',
  'zeinab.mokhtar.47',
  'fady.el.ashkar.48',
  'aya.soliman.49',
  'mazen.el.shazly.14',
  'ziad.fathy.12',
].map((local) => `${local}@demo.on-set.app`);
const FILM = '[E2E] فيلم القاهرة ٢٠٤٠';
const EXTRAS = 'كومبارس مشاهد السوق';
// Its roles seat one talent each and accept is refused on a full role, so flow 11 takes the first
// with a free seat (a second try, or a second run on the same backend, takes the next).
const SERIES = '[E2E] مسلسل رمضان مغامرات';
// The seed's own block of demo numbers (+201000000…). Its accounts use 001 to 099; the numbers
// the flows type are 100 to 899, checked unused first.
const DEMO_PHONE_BLOCK = '1000000';

// ── What the app sends with a sign-up (src/shared/constants/legal.ts) ──────────────────────
const legal = readFileSync(new URL('../../src/shared/constants/legal.ts', import.meta.url), 'utf8');
const legalVersion = (re) => legal.match(re)?.[1] ?? fail(`no ${re} in src/shared/constants/legal.ts`);
const SIGNUP_CONSENT = {
  termsVersion: legalVersion(/TERMS:\s*'([^']+)'/),
  privacyVersion: legalVersion(/PRIVACY:\s*'([^']+)'/),
  ageConfirmationVersion: legalVersion(/AGE_CONFIRMATION_VERSION\s*=\s*'([^']+)'/),
};
// The second demo producer: unverified, nothing filed, an independent producer (flows 25, 26).
const SECOND_PRODUCER = 'newproducer@demo.on-set.app';
// The seed's back-office account, which approves projects (flows 17, 19, 23, 24).
const ADMIN = 'admin@onset.dev';
// Flow 18's film: rejected with this reason, with no shoot dates and no roles.
const REJECTED_FILM = '[E2E] فيلم تجريبي مرفوض';
const REJECTED_FILM_BRIEF = 'فيلم تجريبي تم رفضه لاختبار عرض سبب الرفض في واجهة المنتج.';
const REJECTED_REASON = 'الوصف ينقصه تفاصيل عن جدول التصوير ونوع الإنتاج.';
// The place flow 17 picks: typed in Latin, listed in the app's language (src/lib/location-labels.ts).
const PLACE = { en: 'Zamalek', ar: 'الزمالك' };

// ── Database (local, for counters, dates and lookups) ────────────────────────────────────────
const sqlText = (value) => `'${String(value).replace(/'/g, "''")}'`;
function sql(query) {
  return execFileSync('psql', [DB, '-q', '-At', '-F', '\t', '-v', 'ON_ERROR_STOP=1', '-c', query], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  })
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t'));
}

function clearSignInLimits() {
  sql('DELETE FROM "AuthRateLimit"');
}

/** Shoots less than 30 days away (or past) move to 120 days ahead, keeping their length. */
function keepDatesAhead() {
  const moved = sql(`
    UPDATE "Project" p SET
      "shootStart" = p."shootStart" + shift,
      "shootEnd" = p."shootEnd" + shift,
      "applyDeadline" = p."applyDeadline" + shift
    FROM (
      SELECT id, (now() + interval '120 days') - "shootStart" AS shift FROM "Project"
      WHERE title LIKE '[E2E]%' AND "shootStart" IS NOT NULL
        AND "shootStart" < now() + interval '30 days'
    ) s
    WHERE p.id = s.id
    RETURNING p.title`);
  for (const [title] of moved) log(`moved forward: ${title}`);
}

function roleId(projectTitle, roleTitle) {
  const rows = sql(`
    SELECT r.id FROM "Role" r JOIN "Project" p ON p.id = r."projectId"
    WHERE p.title = ${sqlText(projectTitle)} AND r.title = ${sqlText(roleTitle)}`);
  if (rows.length !== 1) fail(`role "${roleTitle}" in "${projectTitle}" not found`);
  return rows[0][0];
}

/** The series role with a free seat (no accepted or completed booking yet): { id, title }. */
function seriesRoleWithSeat() {
  const rows = sql(`
    SELECT r.id, r.title FROM "Role" r JOIN "Project" p ON p.id = r."projectId"
    WHERE p.title = ${sqlText(SERIES)} AND r."closedAt" IS NULL
      AND r.headcount > (SELECT count(*) FROM "Booking" b
                         WHERE b."roleId" = r.id AND b.status IN ('ACCEPTED', 'COMPLETED'))
    ORDER BY r.title LIMIT 1`);
  if (rows.length !== 1) fail(`no role in "${SERIES}" has a free seat`);
  return { id: rows[0][0], title: rows[0][1] };
}

/** The next demo talents who have not applied to this role: [{ email, name }]. */
function freshTalents(role, count) {
  const rows = sql(`
    SELECT u.email, tp."displayName" FROM "User" u
    JOIN "TalentProfile" tp ON tp."userId" = u.id
    WHERE u.email IN (${TALENTS.map(sqlText).join(', ')})
      AND u."deletedAt" IS NULL AND u."suspendedAt" IS NULL AND tp."deletedAt" IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM "Application" a WHERE a."talentId" = tp.id AND a."roleId" = ${sqlText(role)})`);
  const byEmail = new Map(rows.map(([email, name]) => [email, name]));
  const picked = TALENTS.filter((email) => byEmail.has(email))
    .slice(0, count)
    .map((email) => ({ email, name: byEmail.get(email) }));
  if (picked.length < count) fail(`not enough fresh demo talents for role ${role}`);
  return picked;
}

/** Digits after +20 for a mobile number no account has, from the seed's demo block. */
function freePhone() {
  for (let attempt = 0; attempt < 50; attempt++) {
    const digits = `${DEMO_PHONE_BLOCK}${randomInt(100, 900)}`;
    if (sql(`SELECT 1 FROM "User" WHERE phone = ${sqlText(`+20${digits}`)}`).length === 0) return digits;
  }
  fail('no free demo phone number');
}

/** The number on an account, as typed after the app's "+20 ". */
function phoneOf(email) {
  const rows = sql(`SELECT phone FROM "User" WHERE email = ${sqlText(email)} AND phone LIKE '+20%'`);
  if (rows.length !== 1) fail(`${email} has no +20 phone number`);
  return rows[0][0].slice(3);
}

/** A finished shoot: yesterday and the day before, in the past. */
function moveShootIntoPast(projectTitle) {
  sql(`
    UPDATE "Project" SET
      "shootStart" = date_trunc('day', now()) - interval '2 days',
      "shootEnd" = date_trunc('day', now()) - interval '1 day',
      "applyDeadline" = NULL
    WHERE title = ${sqlText(projectTitle)}`);
  log(`shoot moved into the past: ${projectTitle}`);
}

// ── API (as the accounts themselves) ─────────────────────────────────────────────────────────
async function call(method, path, token, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) fail(`${method} ${path} → ${res.status} ${data?.code ?? ''} ${data?.detail ?? ''}`);
  return data;
}

const tokens = new Map();
/** Signs in with the run's password, setting it by emailed code (the local fixed code) first. */
async function signIn(email) {
  if (tokens.has(email)) return tokens.get(email);
  const login = await fetch(`${API}/auth/password/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  let pair = login.ok ? await login.json() : null;
  if (!pair) {
    await call('POST', '/auth/password/forgot', null, { email });
    pair = await call('POST', '/auth/password/reset', null, { email, code: CODE, newPassword: PASSWORD });
  }
  tokens.set(email, pair.accessToken);
  return pair.accessToken;
}

/**
 * A demo address for an account a flow creates, new on every try: the run (or the time), the
 * language and a random part, so a second try, a rerun or the other language never meets it.
 */
function newEmail(prefix, lang) {
  const run = process.env.GITHUB_RUN_ID || Date.now().toString(36);
  return `${prefix}-${run}${lang}${randomBytes(3).toString('hex')}@demo.on-set.app`;
}

/**
 * A new account made as the app makes one: Create account (with the consent the app sends), the
 * name, Choose your account, then Verify your email with the local fixed code. It has the run's
 * password and no profile yet, so signing in opens its setup.
 */
async function newAccount(email, lang, type, fullName) {
  const signedUp = await call('POST', '/auth/password/signup', null, {
    email,
    password: PASSWORD,
    consent: { ...SIGNUP_CONSENT, locale: lang },
  });
  await call('PATCH', '/me', signedUp.accessToken, { fullName });
  // Fresh tokens: the first ones still say "no type".
  const { accessToken } = await call('POST', '/auth/account-type', signedUp.accessToken, { type });
  await call('POST', '/auth/email/verify/send', accessToken);
  const verified = await call('POST', '/auth/email/verify', accessToken, { code: CODE });
  if (!verified?.emailVerified) fail(`${email} is not verified`);
  log(`new ${type.toLowerCase()} account: ${email}`);
}

const apply = async (talent, role) =>
  (await call('POST', `/roles/${role}/applications`, await signIn(talent.email), {})).id;
const shortlist = async (application) =>
  call('POST', `/applications/${application}/shortlist`, await signIn(PRODUCER), {});
const offer = async (application) =>
  (await call('POST', `/applications/${application}/book`, await signIn(PRODUCER), {})).id;
const accept = async (talent, booking) =>
  call('POST', `/bookings/${booking}/accept`, await signIn(talent.email), {});
const decline = async (talent, booking) =>
  call('POST', `/bookings/${booking}/decline`, await signIn(talent.email), {});

/** Applied, shortlisted and offered: the talent has an offer waiting. */
async function offerTo(talent, role) {
  const application = await apply(talent, role);
  await shortlist(application);
  return offer(application);
}

/** The shortlist opens the thread from an event, so it can take a moment to appear. */
async function threadOf(talent, application) {
  for (let attempt = 1; attempt <= 10; attempt++) {
    const { items } = await call('GET', '/threads/me', await signIn(talent.email));
    const thread = items.find((t) => t.context?.applicationId === application);
    if (thread) return thread.id;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  fail(`no thread for application ${application}`);
}

// ── Escaping for Maestro, which matches text as a regular expression ─────────────────────────
const pattern = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ── Days as the shoot-plan calendar names them ───────────────────────────────────────────────
// The app's calendar (react-native-calendars) labels each day cell "Thursday 24 December 2026",
// in English in both app languages, and disables days before Cairo's today.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
  'September', 'October', 'November', 'December'];
function cairoDay(offsetDays = 0) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: 'numeric', day: 'numeric' })
      .formatToParts(new Date())
      .map((p) => [p.type, Number(p.value)]),
  );
  const day = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + offsetDays));
  return { y: day.getUTCFullYear(), m: day.getUTCMonth(), d: day.getUTCDate() };
}
const dayCell = ({ y, m, d }) => `.* ${d} ${MONTHS[m]} ${y}.*`;

// ── Flow 17's days, on the page the calendar opens on (the flow never turns a page) ───────────
// A month page starts on Saturday (the app's firstDay) and its last row shows the next month's
// first days; a tap on one of those turns the page to that month (DateRangeField).
const sameMonth = (a, b) => a.y === b.y && a.m === b.m;
const nextMonthOf = ({ y, m }) => (m === 11 ? { y: y + 1, m: 0 } : { y, m: m + 1 });
const addDays = ({ y, m, d }, n) => {
  const day = new Date(Date.UTC(y, m, d + n));
  return { y: day.getUTCFullYear(), m: day.getUTCMonth(), d: day.getUTCDate() };
};
function monthPage({ y, m }) {
  const lead = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 1) % 7;
  const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return { days, trailing: (7 - ((lead + days) % 7)) % 7 };
}
const onPage = (page, day) =>
  sameMonth(page, day) || (sameMonth(nextMonthOf(page), day) && day.d <= monthPage(page).trailing);

/**
 * The shoot starts three days ahead, so the "3 days before shoot" deadline is offered, and ends the
 * next day. When neither this month's page nor its last row holds that start (a month whose last
 * day ends the week, in its last three days), the shoot is this month's last day and the deadline
 * is picked on the calendar as today.
 */
function flow17Days() {
  const today = cairoDay(0);
  let start = cairoDay(3);
  let customDeadline = false;
  if (!onPage(today, start)) {
    start = { ...today, d: monthPage(today).days };
    customDeadline = true;
  }
  const next = addDays(start, 1);
  return { today, start, end: onPage(start, next) ? next : start, customDeadline };
}

// ── The seed's admin, who approves projects ──────────────────────────────────────────────────
/** A password hash as the backend writes it (ecc-backend src/common/crypto/password.ts). */
function passwordHash(plain) {
  const N = 2 ** 16;
  const r = 8;
  const p = 2;
  const salt = randomBytes(16);
  const key = scryptSync(plain, salt, 32, { N, r, p, maxmem: 128 * N * r * 2 });
  return ['scrypt', N, r, p, salt.toString('base64url'), key.toString('base64url')].join('$');
}

/**
 * The admin signs in with the run's password. A seed made without SEED_ADMIN_PASSWORD (as the
 * workflow's is) leaves it with none, and then it gets the run's. One with another password is
 * left as it is, and its sign-in below fails with what to do.
 */
function ensureAdminPassword() {
  const rows = sql(`SELECT ("passwordHash" IS NULL)::text FROM "User"
    WHERE email = ${sqlText(ADMIN)} AND role = 'ADMIN' AND "deletedAt" IS NULL`);
  if (rows.length !== 1) fail(`the seed's admin ${ADMIN} is missing`);
  if (rows[0][0] === 'true') {
    sql(`UPDATE "User" SET "passwordHash" = ${sqlText(passwordHash(PASSWORD))}
      WHERE email = ${sqlText(ADMIN)} AND role = 'ADMIN' AND "passwordHash" IS NULL`);
    log("the seed's admin signs in with the run's password from now on");
  }
}

let adminToken = null;
async function adminSignIn() {
  if (adminToken) return adminToken;
  ensureAdminPassword();
  const res = await fetch(`${API}/admin/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: ADMIN, password: PASSWORD }),
  });
  if (!res.ok) {
    fail(`the seed's admin could not sign in (${res.status}): seed the backend with SEED_ADMIN_PASSWORD unset or set to E2E_PASSWORD`);
  }
  adminToken = (await res.json()).accessToken;
  return adminToken;
}

// ── Projects made for one flow ───────────────────────────────────────────────────────────────
/** Differs on every set-up, so a second try (or another run on the same backend) makes new titles. */
const runTag = () => Date.now().toString(36).slice(-6);
/** A Cairo day as the app sends it: that day's midnight, UTC (shootDayToIso). */
const isoDay = ({ y, m, d }) =>
  `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}T00:00:00.000Z`;

/**
 * One of `owner`'s projects: shooting in two months, applications closing ten days before, with
 * these roles (open to anyone the flows pick). `live`: submitted, then approved by the seed's
 * admin. The "[E2E]" tag keeps its dates ahead (keepDatesAhead). Returns { id, title, roles }.
 */
async function makeProject(owner, title, roleTitles, { live = false } = {}) {
  const token = await signIn(owner);
  const project = await call('POST', '/projects', token, {
    title,
    typeKey: 'FILM',
    description: 'E2E demo project made by the test set-up.',
    city: 'Giza',
    governorate: 'Giza',
    shootStart: isoDay(cairoDay(60)),
    shootEnd: isoDay(cairoDay(62)),
    applyDeadline: isoDay(cairoDay(50)),
  });
  const roles = [];
  for (const roleTitle of roleTitles) {
    const role = await call('POST', `/projects/${project.id}/roles`, token, {
      title: roleTitle,
      headcount: 3,
      gender: 'FEMALE',
      category: 'ACTOR',
      payStatus: 'UNPAID',
      description: 'E2E demo role made by the test set-up.',
    });
    roles.push({ id: role.id, title: roleTitle });
  }
  if (live) {
    await call('POST', `/projects/${project.id}/submit`, token, {});
    await call('POST', `/admin/projects/${project.id}/approve`, await adminSignIn(), {});
  }
  log(`project made: ${title}${live ? ' (live)' : ''}`);
  return { id: project.id, title, roles };
}

/** A project type the picker offers, as its chip reads in this language (the server holds the labels). */
function projectTypeLabel(lang) {
  const keys = ['COMMERCIAL', 'SHORT_FILM', 'FILM'];
  const rows = sql(`SELECT key, "labelEn", "labelAr" FROM "ProjectTypeEntry"
    WHERE key IN (${keys.map(sqlText).join(', ')}) AND "archivedAt" IS NULL`);
  const labels = new Map(rows.map(([key, en, ar]) => [key, lang === 'ar' ? ar : en]));
  const key = keys.find((k) => labels.has(k));
  if (!key) fail('none of the seeded project types is offered');
  return labels.get(key);
}

/**
 * A new talent of this try for the producer to find by typing, never a seeded one: the seeded
 * names are Arabic, and Arabic typed or pasted through Maestro comes out with its letters out of
 * order. Its name is "E2E <word> <search>"; search (a letter and six digits) is what the producer
 * types, and it must find this profile alone before the flow starts. A new account made as the app
 * makes one, with the run's password, a profile (public, as every new profile is) and the try's
 * language. { email, name, search }.
 */
async function findableTalent(prefix, lang, word) {
  const search = `${word[0].toLowerCase()}${randomInt(100000, 1000000)}`;
  const email = newEmail(prefix, lang);
  const name = `E2E ${word} ${search}`;
  await newAccount(email, lang, 'TALENT', 'E2E Demo');
  const profile = await makeTalentProfile(email, name);
  await call('PATCH', '/me/locale', await signIn(email), { locale: lang });
  const { items } = await call('GET', `/talents?q=${search}`, await signIn(PRODUCER));
  if (items.length !== 1 || items[0].id !== profile.id) {
    fail(`the producer's search for ${search} finds ${items.length} talents, not the new profile alone`);
  }
  return { email, name, search };
}

/**
 * Flow 18's film back as the seed made it: rejected with its reason, no shoot dates, no roles (an
 * earlier try fixed it and sent it to review). Its roles' rows go with them (cascade).
 */
function resetRejectedFilm() {
  const film = `title = ${sqlText(REJECTED_FILM)} AND "deletedAt" IS NULL`;
  if (sql(`SELECT id FROM "Project" WHERE ${film}`).length !== 1) fail(`"${REJECTED_FILM}" not found`);
  sql(`DELETE FROM "Role" WHERE "projectId" IN (SELECT id FROM "Project" WHERE ${film})`);
  sql(`UPDATE "Project" SET status = 'REJECTED', description = ${sqlText(REJECTED_FILM_BRIEF)},
      "rejectionReason" = ${sqlText(REJECTED_REASON)}, "moderatedAt" = now(), "moderatedBy" = NULL,
      "submittedAt" = NULL, "rolesFrozen" = false, "shootMode" = 'RANGE', "shootDays" = '{}',
      "shootStart" = NULL, "shootEnd" = NULL, "applyDeadline" = NULL, "archivedAt" = NULL
    WHERE ${film}`);
}

// The date-of-birth calendar's last day: 18 years before today, made in UTC and shown in the
// device's time zone (latestAdultDob in src/lib/talent-setup-form.ts, dateToYmd in DateField).
// The simulator runs on this machine, so the same time zone. Days after it are disabled.
function latestAdultDay() {
  const now = new Date();
  const latest = new Date(Date.UTC(now.getUTCFullYear() - 18, now.getUTCMonth(), now.getUTCDate()));
  return { y: latest.getFullYear(), m: latest.getMonth(), d: latest.getDate() };
}

// ── Talents made for one flow ────────────────────────────────────────────────────────────────
/**
 * A profile for a new talent account, as the app's setup sends it (buildCreateTalentProfile in
 * src/lib/talent-setup-form.ts): an adult actor in Giza. With it, signing in opens Today, not the
 * setup. Returns the profile ({ id, … }).
 */
async function makeTalentProfile(email, displayName) {
  return call('POST', '/talents/me', await signIn(email), {
    displayName,
    dob: '1995-03-14T00:00:00.000Z',
    gender: 'FEMALE',
    governorate: 'Giza',
    categories: ['ACTOR'],
    languages: ['Arabic'],
    dialects: ['EGYPTIAN'],
  });
}

/** A new talent of this try: an account made as the app makes one, with a profile. { email, name }. */
async function newTalent(prefix, lang, displayName) {
  const email = newEmail(prefix, lang);
  await newAccount(email, lang, 'TALENT', 'E2E Demo');
  await makeTalentProfile(email, displayName);
  // The bell's lines are written in the account's language.
  await call('PATCH', '/me/locale', await signIn(email), { locale: lang });
  return { email, name: displayName };
}

/** Bookmarked by the talent (the role must be open), as the role page's Save role does. */
const saveRole = async (talent, role) => call('POST', `/discover/roles/${role}/save`, await signIn(talent.email), {});
/** The producer stops casting the role (Close role); the project stays live. */
const closeRole = async (role) => call('POST', `/roles/${role}/close`, await signIn(PRODUCER), {});

/** A producer's company profile id (what a talent blocks). */
function producerProfileId(email) {
  const rows = sql(`SELECT pp.id FROM "ProducerProfile" pp JOIN "User" u ON u.id = pp."userId"
    WHERE u.email = ${sqlText(email)}`);
  if (rows.length !== 1) fail(`no producer profile for ${email}`);
  return rows[0][0];
}

/** The role as a talent opens it: the HTTP status of GET /discover/roles/:id (404 = not open). */
async function roleStatusFor(talent, role) {
  const res = await fetch(`${API}/discover/roles/${role}`, {
    headers: { authorization: `Bearer ${await signIn(talent.email)}` },
  });
  return res.status;
}

/**
 * A photo in the talent's gallery, uploaded as the app uploads one: an upload URL, the bytes put
 * there (the local backend's media stub, so local only), then registered. The image is the demo
 * PNG (a plain colour). `capturedAt` is the month the talent says it was taken.
 */
const DEMO_IMAGE = new URL('../media/demo-document.png', import.meta.url);
async function uploadPhoto(talent, { shotType, addToSlot = false, isPrimary = false, capturedAt }) {
  const token = await signIn(talent.email);
  const bytes = readFileSync(DEMO_IMAGE);
  const upload = await call('POST', '/media/upload-url', token, {
    kind: 'IMAGE',
    contentType: 'image/png',
    sizeBytes: bytes.length,
    purpose: 'ASSET',
    shotType,
    ...(addToSlot ? { addToSlot } : {}),
  });
  if (!isLocal(upload.uploadUrl)) fail(`the upload URL is not local (${new URL(upload.uploadUrl).hostname})`);
  const put = await fetch(upload.uploadUrl, { method: 'PUT', headers: upload.headers, body: bytes });
  if (!put.ok) fail(`PUT the demo photo → ${put.status}`);
  return call('POST', '/media', token, {
    key: upload.key,
    kind: 'IMAGE',
    isPrimary,
    sizeBytes: bytes.length,
    mimeType: 'image/png',
    shotType,
    capturedAt,
    ...(addToSlot ? { addToSlot } : {}),
  });
}

/** The talent's bell, waited on until it holds these notice types (events are written as they land). */
async function noticesOf(talent, types) {
  for (let attempt = 1; attempt <= 20; attempt++) {
    const { items } = await call('GET', '/notifications/me?limit=50', await signIn(talent.email));
    const found = types.map((type) => items.find((n) => n.type === type));
    if (found.every(Boolean)) return found;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  fail(`no ${types.join(', ')} notices for ${talent.email}`);
}

/** A role search as the talent makes it in Roles: the ids it finds (the first page). */
async function rolesFound(talent, query) {
  const { items } = await call('GET', `/discover/roles?${new URLSearchParams(query)}`, await signIn(talent.email));
  return items.map((role) => role.id);
}

// ── The app's copy in a given language (flow 35 switches to the other one) ───────────────────
const locales = {};
function localeText(lang, key) {
  locales[lang] ??= JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${lang}.json`, import.meta.url), 'utf8'));
  const text = key.split('.').reduce((node, part) => node?.[part], locales[lang]);
  if (typeof text !== 'string') fail(`no ${key} in src/i18n/locales/${lang}.json`);
  return text;
}
/** A key's text in src/i18n/locales/<lang>.json, as a pattern (as strings-env.mjs makes them). */
function copyIn(lang, key) {
  const text = localeText(lang, key);
  if (text.includes('{{')) fail(`no plain ${key} in src/i18n/locales/${lang}.json`);
  return pattern(text);
}
/**
 * A key's text with its {{placeholders}} filled in, as a pattern. A value of null matches
 * anything; `isolated` lets anything sit around each value (the app wraps names in direction marks).
 */
function copyWith(lang, key, values, { isolated = false } = {}) {
  return localeText(lang, key)
    .split(/(\{\{[^}]+\}\})/)
    .map((piece) => {
      const name = piece.match(/^\{\{\s*(\w+)/)?.[1];
      if (!name) return pattern(piece);
      if (!(name in values)) fail(`no value for {{${name}}} in ${key}`);
      if (values[name] === null) return '.*';
      return isolated ? `.*${pattern(String(values[name]))}.*` : pattern(String(values[name]));
    })
    .join('');
}
// A governorate as the app names it (src/lib/location-labels.ts: English as stored, Arabic by name;
// the workflow checks out no src/lib, so the two the flows pick are here).
const GOVERNORATE_AR = { Cairo: 'القاهرة', Alexandria: 'الإسكندرية' };
const governorateIn = (lang, governorate) => pattern(lang === 'ar' ? GOVERNORATE_AR[governorate] : governorate);
/** Settings → Language's line in that language: the language's own name. */
const ownLanguageName = (lang) => copyIn(lang, lang === 'en' ? 'settings.languageEnglish' : 'settings.languageArabic');

// ── Flow 38's limits (ecc-backend src/shared: SUPPORT_REQUESTS_PER_HOUR / _PER_DAY, ──────────
// GENERAL_REPORTS_PER_DAY). The flow sends one request and one report each try.
const SUPPORT_PER_HOUR = 3;
const SUPPORT_PER_DAY = 10;
const GENERAL_REPORTS_PER_DAY = 5;

// ── Flows ────────────────────────────────────────────────────────────────────────────────────
const named = (lang) => ({ TALENT_EMAIL: NAMED_TALENT[lang].email, TALENT_NAME: NAMED_TALENT[lang].name });

const FLOWS = {
  // Welcome, sign-up and reset need nothing beyond the seed: the named demo talent.
  '01-welcome': async (lang) => named(lang),
  '02-sign-up': async (lang) => named(lang),
  '03-sign-up-existing-email': async (lang) => named(lang),
  '04-reset-password': async (lang) => named(lang),

  // A talent with a password, who has not applied to the film's extras role.
  '05-talent-signs-in-and-applies': async () => {
    const [talent] = freshTalents(roleId(FILM, EXTRAS), 1);
    await signIn(talent.email);
    return { TALENT_EMAIL: talent.email, TALENT_NAME: pattern(talent.name) };
  },

  // A new application to the film's extras role for the producer to review.
  '06-producer-reviews-and-offers': async () => {
    const [talent] = freshTalents(roleId(FILM, EXTRAS), 1);
    await apply(talent, roleId(FILM, EXTRAS));
    return { TALENT_EMAIL: talent.email, TALENT_NAME: pattern(talent.name) };
  },

  // An offer waiting for the talent's answer.
  '07-talent-accepts-offer': async () => {
    const role = roleId(FILM, EXTRAS);
    const [talent] = freshTalents(role, 1);
    await offerTo(talent, role);
    return { TALENT_EMAIL: talent.email, TALENT_NAME: pattern(talent.name) };
  },
  '08-talent-declines-offer': async () => {
    const role = roleId(FILM, EXTRAS);
    const [talent] = freshTalents(role, 1);
    await offerTo(talent, role);
    return { TALENT_EMAIL: talent.email, TALENT_NAME: pattern(talent.name) };
  },

  // One offer accepted and one declined, for the producer.
  '09-producer-sees-answers': async () => {
    const role = roleId(FILM, EXTRAS);
    const [booked, declined] = freshTalents(role, 2);
    await accept(booked, await offerTo(booked, role));
    await decline(declined, await offerTo(declined, role));
    await signIn(PRODUCER);
    return { BOOKED_NAME: pattern(booked.name), DECLINED_NAME: pattern(declined.name) };
  },

  // An accepted booking with no call time or notes yet, and the days the flow picks: today for a
  // time that has passed (12:00 AM), then tomorrow at 8:45 PM. On a month's last day tomorrow is
  // on the calendar's next page, so the flow stays on today and picks 11:45 PM.
  '10-call-time-and-notes': async () => {
    const role = roleId(FILM, EXTRAS);
    const [talent] = freshTalents(role, 1);
    await accept(talent, await offerTo(talent, role));
    await signIn(PRODUCER);
    const today = cairoDay(0);
    const tomorrow = cairoDay(1);
    const sameMonth = tomorrow.m === today.m;
    return {
      TALENT_EMAIL: talent.email,
      TALENT_NAME: pattern(talent.name),
      PLAN_TODAY: dayCell(today),
      PLAN_DAY: dayCell(sameMonth ? tomorrow : today),
      PLAN_HOUR: sameMonth ? '8' : '11',
    };
  },

  // An accepted booking whose shoot has ended (the series, moved into the past).
  '11-after-the-shoot': async () => {
    const role = seriesRoleWithSeat();
    const [talent] = freshTalents(role.id, 1);
    await accept(talent, await offerTo(talent, role.id));
    moveShootIntoPast(SERIES);
    await signIn(PRODUCER);
    return {
      TALENT_EMAIL: talent.email,
      TALENT_NAME: pattern(talent.name),
      ROLE_TITLE: pattern(role.title),
    };
  },

  // A shortlisted talent with an unread message from the producer.
  '12-messages': async (lang) => {
    const role = roleId(FILM, EXTRAS);
    const [talent] = freshTalents(role, 1);
    const application = await apply(talent, role);
    await shortlist(application);
    const thread = await threadOf(talent, application);
    const text = lang === 'ar' ? 'مرحبا من فريق التصوير E2E' : 'Hello from the casting team E2E';
    await call('POST', `/threads/${thread}/messages`, await signIn(PRODUCER), { body: text });
    return { TALENT_EMAIL: talent.email, TALENT_NAME: pattern(talent.name), PRODUCER_MESSAGE: pattern(text) };
  },

  // A new talent account with no profile; the flow sets it up. The display name it types (Latin in
  // both runs: see the flow), a free number, the calendar's last date of birth and the day after it
  // (too young), or "none" when that day is on the next month's page.
  '13-talent-setup': async (lang) => {
    const email = newEmail('setup13', lang);
    await newAccount(email, lang, 'TALENT', 'E2E Talent Setup');
    const latest = latestAdultDay();
    const next = new Date(latest.y, latest.m, latest.d + 1);
    const displayName = 'E2E Talent Setup';
    if (pattern(displayName) !== displayName) fail('the display name must read the same as a pattern');
    return {
      ACCOUNT_EMAIL: email,
      DISPLAY_NAME: displayName,
      PHONE: freePhone(),
      DOB_LATEST: dayCell(latest),
      DOB_TOO_YOUNG:
        next.getMonth() === latest.m ? dayCell({ y: next.getFullYear(), m: next.getMonth(), d: next.getDate() }) : 'none',
    };
  },

  // A new producer account with no profile; the flow sets it up. The seeded studio's number (taken)
  // and a free one.
  '14-producer-setup': async (lang) => {
    const email = newEmail('setup14', lang);
    await newAccount(email, lang, 'PRODUCER', 'E2E Producer Setup');
    return { ACCOUNT_EMAIL: email, TAKEN_PHONE: phoneOf(PRODUCER), PHONE: freePhone() };
  },

  // A demo talent with the run's password, and a code that is not the local fixed code.
  '15-auth-errors': async () => {
    const [talent] = freshTalents(roleId(FILM, EXTRAS), 1);
    await signIn(talent.email);
    return { TALENT_EMAIL: talent.email, WRONG_CODE: CODE === '111111' ? '222222' : '111111' };
  },

  // A demo talent with the run's password.
  '16-sign-out-and-return': async () => {
    const [talent] = freshTalents(roleId(FILM, EXTRAS), 1);
    await signIn(talent.email);
    return { TALENT_EMAIL: talent.email };
  },

  // ── 17-26: the producer's own work ──

  // The verified producer makes a project in the app; the flow's own script then approves it as
  // the seed's admin (scripts/approve-project.js), so the admin must be able to sign in. Days: see
  // flow17Days. Typed values are Latin; the type and the place are named in the app's language.
  '17-create-and-submit-project': async (lang) => {
    ensureAdminPassword();
    await signIn(PRODUCER);
    const tag = runTag();
    const { today, start, end, customDeadline } = flow17Days();
    return {
      PROJECT_TITLE: `E2E Rooftop ${tag}`,
      ROLE_TITLE: `E2E Lead ${tag}`,
      PROJECT_TYPE: pattern(projectTypeLabel(lang)),
      PLACE_QUERY: PLACE.en,
      PLACE_CITY: pattern(PLACE[lang]),
      SHOOT_START: dayCell(start),
      SHOOT_END: dayCell(end),
      DEADLINE_TODAY: dayCell(today),
      DEADLINE_CUSTOM: customDeadline ? 'yes' : 'no',
      API_URL: API,
      ADMIN_EMAIL: ADMIN,
    };
  },

  // The seeded rejected film, back as the seed made it.
  '18-rejected-project': async () => {
    resetRejectedFilm();
    await signIn(PRODUCER);
    const { start, end, customDeadline, today } = flow17Days();
    return {
      FILM_TITLE: pattern(REJECTED_FILM),
      REJECTED_REASON: pattern(REJECTED_REASON),
      ROLE_TITLE: `E2E Crowd ${runTag()}`,
      SHOOT_START: dayCell(start),
      SHOOT_END: dayCell(end),
      DEADLINE_TODAY: dayCell(today),
      DEADLINE_CUSTOM: customDeadline ? 'yes' : 'no',
    };
  },

  // New projects for this try alone: a live one to edit, close a role of and finish, a live one to
  // archive, and a draft to delete. The seeded projects are left as they are.
  '19-manage-project': async () => {
    const tag = runTag();
    const live = await makeProject(PRODUCER, `[E2E] Manage live ${tag}`, [`Lead ${tag}`, `Extras ${tag}`], {
      live: true,
    });
    const archived = await makeProject(PRODUCER, `[E2E] Manage archive ${tag}`, [`Host ${tag}`], { live: true });
    const draft = await makeProject(PRODUCER, `[E2E] Manage draft ${tag}`, []);
    return {
      LIVE_TITLE: pattern(live.title),
      CLOSE_ROLE_TITLE: pattern(live.roles[0].title),
      ARCHIVE_PROJECT: pattern(archived.title),
      DRAFT_TITLE: pattern(draft.title),
    };
  },

  // A live project of this try with one role and three new applicants, seeded talents applied
  // through the API. Their display names (Arabic) are told apart by the whole name.
  '20-work-through-applicants': async () => {
    const tag = runTag();
    const project = await makeProject(PRODUCER, `[E2E] Applicants ${tag}`, [`Lead ${tag}`], { live: true });
    const role = project.roles[0];
    const talents = freshTalents(role.id, 3);
    if (new Set(talents.map((t) => t.name)).size !== 3) fail('two of the three demo talents share a display name');
    for (const talent of talents) await apply(talent, role.id);
    await signIn(PRODUCER);
    const [a, b, c] = talents.map((t) => pattern(t.name));
    return { PROJECT_TITLE: pattern(project.title), NAME_A: a, NAME_B: b, NAME_C: c };
  },

  // A talent of this try to find by name (findableTalent: the producer types TALENT_SEARCH). The
  // no-results step filters on Non-binary, which no talent is: one stored so would make it find
  // someone.
  '21-search-talent': async (lang) => {
    const [nonBinary] = sql(`SELECT count(*) FROM "TalentProfile" WHERE gender = 'NON_BINARY'`);
    if (nonBinary[0] !== '0') fail('a talent profile is Non-binary: flow 21 counts on none being so');
    const talent = await findableTalent('search21', lang, 'Search');
    return { TALENT_SEARCH: talent.search, TALENT_NAME_RE: pattern(talent.name) };
  },

  // The producer's saved list starts empty (anything an earlier try left is removed), and a talent
  // of this try to find by name and save (findableTalent: the producer types TALENT_SEARCH).
  '22-saved-talent': async (lang) => {
    const token = await signIn(PRODUCER);
    for (let page = 0; page < 20; page++) {
      const { items } = await call('GET', '/producers/me/saved-talent?limit=50', token);
      if (items.length === 0) break;
      for (const item of items) await call('DELETE', `/talents/${item.id}/save`, token);
    }
    const talent = await findableTalent('saved22', lang, 'Keep');
    return { TALENT_SEARCH: talent.search, TALENT_NAME_RE: pattern(talent.name) };
  },

  // A live project of this try with two open roles (for an actress, as the new talent is), and a
  // talent of this try on neither (findableTalent: the producer types TALENT_SEARCH): the producer
  // invites them to both in the app.
  '23-invitations': async (lang) => {
    const tag = runTag();
    const project = await makeProject(PRODUCER, `[E2E] Invite ${tag}`, [`Host ${tag}`, `Dancer ${tag}`], {
      live: true,
    });
    const talent = await findableTalent('invite23', lang, 'Invite');
    return {
      TALENT_EMAIL: talent.email,
      TALENT_SEARCH: talent.search,
      TALENT_NAME_RE: pattern(talent.name),
      PROJECT_TITLE: pattern(project.title),
      APPLY_ROLE: pattern(project.roles[0].title),
      DECLINE_ROLE: pattern(project.roles[1].title),
    };
  },

  // A live project of this try with two shortlisted talents on its role, and an older client link
  // on it that has expired (made through the API, then its end moved into the past). The flow
  // names the link it makes NEW_LINK.
  '24-client-link': async () => {
    const tag = runTag();
    const project = await makeProject(PRODUCER, `[E2E] Client link ${tag}`, [`Extras ${tag}`], { live: true });
    const role = project.roles[0];
    const talents = freshTalents(role.id, 2);
    const applications = [];
    for (const talent of talents) {
      const application = await apply(talent, role.id);
      await shortlist(application);
      applications.push(application);
    }
    const old = await call('POST', `/projects/${project.id}/client-links`, await signIn(PRODUCER), {
      name: `E2E old link ${tag}`,
      roleId: role.id,
      applicationIds: [applications[0]],
      includePhotos: true,
      includeNotes: false,
      requirePin: false,
      expiresInDays: 1,
    });
    sql(`UPDATE "ClientLink" SET "expiresAt" = now() - interval '1 day' WHERE id = ${sqlText(old.id)}`);
    // Both names are Latin letters, digits and spaces: typed as they are, and safe as patterns.
    return {
      PROJECT_TITLE: pattern(project.title),
      NEW_LINK: `E2E pin link ${tag}`,
      OLD_LINK: old.name,
    };
  },

  // A draft of this try (one role) for the team, and the second producer with a password.
  '25-project-team': async () => {
    const tag = runTag();
    const project = await makeProject(PRODUCER, `[E2E] Team ${tag}`, [`Lead ${tag}`]);
    await signIn(SECOND_PRODUCER);
    return {
      PROJECT_TITLE: pattern(project.title),
      SECOND_EMAIL: SECOND_PRODUCER,
      SECOND_EMAIL_RE: pattern(SECOND_PRODUCER),
    };
  },

  // The unverified producer with nothing filed (what an earlier try sent is removed) and a complete
  // draft of this try, whose review step shows the go-live note. PHOTO names the system photo
  // picker's cell for the demo image the flow adds to the library today ("Photo, December 24,
  // 4:12 PM": this year's photos have no year; "Photo, Today, …" kept too; the simulator keeps this
  // machine's clock). It ends at the cell's time, so the grid's own label, which lists every photo
  // after it, doesn't match. The simulator's own sample photos are years old.
  '26-unverified-producer': async () => {
    sql(`DELETE FROM "Verification" WHERE "userId" = (SELECT id FROM "User" WHERE email = ${sqlText(SECOND_PRODUCER)})`);
    const draft = await makeProject(SECOND_PRODUCER, `[E2E] Go live ${runTag()}`, ['Lead']);
    const now = new Date();
    const month = MONTHS[now.getMonth()];
    return {
      SECOND_EMAIL: SECOND_PRODUCER,
      DRAFT_TITLE: pattern(draft.title),
      PHOTO: `Photo, (Today|${month.slice(0, 3)}[a-z]* ${now.getDate()}(, ${now.getFullYear()})?), [^,]*`,
    };
  },

  // ── 27-34: the talent's roles, applications, profile, blocks and bell ──

  // The seeded roles: a search for "E2E" with Cairo and Actor finds the film's wife role, and with
  // Alexandria and Actor finds nothing (checked here first, as the talent's own search). The cities
  // and the Filters button's counts in the app's language.
  '27-search-roles': async (lang) => {
    const wife = roleId(FILM, 'الزوجة');
    const [talent] = freshTalents(wife, 1);
    const cairo = await rolesFound(talent, { q: 'E2E', governorate: 'Cairo', category: 'ACTOR', limit: '50' });
    if (!cairo.includes(wife)) fail('the search for E2E, Cairo and Actor does not find the film\'s wife role');
    const alexandria = await rolesFound(talent, { q: 'E2E', governorate: 'Alexandria', category: 'ACTOR', limit: '50' });
    if (alexandria.length > 0) fail(`the search for E2E, Alexandria and Actor finds ${alexandria.length} roles, not none`);
    return {
      TALENT_EMAIL: talent.email,
      CITY_CAIRO: governorateIn(lang, 'Cairo'),
      CITY_ALEXANDRIA: governorateIn(lang, 'Alexandria'),
      FILTERS_ONE: copyWith(lang, 'search.filters.titleCount', { count: 1 }),
      FILTERS_TWO: copyWith(lang, 'search.filters.titleCount', { count: 2 }),
    };
  },

  // A new talent of this try (nothing saved yet) and a live project of this try with two roles: the
  // talent saved one and the producer then closed it; the other is open and not saved. Tiles read
  // "role · project, …"; the undo line names the role alone.
  '28-saved-roles': async (lang) => {
    const tag = runTag();
    const talent = await newTalent('saved28', lang, 'E2E Saved Demo');
    const project = await makeProject(PRODUCER, `[E2E] Bookmarks ${tag}`, [`Open ${tag}`, `Closed ${tag}`], {
      live: true,
    });
    const [open, closed] = project.roles;
    await saveRole(talent, closed.id);
    await closeRole(closed.id);
    return {
      TALENT_EMAIL: talent.email,
      TAG: tag,
      OPEN_TILE: `.*${pattern(open.title)}.*Bookmarks ${tag}.*`,
      CLOSED_TILE: `.*${pattern(closed.title)}.*Bookmarks ${tag}.*`,
    };
  },

  // A new talent of this try and roles they can't apply to: one they applied to, one they saved
  // that the producer then closed, and one in a project whose applications closed yesterday (the
  // deadline moved into the past, as time would). A fourth is open; the flow's own script closes it
  // while the talent fills in the application (scripts/close-role.js, as the producer).
  '29-roles-you-cant-apply-to': async (lang) => {
    const tag = runTag();
    const talent = await newTalent('cant29', lang, 'E2E Cant Apply Demo');
    const project = await makeProject(
      PRODUCER,
      `[E2E] Cant apply ${tag}`,
      [`Applied ${tag}`, `Closed ${tag}`, `Closing ${tag}`],
      { live: true },
    );
    const [applied, closed, closing] = project.roles;
    await apply(talent, applied.id);
    await saveRole(talent, closed.id);
    await closeRole(closed.id);
    const late = await makeProject(PRODUCER, `[E2E] Late ${tag}`, [`Late ${tag}`], { live: true });
    sql(`UPDATE "Project" SET "applyDeadline" = now() - interval '1 day' WHERE id = ${sqlText(late.id)}`);
    for (const role of [closed.id, late.roles[0].id]) {
      const status = await roleStatusFor(talent, role);
      if (status !== 404) fail(`role ${role} still opens for the talent (${status})`);
    }
    const tile = (role, projectWord) => `.*${pattern(role.title)}.*${projectWord} ${tag}.*`;
    return {
      TALENT_EMAIL: talent.email,
      TAG: tag,
      APPLIED_TILE: tile(applied, 'Cant apply'),
      CLOSED_TILE: tile(closed, 'Cant apply'),
      CLOSING_TILE: tile(closing, 'Cant apply'),
      LATE_TILE: tile(late.roles[0], 'Late'),
      CLOSING_ID: closing.id,
      LATE_ID: late.roles[0].id,
      API_URL: API,
    };
  },

  // A new talent of this try with one application, made through the API, which the producer has
  // seen (the board marks it so when it shows them).
  '30-my-applications': async (lang) => {
    const tag = runTag();
    const talent = await newTalent('apps30', lang, 'E2E Applications Demo');
    const project = await makeProject(PRODUCER, `[E2E] My apps ${tag}`, [`Applied ${tag}`], { live: true });
    const role = project.roles[0];
    await apply(talent, role.id);
    await call('POST', `/projects/${project.id}/applications/seen`, await signIn(PRODUCER), { roleId: role.id });
    return { TALENT_EMAIL: talent.email, ROLE_ROW: `.*${pattern(role.title)}.*` };
  },

  // A new talent of this try with a profile named OLD_NAME, no bio and no links.
  '31-edit-profile': async (lang) => {
    const talent = await newTalent('edit31', lang, 'E2E Edit Demo');
    return { TALENT_EMAIL: talent.email, OLD_NAME: talent.name };
  },

  // A new talent of this try with, made through the API, three Digitals (the group holds four) and
  // one portfolio photo, the cover, all said to be taken two years ago. PHOTO is the system photo
  // picker's cell for the demo image the flow adds to the library today (as for 26). The labels the
  // flow reads, in the app's language: Manage media's rows and Skills.
  '32-photos-and-skills': async (lang) => {
    const talent = await newTalent('media32', lang, 'E2E Media Demo');
    const now = new Date();
    const oldYear = now.getUTCFullYear() - 2;
    const capturedAt = new Date(Date.UTC(oldYear, 5, 1)).toISOString();
    for (let i = 0; i < 3; i++) await uploadPhoto(talent, { shotType: 'DIGITALS', addToSlot: true, capturedAt });
    await uploadPhoto(talent, { shotType: 'OTHER', isPrimary: true, capturedAt });
    const photo = copyIn(lang, 'profile.media.photo');
    const cover = copyIn(lang, 'profile.media.coverPhoto');
    const taken = copyWith(lang, 'profile.media.taken', { month: null });
    const digitals = localeText(lang, 'profile.gallery.slot.DIGITALS');
    const month = MONTHS[now.getMonth()];
    const skill = lang === 'ar' ? 'سباحة' : 'Swimming';
    return {
      TALENT_EMAIL: talent.email,
      PHOTO: `Photo, (Today|${month.slice(0, 3)}[a-z]* ${now.getDate()}(, ${now.getFullYear()})?), [^,]*`,
      // Portfolio rows: "Photo, [Cover photo · ]Taken <Mon YYYY>[ · N months old]".
      OLD_COVER_ROW: `${photo}, ${cover} · ${taken}${oldYear} · .*`,
      OLD_ROW: `${photo}, ${taken}${oldYear} · .*`,
      NEW_ROW: `${photo}, ${taken}${now.getUTCFullYear()}`,
      NEW_COVER_ROW: `${photo}, ${cover} · ${taken}${now.getUTCFullYear()}`,
      ADD_DIGITAL: copyWith(lang, 'profile.gallery.addShot', { slot: digitals }),
      DIGITALS_3: `${pattern(digitals)} · ${copyWith(lang, 'profile.gallery.groupCount', { n: 3, max: 4 })}`,
      DIGITALS_FULL: `${pattern(digitals)} · ${copyWith(lang, 'profile.gallery.groupCount', { n: 4, max: 4 })}`,
      SKILL_HIT: `${pattern(skill)}, .*`,
      REMOVE_SKILL: copyWith(lang, 'profile.skills.removeA11y', { skill }),
      SKILLS_ONE_PICKED: copyWith(lang, 'profile.skills.pickedCount', { picked: 1, max: null }),
      ONE_SKILL: copyWith(lang, 'editProfile.summary.skills_one', { count: 1 }),
      SKILLS_ROW_ONE: `${copyIn(lang, 'wizard.craft.skillsLabel')}, ${copyWith(lang, 'funnel.skills.count_one', { count: 1 })}`,
    };
  },

  // A new talent of this try with an accepted booking on a live project of this try (applied,
  // shortlisted, offered, accepted: the chat about it is open), and the lines Block shows for it.
  '33-block-a-producer': async (lang) => {
    const tag = runTag();
    const talent = await newTalent('block33', lang, 'E2E Block Demo');
    const project = await makeProject(PRODUCER, `[E2E] Block ${tag}`, [`Booked ${tag}`], { live: true });
    const role = project.roles[0];
    const application = await apply(talent, role.id);
    await shortlist(application);
    await threadOf(talent, application);
    await accept(talent, await offer(application));
    // What the app's Block sheet asks first (GET /talents/me/block-preview): this booking alone.
    const preview = await call(
      'GET',
      `/talents/me/block-preview?producerId=${producerProfileId(PRODUCER)}`,
      await signIn(talent.email),
    );
    const cancels = preview.cancelsBookings.map((b) => b.roleTitle);
    if (cancels.length !== 1 || cancels[0] !== role.title) fail(`Block would cancel ${cancels.join(', ') || 'nothing'}`);
    const values = { role: role.title, project: project.title, date: null };
    return {
      TALENT_EMAIL: talent.email,
      ROLE_TITLE: pattern(role.title),
      // One booking: "Your booking for <role> in <project> on <date> will be cancelled." (or with
      // no date, when the booking has none ahead).
      BLOCK_CANCELS: `(${copyWith(lang, 'block.sheet.happens.cancelsOne', values, { isolated: true })}|${copyWith(
        lang,
        'block.sheet.happens.cancelsOneNoDate',
        values,
        { isolated: true },
      )})`,
    };
  },

  // A new talent of this try whose bell got real notices: shortlisted, a message from the producer
  // and an offer, each from the event itself (the API's shortlist, message and offer). Their
  // titles as the server wrote them, in the account's language. And a second new talent with an
  // empty bell (checked).
  '34-notifications': async (lang) => {
    const tag = runTag();
    const talent = await newTalent('bell34', lang, 'E2E Bell Demo');
    const project = await makeProject(PRODUCER, `[E2E] Notices ${tag}`, [`Notices ${tag}`], { live: true });
    const application = await apply(talent, project.roles[0].id);
    await shortlist(application);
    const thread = await threadOf(talent, application);
    await call('POST', `/threads/${thread}/messages`, await signIn(PRODUCER), { body: `E2E notice message ${tag}` });
    await offer(application);
    const [shortlisted, message, offered] = await noticesOf(talent, [
      'APPLICATION_SHORTLISTED',
      'MESSAGE_RECEIVED',
      'BOOKING_ISSUED',
    ]);
    const quiet = await newTalent('quiet34', lang, 'E2E Quiet Demo');
    const { items } = await call('GET', '/notifications/me', await signIn(quiet.email));
    if (items.length > 0) fail(`a new talent's bell is not empty (${items.map((n) => n.type).join(', ')})`);
    const unread = copyIn(lang, 'notifications.unreadA11y');
    // A row reads "[Unread. ]<title>. <body>. <when>".
    const row = (notice) => `${pattern(notice.title)}\\. .*`;
    return {
      TALENT_EMAIL: talent.email,
      QUIET_EMAIL: quiet.email,
      SHORTLISTED_UNREAD: `${unread}\\. ${row(shortlisted)}`,
      MESSAGE_UNREAD: `${unread}\\. ${row(message)}`,
      OFFER_UNREAD: `${unread}\\. ${row(offered)}`,
      SHORTLISTED_READ: row(shortlisted),
      ANY_UNREAD: `${unread}\\. .*`,
    };
  },

  // A demo talent who has not applied to the film's extras role (its role page offers Apply), and
  // the other language's words for Settings, which strings.json holds only in the run's language:
  // the page's title, its Back button and the Language row ("Language, English" / "اللغة, العربية").
  '35-settings': async (lang) => {
    const other = lang === 'en' ? 'ar' : 'en';
    const [talent] = freshTalents(roleId(FILM, EXTRAS), 1);
    await signIn(talent.email);
    return {
      TALENT_EMAIL: talent.email,
      LANGUAGE_NAME: ownLanguageName(lang),
      OTHER_SETTINGS: copyIn(other, 'settings.title'),
      OTHER_BACK: copyIn(other, 'common.back'),
      OTHER_LANGUAGE: copyIn(other, 'settings.language'),
      OTHER_LANGUAGE_NAME: ownLanguageName(other),
    };
  },

  // A new talent of this try, public as every new profile is, that the producer finds by typing
  // TALENT_SEARCH (findableTalent: "E2E Privacy p" and six digits).
  '36-privacy': async (lang) => {
    const talent = await findableTalent('privacy36', lang, 'Privacy');
    return { TALENT_EMAIL: talent.email, TALENT_SEARCH: talent.search, TALENT_NAME_RE: pattern(talent.name) };
  },

  // A throwaway talent made for this try alone, never a seeded account: a new account with a
  // profile, so signing in opens Today. The flow deletes it.
  '37-delete-account': async (lang) => {
    const email = newEmail('delete37', lang);
    await newAccount(email, lang, 'TALENT', 'E2E Demo');
    await makeTalentProfile(email, 'E2E Delete Demo');
    return { TALENT_EMAIL: email };
  },

  // A demo talent who can still send a support request and a general report: under the backend's
  // per-account limits, so a second try or another run within the hour doesn't meet them.
  '38-help-and-legal': async () => {
    const rows = sql(`
      SELECT u.email FROM "User" u JOIN "TalentProfile" tp ON tp."userId" = u.id
      WHERE u.email IN (${TALENTS.map(sqlText).join(', ')})
        AND u."deletedAt" IS NULL AND u."suspendedAt" IS NULL AND tp."deletedAt" IS NULL
        AND (SELECT count(*) FROM "SupportRequest" s WHERE s."userId" = u.id
             AND s."createdAt" > now() - interval '1 hour') < ${SUPPORT_PER_HOUR}
        AND (SELECT count(*) FROM "SupportRequest" s WHERE s."userId" = u.id
             AND s."createdAt" > now() - interval '1 day') < ${SUPPORT_PER_DAY}
        AND (SELECT count(*) FROM "Report" r WHERE r."reporterId" = u.id AND r."subjectType" = 'GENERAL'
             AND r."createdAt" > now() - interval '1 day') < ${GENERAL_REPORTS_PER_DAY}`);
    const free = new Set(rows.map(([email]) => email));
    const email = TALENTS.find((e) => free.has(e));
    if (!email) fail('every demo talent has reached the support or report limit');
    await signIn(email);
    return { TALENT_EMAIL: email };
  },

  // A demo talent, the film's extras role (its link opens the role page), and the backend switch
  // scripts/run.sh starts for this flow (scripts/backend-switch.mjs): it must know how to start
  // this backend again before the flow may stop it.
  '39-links-and-lost-connection': async () => {
    const switchUrl = process.env.E2E_SWITCH_URL ?? '';
    if (!isLocal(switchUrl)) fail('E2E_SWITCH_URL is not a local address: run 39 through scripts/run.sh');
    const res = await fetch(`${switchUrl}/`).catch(() => null);
    const state = res ? await res.json().catch(() => null) : null;
    if (!res?.ok || !state?.ready) {
      fail(`the backend switch can't stop and start this backend: ${state?.reason ?? 'not reachable'}`);
    }
    const role = roleId(FILM, EXTRAS);
    const [talent] = freshTalents(role, 1);
    await signIn(talent.email);
    return { TALENT_EMAIL: talent.email, ROLE_ID: role, SWITCH_URL: switchUrl };
  },

  // ── 40-41: every main screen, at the default text size and again at the largest (run.sh) ──

  // A new talent of this try with something on every tab: on a live project of this try, an offer
  // waiting on one role and an accepted booking on the other (each with its chat).
  '40-talent-tour': async (lang) => {
    const tag = runTag();
    const talent = await newTalent('tour40', lang, 'E2E Tour Demo');
    const project = await makeProject(PRODUCER, `[E2E] Tour ${tag}`, [`Offer ${tag}`, `Booked ${tag}`], { live: true });
    const [offered, booked] = project.roles;
    await offerTo(talent, offered.id);
    await accept(talent, await offerTo(talent, booked.id));
    return {
      TALENT_EMAIL: talent.email,
      OFFER_ROLE: pattern(offered.title),
      BOOKED_ROLE: pattern(booked.title),
    };
  },

  // The verified producer with a live project of this try and a shortlisted applicant on it (whose
  // chat is open): a talent of this try, whom the producer also finds by typing TALENT_SEARCH
  // (findableTalent).
  '41-producer-tour': async (lang) => {
    const tag = runTag();
    const project = await makeProject(PRODUCER, `[E2E] Tour ${tag}`, [`Lead ${tag}`], { live: true });
    const role = project.roles[0];
    const talent = await findableTalent('tour41', lang, 'Tour');
    const application = await apply(talent, role.id);
    await shortlist(application);
    await threadOf(talent, application);
    await signIn(PRODUCER);
    return {
      PROJECT_TITLE: pattern(project.title),
      ROLE_TITLE: pattern(role.title),
      TALENT_SEARCH: talent.search,
      TALENT_NAME_RE: pattern(talent.name),
    };
  },
};

// ── Main ─────────────────────────────────────────────────────────────────────────────────────
const [flow, lang = 'en'] = process.argv.slice(2);
if (!flow || !(flow in FLOWS)) fail(`unknown flow "${flow}". Known: ${Object.keys(FLOWS).join(', ')}`);
if (!['en', 'ar'].includes(lang)) fail(`language must be en or ar, got ${lang}`);

clearSignInLimits();
// Flow 11's own series stays in the past once moved; every other flow brings it forward again.
keepDatesAhead();
const values = await FLOWS[flow](lang);
log(`${flow} (${lang}) ready: ${Object.keys(values).join(', ') || 'nothing to prepare'}`);
process.stdout.write(
  Object.entries(values)
    .flatMap(([name, value]) => ['-e', `${name}=${value}`])
    .join('\0'),
);
