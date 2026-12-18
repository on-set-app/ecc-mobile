# Project applications (redirect)

**Route:** `/projects/[id]/applications` · **File:** `app/projects/[id]/applications.tsx`
**Status:** a redirect since simplification step 4.

The applicants list is now the project page itself: `/projects/[id]` opens a live or closed project on its applicants board (New · Shortlist · Offers · Booked, with Not this time and Cancelled and declined in "…"). This route stays for old links and notification routes and redirects there:

- `folder` → `segment`: `to_review` → New, `shortlist` → Shortlist, `booked` → Booked, `no` → Not this time (`parseBoardView` in `src/lib/project-board.ts`).
- `roleId` is passed through; a one-role project always opens on its role.
