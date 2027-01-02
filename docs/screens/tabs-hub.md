# Today (talent)

**Route:** `/(tabs)/hub` · **File:** `app/(tabs)/hub/index.tsx` (sections in `src/screens/hub/TodaySections.tsx`, rules in `src/lib/talent-home.ts`)
**Who sees it:** signed-in talent; their landing tab.

## Purpose
What needs the talent today, in that order, and a few roles worth a look.

## UI structure
- **Navigation bar** (`NativeHeader`, the tab's own stack): large title "Today", collapsing on scroll, with the bell bar item (`useNotificationBell`: `bell`, `bell.badge` while anything is unread).
- **Offer card** (when an offer waits): the offer tag, "role · project", the terms, "View offer" (the screen's one primary), and "N more" / "Show less" when there are several.
- **Up next**: one card of icon rows, each left out when it has nothing to say: the next shoot (calendar), invitations to apply (paper plane; the projects they are from), the saved role closing soonest (clock), the profile nudge (camera), then My applications ("Track your applications and offers").
- The profile prompt cards (`TalentPromptCards`).
- **Roles for you**: four open roles as tiles in two columns (`RoleTile`, the same tile as the Roles tab), with "See all".
- Nothing to do: the "next scene" art, the all-clear line and "Browse roles". A read that failed shows an inline retry instead.

## States
- A skeleton on the first load; a full error with Retry when nothing could be read; partial failures retry inline. When the hub read fails, its retry line stands above Up next, which still holds My applications.

## Actions & navigation out
- Reads on focus and when booking data changes: the hub (`getHub`), the talent's bookings (offers and the next shoot), open roles, and their own profile.
- View offer → `/bookings/[id]`; the shoot row → its booking; invitations → `/invitations`; the saved role → `/roles/[id]`; the profile row → the page that adds the first missing item (`missingItemRoute`); My applications → `/my-applications`.
- Role tile → `/roles/[id]`; See all / Browse roles → the Roles tab.
