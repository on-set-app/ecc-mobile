# Production round 4 — plan

Source: Notion "“Production phase” Round 3 of edits" (Youssif Bassily's space), read 2026-12-11,
plus the user's follow-ups in chat on 2026-12-11.
Called round 4 here because `production-round-3-plan.md` already exists (voice-over removal,
admin-managed skills, Egyptian Arabic — merged and deployed 2026-11-25).

Testers wrote these notes against the **round-2 TestFlight build (2026-11-24)**. Round 3 is merged
but has never reached a phone (GitHub Actions blocked on billing).

---

## §0 Facts from the code (origin/main: mobile afa25ed, backend 466c933, admin 68b23de)

| Note | What the code does today |
|---|---|
| Sign-up with a used email logs into the old account | Confirmed. `AuthService.verifyOtp` with `signup` on an existing address consumes the code, signs in, and `applySignup` **overwrites the old account's fullName**. Whatever role was picked in the funnel is ignored. |
| Producer sign-up is missing data | `producer-onboarding.tsx` has 3 steps: company type (`studio/agency/freelance/brand`), name + location + website + phone, then review. There's no individual-vs-company split, no ID, no commercial register. Verification is a separate screen (`verify-producer.tsx`). After onboarding the producer lands on Me. |
| Talent account types | `TalentCategory` code list: ACTOR, MODEL, EXTRA, CONTENT_CREATOR, COMMERCIAL_TALENT. VOICE_OVER was retired in round 3. Its migration remapped VOICE_OVER → ACTOR on talents, roles and saved searches **without recording who** had it. The archived voice skills still on those profiles are the only trace. Roles target categories (`Role.categories`), so this list drives sign-up, the role builder, discovery and saved searches. |
| Skills (12 groups, ~415 skills) | Skills are DB data: SkillGroup → SkillSection → Skill, admin CRUD, revisioned public endpoint. Prod has 8 groups, 12 sections and 108 skills. Level scales: LANG and PRO. |
| Agency / producer account types (29 in 4 groups) | `ProducerProfile.companyType` is a free string limited by the app to 4 values. |
| Project types (51 in 8 groups) | `ProjectType` Postgres enum with 8 values. `Project.coverUrl` already exists. |
| Project dates | Shoot dates are already required to **submit**: the client checks on Review and the server returns `PROJECT_SHOOT_DATES_REQUIRED`. But the Dates step lets you skip them and only complains at the end. The **application deadline is optional** ("Leave empty to keep the call open"). |
| Tapping the verification notification | The push and bell row carry `actionRoute`. Producer kinds route to `/verify-producer`, the **submit form**. There's no producer page listing their checks. |
| Notification permission | We **do** ask. On first arrival at Home (talent `/hub`, producer `/me`) we show our explainer (`/notification-primer`): Continue leads to the iOS prompt, and "Not now" shows it again after 14 days, at most twice. Not at first launch, which is right per HIG. **Gap:** once the iOS answer is "no", or after two "Not now"s, the app never mentions notifications again. Only the saved-search alert screen offers Open Settings. |
| App-icon count | The push payload never sets `badge`, and the app never calls `setBadgeCountAsync`. Sound works (the user confirmed). |
| Validation errors | `toast.showErrors()` fans validation errors out into **up to 5 stacked toasts** anchored at the bottom (safe-area + 16pt), which is right over every sticky primary button. 14 call sites do this (producer onboarding/edit, profile edit, profile complete, project new/logistics/review, role builder, verify-producer). 92 `showError` calls more need auditing. |
| Bottom-sheet actions | `SheetHeader`/`FormSheet` (22 sheets) use `HeaderTextButton`: plain ink text, with the confirm verb semibold. Send buttons in sheets are styled one by one. |
| Chat suggested messages | `ChatQuickBar` is a horizontal `ScrollView` above the composer, hidden while the keyboard is open. It mixes producer action buttons and reply chips. The extra space between it and the input is most likely the horizontal ScrollView stretching vertically (no `flexGrow: 0`). To confirm on device. |
| Block | Talent → producer only (`TalentProfile.blockedProducers`). It's silent, takes no reason, and leaves applications, bookings and threads as they were. |
| Icons | SF Symbols (`expo-symbols`) on iOS, `@expo/vector-icons` elsewhere. Reanimated 4 is installed. No Lottie. |
| Intro screens | `/welcome` is one screen: a 3-slide illustrated carousel plus the account-type cards. |

## §1 Decisions

**From the user (2026-12-11):**
- **Voice acting comes back** as a talent type, a skill section and the Voice & Audio project types.
  **No audio samples.**
- Notification sound works. Notification asks get a "notifications are off" tip system (C2).
- The user will send the intro photos. Don't download them from Notion.
- Project shoot dates and the application deadline are **required**.
- Validation errors, sheet primary actions and the chat suggestions get reworked (F, E4, E5).

**Mine** (the user said "do the best approach"; override any of them):
1. **Extra stays.** The Notion list of talent types leaves it out, but extras are a core casting need,
   it's live data, and dropping it would remap real people into the wrong type. That makes 9
   types.
2. **Existing email at sign-up → tell them, don't sign in silently.** Only after the code is checked
   (so nobody can probe which emails exist), the API answers `409 ACCOUNT_EXISTS {role}` without
   using up the code. The app shows "This email already has a talent/producer account" with two
   choices: **Sign in** (same code, no second email) or **Use another email**. It never overwrites
   the old name.
3. **Producer account types and project types become admin-managed lists**, following the skills
   pattern: DB tables, revisioned public endpoint, admin CRUD with Arabic and English labels,
   archive instead of delete. Talent types stay a code list, because sign-up, roles, discovery and
   saved searches branch on them.
4. **Producer sign-up:**
   - Pick the group (Agency / Production company / Independent professional / Brand or direct
     client), then the type.
   - Profile: name, contact person and job title (organizations only), phone, governorate and city;
     optional logo, about, website and social links.
   - Verification: commercial register or company papers for organizations; national ID through
     the Didit flow talent already uses for individuals.
   - "Later" is allowed, but **the first project can't go live until verification is approved**.
     That rides on the existing first-project admin review.
   - At the end they land on **Create project**.
   - No Country field: the market is Egypt-only.
5. **Existing data is kept and mapped, never dropped.**
   - Talent `MODEL` → a one-time "which kind of modeling?" prompt; roles that target any modeling
     type keep matching them meanwhile.
   - Talents carrying the archived voice skills get a one-time "Voice acting is back — add it?"
     prompt.
   - Producer `studio/agency/freelance/brand` → Media Production house / Advertising Agency /
     Producer / Brand.
   - Old project types map to their closest new type (the table goes in the PR).
   - Skills keep their stored keys wherever the same skill survives, and the archived voice skills
     are un-archived.
   - Projects already live without a deadline keep running and are asked for one at their next
     edit.
6. **Skill structure asks from the notes:**
   - a Professional background group with its own level scale (Familiar / Worked in it /
     Qualified);
   - languages keep LANG levels and accents become their own section;
   - driving gets a licence scale (Learner / Licensed / Professional).
7. **Blocking:**
   - Ask for a reason (short list plus optional text, with an "also report" switch that feeds
     moderation).
   - On block: withdraw the talent's open applications on that producer's projects, decline
     pending bookings, and close threads.
   - The producer gets a **neutral** notice ("<name> is no longer available for <project>"). Telling
     someone they were blocked can put the person who blocked them at risk.
   - No producer → talent block, since producers can already decline and remove applicants.
8. **Animated icons are our own** (no Lordicon licence):
   - iOS uses SF Symbol effects;
   - Android and our custom SVGs use Reanimated.

   They play on tab select, tile select, empty states and success moments, and are off under
   Reduce Motion.
9. **Main pages with photos/video: designs first.** The user picks before any code.
10. **The sheet's primary action is a filled pill in the brand colour.** iOS 26 guidance is to tint
    only the primary action; amber-coloured *text* on a light sheet would fail contrast, so it's a
    fill instead.
    - The confirm verb uses our existing primary button fill and label colour (the same as the
      app's main buttons, not a new style), at least 44pt.
    - Cancel stays plain text.
    - A destructive confirm is a red pill.
    - Disabled is a muted pill, never hidden.

    Built once in `SheetHeader`/`FormSheet`/`HeaderTextButton` and the shared send button, so all
    22 sheets change together.

## §1b Open

- ~~Waiting on text-free intro photos~~ — received 2026-12-11: mobile `docs/round-4/assets/intro-0{1,2,3}-*.jpg`
  (900×1600, 135–210 KB, no text). Use these; the older baked-text JPEGs are reference only.
- Notion headings with no details yet: "edit profile page (talent) — ta3delat" and "verification page
  for the producer account". A3 builds the producer verification page; the team's notes get folded
  in when they write them.

## §2 Workstreams

### A. Sign-up and accounts
- **A1 Existing email at sign-up** (backend + mobile). Decision 2. Tests:
  - existing email plus signup gives 409 and the code is still usable;
  - signing in with the same code then works;
  - the old name isn't overwritten;
  - new emails are unchanged.
- **A2 Producer sign-up rework** (backend + mobile + admin). Decision 4. That covers:
  - the account-type list seeded from the notes with their Arabic;
  - new ProducerProfile fields: accountGroup, accountType, contactName, jobTitle, about, social
    links;
  - a company-document verification kind;
  - the publish gate;
  - admin review showing the new fields and documents.
- **A3 Producer "Verification" page + notice routing.**
  - The page shows each check with its state, rejection reason and a resubmit action.
  - Approved/rejected notices open it for producers and Trust checks for talent, from both the
    push and the bell row.

### B. Lists (taxonomies)
- **B1 Talent types → 9:** Actor, Commercial Talent, Fashion/Editorial Modeling, Beauty Modeling,
  Fitness/Sports Modeling, Parts Modeling, Content creator/UGC, Voice acting, Extra.
  - VOICE_OVER is un-retired: its input coercion and its legacy-map entry are removed.
  - Modeling types are new values (Postgres `ADD VALUE`).
  - Updated: the category picker art, role builder, filters, saved searches, and decision 5's
    prompts.
  - No audio uploads come back.
- **B2 Skills → the notes' 12 groups (~415).**
  - An idempotent import through the migrate job bumps the revision, so phones refresh by ETag.
  - Codex drafts the Arabic in Egyptian colloquial per `docs/i18n/ar-eg-style.md`, and I review
    every label.
  - Includes the Voice Acting section, using the un-archived keys, and decision 6.
- **B3 Project types → 8 groups / 51 types**, admin-managed, including Voice & Audio Production. That
  means a table, the endpoint, admin CRUD, `Project.type` moving from enum to key, the grouped
  picker, and discovery and saved-search filters.

### C. Notifications
- **C1 App-icon count.**
  - Each push carries `badge` = unread bell + unread messages.
  - The app sets the count on open and clears it as things are read, including mark-all-read.
  - Android channel `showBadge`.
- **C2 "Notifications are off" tips.**
  - The first ask stays as is: our explainer on first arrival at Home, then iOS. I'll confirm it
    on device in the TestFlight pass.
  - Add one shared tip component whose button does the right thing: our explainer then iOS while
    iOS can still ask, otherwise **Open Settings**.
  - It appears at the moments it pays off:
    - top of the Notifications inbox;
    - the Settings → Notifications row, which shows "Off";
    - after a talent sends an application ("Get told the moment the producer replies");
    - after a producer submits a project ("Know when talent apply");
    - the Messages tab.
  - Limits: at most one tip per session, and each one can be dismissed for 30 days.
  - The status is re-checked whenever the app comes back to the foreground, so the tip disappears
    and the device registers as soon as notifications are switched on in Settings.

### D. Blocking
Decision 7. Backend:
- the block reason;
- the cascade (withdraw applications, decline pending bookings, close threads) in one transaction;
- the neutral notice and the moderation entry.

Mobile: the reason sheet and the confirmation copy. Tests cover each cascade branch.

### E. Look and feel
- **E1 Intro screens.**
  - Photos received 2026-12-11 and kept in mobile `docs/round-4/assets/` (text-free versions). They
    are 1080×1920 JPEGs, 200–560 KB.
  - **They have the English headline baked into the image.** Baked text can't switch to Arabic,
    VoiceOver can't read it, and it can't move clear of the notch and home bar on taller phones.
    So the headline is drawn live in our type, in amber, with the notes' EN and AR copy, and the
    photos are needed **without text**.
  - Asked the user for text-free exports. Until they arrive I build against these, and nothing
    ships with the baked text.
  - "Get Started" on slide 3 uses **our own primary button**, not the designer's amber pill (user,
    2026-12-11). It goes to the account-type choice, then sign-up.
  - Photos are compressed to WebP, about 150 KB each, and cover-fit so the sides crop on tall
    phones.
  - A dark gradient sits under the headline so the text passes contrast on the bright areas.
  - Swipe plus Skip. Shown until the first sign-in. Reduce Motion respected, RTL slide order.
- **E2 Main pages with photos and video.** Decision 9: design options for talent Home, producer Home, the
  project page and a talent card.
- **E3 Animated icons.** Decision 8.
- **E4 Primary action in every bottom sheet.** Decision 10. This covers sheet confirm verbs and the
  send buttons. Every sheet gets checked in light, dark, EN and AR.
- **E5 Chat suggestions, redesigned.**
  - Fix the gap: hold the strip to its content height and sit it 8pt above the input bar.
  - Reply chips become one compact row attached to the input bar. They stay visible while the
    keyboard is open (today they hide exactly when you're about to type) and fade out once the user
    starts typing or has sent their first message.
  - Tapping a chip fills the input with the cursor at the end. It still never sends by itself.
  - Producer actions (Request tape, Send offer…) move into a **+** button inside the input bar. They
    stay reachable for the whole conversation, and the strip stays one clean row of replies.
  - Arabic wording review, RTL order, 44pt targets, and tests in `chat-quick-actions.test.ts`.

### F. Validation errors (best practice, app-wide)
- An error shows **under its field**, in words plus a red border and icon (never colour alone),
  with one message per field.
- **Timing:** a field is checked when the user leaves it, and its error clears as soon as the input
  becomes valid. Nobody gets an error mid-typing.
- **On submit with problems:** no toasts. Scroll to and focus the first bad field, and
  VoiceOver/TalkBack announce "2 fields need attention".
- Server errors are mapped back to their fields. Anything not tied to a field becomes **one** inline
  message directly above the primary button, in the page flow, so it never floats over it.
- **Toasts are for results only** (Saved, Undo, network failures):
  - one error toast at a time;
  - the toast host lifts above any bottom button bar, so it can never cover the primary action.
- Wizard **Continue stays enabled** and shows what's missing when pressed. It's only disabled on
  single-choice steps, where the missing choice is obvious.
- Built once (`useFormErrors`, `FieldError`, `FormMessage`, scroll-to-first-error, and zod/API
  issues → field map). Then convert the 14 `showErrors` screens, audit the 92 `showError` calls,
  and remove `showErrors`.

### G. Required project dates
- On the **Dates & location step**, shoot dates and the **application deadline** are both marked
  required and checked there with F's inline errors. No waiting until Review.
- Deadline rules:
  - not in the past;
  - on or before the first shoot day;
  - quick picks "1 week before shoot" / "3 days before shoot" / pick a date.
- The server refuses submit without a deadline (new `PROJECT_APPLY_DEADLINE_REQUIRED`) and enforces
  the same rules on create and update.
- The deadline hint copy is updated in EN and AR ("Optional… Leave empty…" goes).
- Live projects without a deadline: decision 5.

## §3 Order and PRs (merge only on the user's OK)

1. **Fixes:** A1, A3, C1, C2, G.
2. **Forms and sheets:** F, E4, E5.
3. **Lists:** B1, B2, B3 + admin screens.
4. **Producer sign-up:** A2. Builds on B3's list mechanism and F's form errors.
5. **Blocking:** D.
6. **Look:** E1 (photos), E3, then E2 once a design is picked.

Each set is a backend / mobile / admin PR trio as needed. Worktrees and a scratch DB, /verify before
every commit, and a code review before each PR.

## §4 Getting it onto phones

Backend and admin deploy from this machine (manual runbook). **Nearly all of this is mobile**, and
round 3 still isn't on TestFlight. Options:
- **(a)** Fix GitHub billing: `testflight.yml` works again.
- **(b)** EAS Build, recommended if billing stays stuck. The app is already linked to an EAS project
  (`app.json` → `extra.eas.projectId`). It builds iOS in Expo's cloud with no Mac and no GitHub
  Actions. It needs a one-time `eas login` and Apple credentials from the user, plus an `eas.json`
  from me.

## §5 Status log
- 2026-12-11 — Notes read, code mapped, plan written.
- 2026-12-11 — User answers folded in: voice acting back without audio; keep Extra (my call);
  photos coming from the user. Added C2 tips, F, G and the E4/E5 redesigns. Waiting on the photos
  and a go.
- 2026-12-11 — User said go ("you may start now") and sent the text-free photos. Asked me to manage
  autocompact: keep this log current after every milestone so a compaction loses nothing.
  Set 1 (A1, A3, C1, C2, G) started. Conventions: one worktree + branch per workstream per repo
  (`.worktrees/r4-<ws>-api` / `-app`, branch `r4/<ws>`), integrated into `feat/production-round-4-set1`
  per repo → one PR per repo. Scratch DBs on the native cluster `localhost:5433` (`ecc_test_r4_<ws>`),
  redis DBs 11–14. Agent brief: `.planning/round4-agent-brief.md`.
- 2026-12-11 — User asked (mid-turn) whether this can run in the cloud so they can steer from the phone
  with the laptop closed; a claude-code-guide agent is checking the docs.
- 2026-12-11 — Set 1 agents launched in background (A1, A3, C1, C2, G), worktrees created off origin/main
  (backend 466c933, mobile afa25ed): `.worktrees/r4-{a1,a3,c1,g}-api`, `.worktrees/r4-{a1,a3,c1,c2,g}-app`,
  branch `r4/<ws>`. Redis DBs: a1=11, a3=12, c1=13, g=14. Agents commit only; I integrate, review, push, PR.
  A3 approach given: keep `/verify-producer` + `/verify-identity` route strings (old builds), make them
  status-first. C2: inbox + Settings tips always shown while off; "moment" tips 1/session, 30-day dismiss.
  G: validate deadline only when it or shootStart changes on update (legacy live projects stay editable).
- 2026-12-11 — Cloud answer (docs): an existing CLI session can't be pushed to the cloud (handoff is
  cloud→terminal only); `claude --cloud` starts a fresh session from a pushed GitHub branch, one repo,
  no context carried. Remote Control (phone) needs this laptop awake. Recommended to the user: keep the
  laptop awake with lid closed (systemd-inhibit lid-switch) and steer via Remote Control.
- 2026-12-11 — **Moved to the cloud** at the user's request (laptop can't stay on). Local agents stopped
  (no changes were lost; none had written anything), local r4/* worktrees removed. Plan, cloud agent
  brief, set-1 contract and handoff committed to `docs/round-4/` on `feat/production-round-4-set1` in
  backend and mobile (mobile also gets the clean intro photos in `docs/round-4/assets/`). One cloud
  session per repo runs set 1 and opens one PR per repo. **From here the status log of record is
  `docs/round-4/PLAN.md` on that branch**, not this file.
- 2026-12-11 — **Mobile cloud session started.** Baseline on `feat/production-round-4-set1` @ 92e21fc
  (= origin/main afa25ed + docs), Node 24.22: `pnpm typecheck` clean; `pnpm lint` 0 errors / 218
  warnings (pre-existing); `pnpm test --maxWorkers=3` 114 suites / 1344 tests pass. (With pnpm 10 the
  brief's `pnpm test -- --maxWorkers=3` passes the `--` through and finds no tests; use the form above.)
  Five subagents launched in parallel, worktrees `/home/user/ecc-wt/{a1,a3,c1,c2,g}`, branches `r4/<ws>`.
- 2026-12-11 — **A1 (mobile) merged** into `feat/production-round-4-set1` (r4/a1 ec4a816, merge 28cee5a):
  `ACCOUNT_EXISTS` sheet on `/auth/verify` (Sign in = same code, no signup; Use another email = back).
  Agent checks: typecheck clean, lint 0 errors / 218 warnings, 115 suites / 1366 tests. A3, C1, C2, G
  still running.
- 2026-12-11 — **C1 (mobile) merged** (r4/c1 97a6d29, a73c39e): `src/lib/app-badge.ts` owns the icon badge
  (server `badge`, fallback `unreadCount`; sync on start/foreground/mark-read/thread open; clear on
  sign-out; Android `showBadge: true` on existing channel ids). Agent checks: typecheck clean, lint
  0 errors / 218 warnings, 116 suites / 1379 tests. A3, C2, G still running.
- 2026-12-11 — **A3 (mobile) merged** (r4/a3 78c5833, db689a0): `/verify-producer` and `/verify-identity`
  are status pages; forms moved to `/verify-producer/submit` and `/verify-identity/start`; producer Me
  "Verification" row; notice routing via `src/lib/notice-route.ts`. Reads `submittedAt ?? createdAt`,
  `decidedAt ?? reviewedAt` (contract point for the PR). Integrated branch after A1+C1+A3: typecheck
  clean, 120 suites / 1457 tests pass. C2, G still running.
- 2026-12-11 — **C2 (mobile) merged** (r4/c2 907db12, 53665cd; merge e182bfd, one conflict in
  `app/_layout.tsx` resolved keeping both hooks): notifications-off tips (`src/lib/notification-tip.ts`,
  `push-permission-watcher.ts`, `NotificationsOffTip`), inbox + Settings row always while off, three
  moment tips 1/session with 30-day dismissal. Integrated branch after A1+C1+A3+C2: typecheck clean,
  122 suites / 1508 tests pass. G still running.
- 2026-12-11 — **G (mobile) merged** (r4/g f2dc500, a8ebaae; clean merge). All five workstreams are on
  `feat/production-round-4-set1`. Full checks on the integrated branch (Node 24.22): `pnpm typecheck`
  clean; `pnpm lint` 0 errors / 218 warnings (= baseline); `pnpm test --maxWorkers=3` 123 suites /
  1565 tests pass; `pnpm check:contrast` 90/90. Next: independent review, fixes, PR.
- 2026-12-11 — **Independent review done, findings fixed** (880dbc0, 252d188, de37c0b, 8e66802): legacy
  live project with no deadline and a started shoot can be saved again; a passed first shoot day errors
  on the shoot dates; only a focused screen claims the moment-tip slot; a verified producer with no
  check rows shows as approved; small nits. Final checks: `pnpm typecheck` clean; `pnpm lint` 0 errors /
  218 warnings; `pnpm test --maxWorkers=3` 123 suites / 1578 tests pass; `pnpm check:contrast` 90/90.
  Not run: anything on a device/simulator, anything against the real backend. Next: PR to `main`.
- 2026-12-11 — **Mobile PR opened:** https://github.com/on-set-app/ecc-mobile/pull/18
  (`feat/production-round-4-set1` → `main`, not merged). Worktrees and `r4/*` sub-branches removed.
  Waiting on the owner's review/merge and the on-device pass.
- 2026-12-11 — Backend session (ecc-backend PR #15) flagged two mobile points; both confirmed in the
  mobile code and fixed (39e8b81, c60c9f4): role cards judged the deadline by instant and showed
  "expired" on the deadline day itself (now Cairo-day based, new "Closes today" line); the instant
  `applyDeadline <= shootStart` and 24h-past refines on `applyDeadline` are dropped from the hand-ported
  project schemas (the Cairo-day rules in `apply-deadline.ts` cover them). Checks: typecheck clean, lint
  0 errors / 218 warnings, 123 suites / 1593 tests. The backend also says §G codes are **409** by owner
  decision; the mobile contract copy is not edited yet (awaiting the owner's word). Owner asked (via
  another chat, with Allow) to merge PR #18 once CI passes and to start TestFlight if possible.
- 2026-12-11 — PR #18 merged to `main` at the owner's request (merge ab284f3, CI green on 4f743c9);
  TestFlight workflow run 48873484564 on `main` succeeded.
- 2026-12-12 — **Set 2 re-planned from the owner's feedback** (decisions are at the top of
  `docs/round-4/SET2-CONTRACT.md`): email-first sign-up, intro photos + account-type screen + producer
  sign-up count as onboarding and come before the old set 2; Calendar is removed; icon motion and a
  Liquid Glass tab bar are added. Three mobile PRs: (1) sign-up + intro + account type + Calendar
  removal, (2) producer sign-up + business verification, (3) motion + tab bar.
  PR 1 work is on branch `claude/on-set-prod-r4-s1-mobile-4vzimh` (the session's branch, fast-forwarded
  to main ab284f3). Three subagents in worktrees `/home/user/ecc-wt/{signup,intro,calendar}`, branches
  `r4s2/<ws>`. Checks: `pnpm typecheck`, `pnpm lint` (0 errors / 218 warnings baseline),
  `pnpm test --maxWorkers=3` (123 suites / 1593 tests baseline).
- 2026-12-12 — **Calendar removal merged** into the set-2 branch (r4s2/calendar 91fe44e, ed62f59): screen,
  Home entry, role-detail link, calendar-only code/strings, the add-to-device-calendar prompt and the
  `expo-calendar` dependency. Frozen install OK; typecheck clean; 122 suites / 1557 tests pass.
  Sign-up and intro agents still running.
- 2026-12-12 — **Intro photo screens merged** into the set-2 branch (r4s2/intro ee1beb1, f66b086; one
  conflict in `route-inventory.json`, count set to 66): `/intro` with three WebP photos, live EN/AR
  headlines, Skip, Get Started, seen-until-first-sign-in gate. Headline copy is the agent's and needs
  the owner's confirmation. Typecheck clean; 125 suites / 1594 tests pass. Sign-up agent still running.
- 2026-12-12 — Owner-approved intro headlines applied (401305e). **Email-first sign-up merged** into the
  set-2 branch (r4s2/signup a733bca, 73ac9ac, 397db61; conflicts in `app/_layout.tsx`, `app/index.tsx`,
  `page-inventory.json` resolved keeping both sides): `/auth/email` → code → `/auth/account-type` (new
  users only, role + consent) → name → onboarding; `/welcome` and `/auth/login` are redirects; the intro
  exits to the email screen. Integrated: typecheck clean, lint 0 errors / 215 warnings, 126 suites /
  1689 tests pass. Next: independent review, fixes, PR 1.
- 2026-12-12 — **Independent review of PR 1 done, findings fixed** (54780bd, 4d9704e, c357c9d, 0fe2f30,
  ee076a4, bad1b01): half-created accounts finish as new accounts; self-blocked days dropped from
  conflicts; honest code screen after a failed resend; completion errors apart from verify errors; RTL
  intro first frame; signed-in guard on `/intro` and `/auth/*`; dead welcome strings removed. Final
  checks: typecheck clean; lint 0 errors / 215 warnings; 126 suites / 1729 tests; contrast 90/90.
  Not run: any device/simulator, any real backend, `expo prebuild` after removing `expo-calendar`.
- 2026-12-12 — **Set 2 PR 1 opened:** https://github.com/on-set-app/ecc-mobile/pull/19 (session branch →
  `main`, not merged). Worktrees and `r4s2/*` branches removed. Next: PR 2 (producer sign-up + business
  verification) once the backend confirms contract Part 2; PR 3 (icon motion, Liquid Glass tab bar).
- 2026-12-12 — Backend Part 1 (ecc-backend PR #16) reported merged and deployed. PR #19 checked against
  its notes and aligned (40b962d, 100207f): the role is always confirmed after a sign-up verify
  (whatever `isNewAccount` says); a `null` conflict draws nothing on talent screens. Owner wording
  applied: role cards "Talent" / "Producer / Agency" ("موهبة" / "منتج / وكالة"), "Terms of Service"
  ("شروط الخدمة") on the consent link, legal tab and Settings row; Arabic title stays "اختر نوع حسابك".
  Checks: typecheck clean; lint 0 errors / 215 warnings; 127 suites / 1732 tests.
- 2026-12-13 — **Set 2 PR 2 built** on `claude/on-set-prod-r4-s2-producer` (cut from PR #19's head
  eea224f): producer sign-up (company / individual), business-verification checklist and one-document
  submit, renewal, verification state on Me and Projects, go-live note, group lock in Edit profile.
  Built to the backend's relayed PR #17 names (now recorded at the top of SET2-CONTRACT Part 2).
- 2026-12-13 — **Set 2 PR 2 independent review:** 12 findings, all fixed (a8ee568..a454ad0): Didit
  renewal dead end, set-1 Resubmit picker on old servers, Projects banner read from the summary,
  sign-up resumes on the verification step, double-press guard, 409 handling, checklist edge cases.
  Left as is: same-photo detection by URI, pre-existing `toast.showErrors` in the wizard. Final
  checks: typecheck clean; lint 0 errors / 215 warnings; 133 suites / 1985 tests. Not run: any
  device/simulator, any real backend, the Didit native flow. Next: open PR 2 (stacked on #19); PR 3.
- 2026-12-13 — **Set 2 PR 2 opened:** https://github.com/on-set-app/ecc-mobile/pull/20 (stacked on #19, base is
  #19's branch; retarget to `main` once #19 merges; not merged). Next: PR 3 (icon motion proposal, Liquid
  Glass tab bar).
- 2026-12-13 — **PR #19 merged into `feat/production-round-4-set1`** at the owner's request (merge commit
  3f59f82; checks re-read green on eea224f just before; `main` untouched). PR #20 retargeted to the same
  branch; its CI is green on f3e71f8 (typecheck, lint, test).
- 2026-12-13 — **PR #20 merged** into `feat/production-round-4-set1` (Android native build green on
  bcbe9e6, run 49124224262), then **PR #21 merged** the round 4 branch into `main` (ce7cc4e) at the
  owner's request; its Android build was cancelled at the job time limit and not re-run (owner: iOS
  only). **TestFlight build 17.1** uploaded from `main` (run 49135873259). Backend PR #17 deployed first.
- 2026-12-16 — **Owner feedback on build 17.1.** (1) Entry screen with a Sign up / Sign in choice; the
  "You already have an account" step and the `/auth/email/status` call are gone, verify decides.
  (2) Producers land on Projects after sign-in (was Account: a leftover from when Me was the
  producer's only landing surface). Built on `r4s3/auth`, independently reviewed (nothing serious; four
  small fixes applied), merged into the session branch. Checks: typecheck clean; lint 0 errors / 215
  warnings; 133 suites / 1988 tests. Not run: any device or simulator, any real backend.
- 2026-12-16 — **PR 3 built** on `claude/on-set-prod-r4-s3-glass` (owner picked the recommended option):
  tab bar background is Liquid Glass on iOS 26, blur on older iOS, solid on Android and under Reduce
  Transparency (`expo-glass-effect` ~58.0.6, a native dependency); on iOS the bar floats and every tab
  screen is inset through one hook. Tab icons swap outline → filled and play one effect per selection
  (SF Symbol bounce on iOS, a short spring on Android, nothing under Reduce Motion);
  `docs/design/motion-guideline.md` added. Independent review: one real bug (the icon replayed on
  return from a pushed screen) and two small ones, all fixed. Not run: any device or simulator — glass
  appearance, legibility, insets and the bounce need the TestFlight pass.
- 2026-12-16 — **PR #22 and PR #23 merged into `main`** (207153c, 3eae4d2) on green typecheck/lint/test,
  no conflicts (Android does not gate, owner). TestFlight run 18 (49777767902) on 3eae4d2: CI, iOS project
  generation and archive passed (so `expo-glass-effect` compiles natively); the upload step failed with
  "exportArchive The network connection was lost" — build 18.1 was **not** uploaded (per the log).
  **Owner rule from now on: one TestFlight build only, once every round 4 item is finished. Start no
  TestFlight run until everything is final and the owner says so.**
- 2026-12-16 — **Next mobile-only set (owner): F, E4, E5.** No TestFlight run (one build only, once every
  round 4 item is final). **PR #24 merged** (67fca56): E4 sheet primary action is a filled pill, built
  once in `sheet-action.ts` / `HeaderTextButton` / `SheetBar` / `FormSheet` / `SheetHeader` plus a shared
  `SendButton`; E5 chat suggestions as one row on the input bar, producer actions behind "+" (and the
  open-tape-request check now reads the newest event). Each independently reviewed; fixes applied.
  **F (field errors)** built on `r4s4/fielderr`: `useFormErrors`, `FieldError`, `FormMessage`,
  `BottomBar`, results-only toasts; `showErrors` removed; 8 form screens, Review, sign-up steps converted.
  Review found four real bugs (double bottom inset, server error blocking retry, closed section with an
  error, off-screen form message), all fixed. Checks: typecheck clean; lint 0 errors / 215 warnings;
  142 suites / 2137 tests; contrast 90/90. Not run: any device or simulator.
- 2026-12-16 — Mobile: three remaining tracks started.
  **E3 (icon motion, rest)** merged as #27 (61d92ba). It adds the shared `AnimatedIcon` and
  `useSelectIconTrigger`, with a spring on the press that selects a tile, success moments
  (verification, booking accepted, submitted) and a one-time empty-state entrance, and puts the tab
  icon on the same primitive. The review found four low issues (quick tab re-bounce, booked-art
  replay after retry, entrance replay on rotate, arm left over after a no-op press), all fixed.
  Checks: typecheck clean; lint 0 errors / 215 warnings; 142 suites / 2170 tests; contrast 90/90;
  CI green. Not run: device or simulator. No strings changed.
  **Set 3 contract** `docs/round-4/SET3-CONTRACT.md` was agreed with the backend and merged as #26
  (33640d2). It uses the owner's seven block reasons; unblock reopens the threads the block closed;
  a group flip is not refused, so the app locks the group. Owner questions 1 and 3–5 use the
  defaults. The mobile build waits on the backend endpoints being merged.
  **E2 design options** are on the design reference https://claude.ai/artifact/2HWWrNLZJwKFvva962rgp4. The
  owner picked Talent Home B and Project page B with text-first role cards (a type icon and colour
  cover, no role or project media). Producer Home and the Talent card are still to pick. Nothing is
  built from the design options yet.
- 2026-12-16 — Mobile: **E2 main pages merged.** The owner picked Talent Home B (with Arabic),
  Producer Home B, Project page B and Talent search A. Role and project covers are text-first: a
  project-type icon and colour tile plus the producer line, because roles and projects have no
  media.
  **#29** (e407edb), Talent search A:
  - a 2-column 4:5 headshot grid with "★ 4.8 (3)";
  - a reel badge reading the optional `reel` field (backend #18, not deployed: no badge until
    then);
  - height removed;
  - review: 2 low findings, fixed.
  **#30** (1bb2fcc):
  - type-colour tokens, incl. teal and plum, also added to the ON-SET design system;
  - `ProjectTypeTile` and `ProducerLine`;
  - text-first RoleCard;
  - Talent Home dashboard, with every offer reachable, Next shoot, Tape due and Roles for you;
  - new talent project page, with siblings from a feed search until a backend project-roles
    endpoint exists;
  - a shared apply gate with a deadline check;
  - producer Today rows, each loaded independently;
  - review: 10 findings, all fixed.
  Checks on #30 merged with main: typecheck clean; lint 0 errors / 215 warnings; 150 suites /
  2285 tests; contrast all pass; CI green. Not run: device or simulator.
  Open with the owner and backend:
  - "Tapes to review" now counts To-review applications that have a tape;
  - producer cover upload (`coverUrl`) is still on producer screens;
  - a project-roles endpoint for talent.
- 2026-12-16 — Mobile: **set 3 items merged into `main`**, each on green CI (typecheck, lint, test) after
  an independent review with every finding fixed. Each item is built to SET3-CONTRACT and works with an
  older server.
  - #32 (9e12ad5): producer cover upload hidden; a saved `coverUrl` is kept.
  - #35 (97b9ed7): project roles via `GET /v1/discover/roles?projectId=`, falling back on an old server.
  - #36 (510df77): blocking with 7 reasons, a note required for OTHER, a report option, and
    `TALENT_UNAVAILABLE`.
  - #37 (69cb58e): talent types (10 values with the MODEL alias), one-time prompts and dismiss, cap 12.
  - #38 (cd5d213): producer account types and sign-up extras.
    - Sign-up: group → type → profile, with contact person and job title (never shown to talent),
      about, social links and a deferred logo.
    - LinkedIn is on (backend confirmed it); verified producers can't change their group.
  - #39 (64ce7c4): skills with 4 level scales; `levelScales` labels; the cache key moves to v2 so a list
    cached by an older build is fetched again.
  Built-in producer-type and skill lists are placeholders until Mario sends the real lists.
  Waiting on the backend: #22 project types. Not run: device or simulator. No TestFlight build, no deploy.
- 2026-12-16 — Mobile: **#41 project types merged** (6fbe942) on green CI, after an independent review whose
  7 findings were all fixed. That completes every set 3 mobile item.
  - The type list comes from `GET /v1/taxonomy/project-types` and is cached as `ecc.projectTypes.v1`.
  - Create/edit send `typeKey` to a new server and `type` to an older one, never both; edit sends it only
    when it changed.
  - Every type shown resolves through the list (label in AR/EN, icon and colour from `legacyType`).
  - Filters use `projectTypeKey`/`projectTypeGroup`, mapped to the old `projectType` until the server
    answers or on an older server.
  - The built-in list is the backend's starting list (8 types in "general") with my placeholder labels.
  Mario cancelled the post-deploy end-to-end test for now: no Maestro, no CI job, no checklist.
  Not run: device or simulator. No TestFlight build, no deploy.
