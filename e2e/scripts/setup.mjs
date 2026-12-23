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
// would make it (sign up, apply, shortlist, offer, accept, decline, messages). The database is
// written directly only for those counters and dates, and for flow 11's shoot moved into the past.
//
// Local only: the API and the database must be on this machine; anything else is refused.
// Demo accounts and demo data only; the repository and the run's artifacts are public.
import { execFileSync } from 'node:child_process';
import { randomBytes, randomInt } from 'node:crypto';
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

// The date-of-birth calendar's last day: 18 years before today, made in UTC and shown in the
// device's time zone (latestAdultDob in src/lib/talent-setup-form.ts, dateToYmd in DateField).
// The simulator runs on this machine, so the same time zone. Days after it are disabled.
function latestAdultDay() {
  const now = new Date();
  const latest = new Date(Date.UTC(now.getUTCFullYear() - 18, now.getUTCMonth(), now.getUTCDate()));
  return { y: latest.getFullYear(), m: latest.getMonth(), d: latest.getDate() };
}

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

  // A new talent account with no profile; the flow sets it up. The display name it pastes (an
  // Arabic one in the Arabic run), a free number, the calendar's last date of birth and the day
  // after it (too young), or "none" when that day is on the next month's page.
  '13-talent-setup': async (lang) => {
    const email = newEmail('setup13', lang);
    await newAccount(email, lang, 'TALENT', 'E2E Talent Setup');
    const latest = latestAdultDay();
    const next = new Date(latest.y, latest.m, latest.d + 1);
    const displayName = lang === 'ar' ? 'موهبة تجريبية' : 'E2E Talent Setup';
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
