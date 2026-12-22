# Project applications (redirect)

**Route:** `/projects/[id]/applications` · **File:** `app/projects/[id]/applications.tsx`
**Status:** a redirect since simplification step 4.

The applicants list is now the project page itself: `/projects/[id]` opens a live or closed project on its applicants board (New · Shortlist · Offers · Booked · Rejected, the last being the Not this time folder; Cancelled and declined is in "…"). This route stays for old links and notification routes and redirects there:

- `folder` → `segment`: `to_review` → New, `shortlist` → Shortlist, `booked` → Booked, `no` → Rejected (Not this time) (`parseBoardView` in `src/lib/project-board.ts`).
- `roleId` is passed through; a one-role project always opens on its role.
