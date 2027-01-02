# ECC Mobile — Screen Map

Every screen in the app, one doc per screen. Generated from code on 2026-07-25 (branch `feat/marketplace-upgrade`). Each doc covers: route, audience, purpose, entry points, UI structure, states, actions, and gotchas.

## App flow at a glance

```mermaid
flowchart TD
    Start([App launch]) --> Onb[entry-onboarding]
    Onb --> Auth[auth-signin-signup]
    Auth --> RoleSel[entry-role-select]
    RoleSel -.->|password sign-up| Auth
    RoleSel -->|TALENT| TW[wizard-talent-onboarding] --> Tabs
    RoleSel -->|PRODUCER| PW[wizard-producer-onboarding] --> Tabs

    subgraph Tabs [Tab bar — role-gated]
        Explore[tabs-explore]
        Discover[tabs-discover<br/>producer only]
        Apps[tabs-applications]
        Msgs[tabs-messages]
        Projs[tabs-projects<br/>producer only]
        Prof[tabs-profile]
    end

    Explore -->|open role| Role[detail-role]
    Role -->|apply| Apps
    Discover -->|open talent| TPub[profile-talent-public]
    Discover -->|bookmark| SavedT[producer-saved-talent] -->|open talent| TPub
    TPub -->|invite to apply| Apps

    Projs -->|Needs you| Board
    Projs --> PNew[project-new] --> PDetail[project-detail<br/>board or overview]
    PDetail --> PRoles[project-roles] --> RB[project-role-builder]
    PDetail --> PLog[project-logistics]
    PDetail --> PRev[project-review]
    PDetail --> PSet[project-settings<br/>edit · finish · archive]
    PDetail --> PTeam[project-team]
    Projs --> PInv[project-invites]
    PDetail --> Board[applicants board<br/>New · Shortlist · Offers · Booked · Rejected] -->|open| AppDetail[detail-application]
    Board -->|Offers / Booked row| Bkg

    AppDetail -->|shortlist| Thread[detail-thread]
    AppDetail -->|book| Bkg[detail-booking]
    Thread -->|offer card| Bkg
    Apps -->|BOOKED row| Bkg
    Bkg -->|complete| Rating[rating section on detail-booking]

    Msgs --> Thread
    Prof -->|edit| EditT[edit-talent-profile]
    Prof -->|work types| WorkT[profile-work-types]
    Prof -->|edit a field| FieldEd[profile-field-editors]
    Prof -->|edit| EditP[edit-producer-profile]
    Prof -->|verify| VerP[verify-producer]
    Explore --> Notif[notifications] -->|deep link| AppDetail & Bkg & Role & Thread
```

## Index

### Entry & auth
| Doc | Route | Audience |
|---|---|---|
| [entry-onboarding](entry-onboarding.md) | `/welcome` | signed-out |
| [auth-signin-signup](auth-signin-signup.md) | `/auth/*`, `/verify-email` | signed-out (name step, Verify email: new account) |
| [entry-role-select](entry-role-select.md) | `/role` | new account (type not chosen) |
| [wizard-talent-onboarding](wizard-talent-onboarding.md) | `/talent-onboarding` | new talent |
| [guardian-setup](guardian-setup.md) | `/guardian-setup` | new guardian account (switch on only) |
| [wizard-producer-onboarding](wizard-producer-onboarding.md) | `/producer-onboarding` | new producer |

### Tabs
| Doc | Route | Audience |
|---|---|---|
| [tabs-layout](tabs-layout.md) | `/(tabs)` | all (role-gated tabs) |
| [tabs-hub](tabs-hub.md) | `/(tabs)/hub` | talent (Today) |
| [tabs-explore](tabs-explore.md) | `/(tabs)/explore` | talent (Roles) |
| [tabs-discover](tabs-discover.md) | `/(tabs)/discover` | producer |
| [tabs-applications](tabs-applications.md) | `/my-applications` (old `/(tabs)/applications` redirects) | talent |
| [invitations](invitations.md) | `/invitations` | talent |
| [saved-roles](saved-roles.md) | `/saved` | talent |
| [tabs-messages](tabs-messages.md) | `/(tabs)/messages` | both roles |
| [tabs-bookings](tabs-bookings.md) | `/(tabs)/bookings` | retired: redirects (producer → Projects, talent → My applications) |
| [tabs-projects](tabs-projects.md) | `/(tabs)/projects` | producer |
| [tabs-profile](tabs-profile.md) | `/(tabs)/` (index) | both (renders per role) |

### Detail & flow screens
| Doc | Route | Audience |
|---|---|---|
| [detail-role](detail-role.md) | `/roles/[id]`, `/roles/[id]/apply`, `/roles/[id]/applied` | talent (apply) |
| [detail-my-application](detail-my-application.md) | `/my-applications/[id]` | talent |
| [detail-application](detail-application.md) | `/applications/[id]` | producer |
| [detail-booking](detail-booking.md) | `/bookings/[id]` (talent: also `/accepted`, `/review`) | both (role-aware) |
| [detail-thread](detail-thread.md) | `/threads/[id]` | both participants |
| [notifications](notifications.md) | `/notifications` | both roles |
| [settings](settings.md) | `/settings`, `/notification-tiers`, `/privacy` (and the retired `/share-visibility`), `/support`, `/report`, `/sign-out`, `/legal` | both roles |
| [producer-saved-talent](producer-saved-talent.md) | `/saved-talent` | producer |

### Producer project pipeline
| Doc | Route |
|---|---|
| [project-new](project-new.md) | `/projects/new` |
| [project-detail](project-detail.md) | `/projects/[id]` (applicants board for live and closed projects; overview otherwise) and `/projects/[id]/details` (the overview, from the board's "…") |
| [project-roles](project-roles.md) | `/projects/[id]/roles` |
| [project-role-builder](project-role-builder.md) | `/projects/[id]/role-builder` |
| [project-logistics](project-logistics.md) | `/projects/[id]/logistics` |
| [project-review](project-review.md) | `/projects/[id]/review` |
| [project-settings](project-settings.md) | `/projects/[id]/settings` |
| [project-applications](project-applications.md) | `/projects/[id]/applications` (redirect to the board) |
| [project-team](project-team.md) | `/projects/[id]/team` (owner and members; invitations for the owner) |
| [project-invites](project-invites.md) | `/project-invites` (the invited producer's project invitations) |

### Public profiles & editing
| Doc | Route | Audience |
|---|---|---|
| [profile-talent-public](profile-talent-public.md) | `/profiles/talent/[id]` | both (invite CTA for producers) |
| [profile-talent-credits](profile-talent-credits.md) | `/profiles/talent/[id]/credits` | both |
| [profile-producer-public](profile-producer-public.md) | `/profiles/producer/[id]` | both |
| [edit-talent-profile](edit-talent-profile.md) | `/profile-edit` | talent |
| [profile-work-types](profile-work-types.md) | `/profile-work-types` | talent |
| [profile-field-editors](profile-field-editors.md) | `/profile-playing-age`, `/profile-training`, `/profile-brands`, `/profile-not-open-to`, `/profile-measurements`, `/profile-availability`, `/profile-intro-video` | talent |
| [edit-producer-profile](edit-producer-profile.md) | `/producer-profile-edit` | producer |
| [verify-producer](verify-producer.md) | `/verify-producer` (and the talent's `/verify-identity`) | producer (talent) |

### Settings: plan and agreements
| Doc | Route | Audience |
|---|---|---|
| [account-plan](account-plan.md) | `/plan/*` (retired: opens Settings) | nobody |
| [account-agreements](account-agreements.md) | `/agreements` | both roles |

## Guardian-managed minors: the switch

Everything for guardian-managed minors (B7) is **off** until the safety and legal check is done, and the server decides when it opens.

- The app reads `GET /v1/public/features` → `{ guardianMinors }` at launch, on sign-in and on coming back to the app (an answer under 60 s old is reused). Until a clear `true` arrives, and after any failed read (no answer in 8 s counts as failed), the switch is off (`src/lib/public-features.ts`, `src/store/public-features.ts`).
- Off, the app behaves exactly as before: "Parent / guardian" stays "Coming soon" and is never sent, the guardian setup screen sends nothing, the Guardian-managed marks never draw (even if a payload carries them), and the role editor asks nothing new and saves ADULT. `src/lib/guardian-minors.test.ts` proves it.
- On: Choose your account offers Parent / guardian; a guardian account sets up its child at [guardian-setup](guardian-setup.md); the child's profile, search card, applicant rows and the producer's thread carry "Guardian-managed" (the thread adds "via" the guardian's name, the only place a producer reads it); the role editor offers "Guardian-managed minors only".
- A 403 `ACCOUNT_TYPE_UNAVAILABLE` turns the switch off on this device at once and re-reads it.

## Shared surfaces (not routes, but user-visible)

Bottom sheets and overlays owned by screens above, documented inside them:
ReportSheet (public profiles), ConsentTicks (the stored ticks on apply, project review, both offer sheets and the report sheet), InviteToApplySheet (talent public profile), TalentSearchFilterSheet (discover), BookConfirmSheet (application detail), ReasonSheet (booking detail), RoleFilterSheet (Roles), SendOfferSheet + CancelDeclineSheet (thread), MediaViewerModal (talent profile gallery), DateField sheet (forms), rating input (booking detail).

## Conventions that apply everywhere

- **Design system:** the tokens (`src/design/tokens.ts`), light + dark first-class. The tab bar (`NativeTabs`), the navigation bar (`NativeHeader`), menus and confirmation dialogs are the system's own; glass on what you tap that sits on the page or floats (round buttons, the dock, sheets, photo overlays, the gold primary, page buttons, chips, search, the chat composer), never on content (DESIGN.md, Materials; guarded by `src/design/glass-usage.test.ts`).
- **i18n:** every string via react-i18next, EN + AR (RTL) with CLDR Arabic plurals.
- **Back navigation:** the native bar's system Back; with nothing under the screen it goes to the screen's `backFallback` (`safeBack()`).
- **Status colors:** single source `src/design/status-tones.ts` — declined-by-counterparty = danger, cancelled-by-requester = neutral.
- **Lists:** FlatList + cursor pagination (PAGE_SIZE 20), pull-to-refresh, loading/empty/error-with-retry states.
- **Feedback:** ToastProvider severities (success/info/warning/error); confirmations are the system confirmation dialog on iOS and the bottom sheet on Android and web (`useConfirmSheet`).
