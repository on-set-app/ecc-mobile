# Screen captures (PNG)

Captured from the Expo **web** bundle (Metro dev server, `http://localhost:8081`) with
Playwright Chromium — viewport 390x844, deviceScaleFactor 2, dark color scheme, locale
`en-US`. Backend: local API at `http://localhost:3000/v1` with seeded dev data.

Sessions were minted via the real OTP flow (`/auth/otp/request` + `/auth/otp/verify`,
dev code `000000`) and injected into `localStorage` before page load using the app's own
storage keys (`ecc.session.v1` = TokenPair JSON, `ecc.onboarded.v1` = `'1'` —
AsyncStorage falls back to raw localStorage keys on web).

Accounts:

- **Talent** — James Carter, `+201000000021`
- **Producer** — Phoenix Pictures, `+201000000020`

## Files

| PNG | Session | Route captured |
|---|---|---|
| entry-onboarding.png | signed out | /onboarding |
| entry-role-splash.png | signed out | /role-splash |
| entry-role-select.png | signed out | /role |
| auth-phone.png | signed out | /auth/phone |
| auth-verify.png | signed out | /auth/verify?phone=+201000000021 |
| tabs-explore.png | talent | /explore |
| tabs-applications.png | talent | /applications |
| tabs-messages.png | talent | /messages |
| tabs-profile.png | talent | / (redirects to (tabs) index) |
| detail-role.png | talent | /roles/[id] ("Lead — Daniel", not yet applied) |
| detail-booking.png | talent | /bookings/[id] (completed booking, ratings visible) |
| detail-thread.png | talent | /threads/[id] (thread with Phoenix Pictures) |
| notifications.png | talent | /notifications |
| edit-talent-profile.png | talent | /profile-edit |
| profile-producer-public.png | talent | /profiles/producer/[id] (Phoenix Pictures) |
| tabs-discover.png | producer | /discover |
| tabs-projects.png | producer | /projects |
| tabs-bookings.png | producer | /bookings |
| detail-application.png | producer | /applications/[id] (James Carter, BOOKED) |
| project-new.png | producer | /projects/new |
| project-detail.png | producer | /projects/[id] (مسلسل 2020) |
| project-roles.png | producer | /projects/[id]/roles |
| project-role-builder.png | producer | /projects/[id]/role-builder (Crossroads — rolesFrozen=false) |
| project-logistics.png | producer | /projects/[id]/logistics (Crossroads) |
| project-review.png | producer | /projects/[id]/review (Crossroads) |
| project-applications.png | producer | /projects/[id]/applications — "Booked" tab selected to show data |
| profile-talent-public.png | producer | /profiles/talent/[id] (James Carter) |
| profile-talent-credits.png | producer | /profiles/talent/[id]/credits |
| edit-producer-profile.png | producer | /producer-profile-edit |
| verify-producer.png | producer | /verify-producer |

## Skipped

- **wizard-talent-onboarding / wizard-producer-onboarding** — require a fresh account
  with an unconfirmed role; both seeded accounts already have complete profiles, so the
  wizards are unreachable without fabricating data.
- **tabs-layout** — documents the tab bar itself; visible in every tabs-*.png.

## Web-rendering caveats

- Captures are the **react-native-web** rendering; native-only effects (glass blur /
  BlurView, haptics) may render flat or differ slightly from device output.
- All seeded projects are already PUBLISHED, so project-review shows the read-back of a
  submitted project rather than a pre-submit draft.
- No page JS errors were recorded on any captured screen.
