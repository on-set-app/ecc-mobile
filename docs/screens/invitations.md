# Invitations (talent)

**Route:** `/invitations` · **File:** `app/invitations.tsx`
**Who sees it:** signed-in talent. A pushed screen; Back returns to Roles (or lands there on a cold start).

## Purpose
The producers' invitations to apply that are still waiting for an answer.

## Entry points
- "Invitations" under the Roles tab's segments, and Today's invitations row.
- Old links to My applications' Invitations segment (`/my-applications?segment=invitations`).

## UI structure
- **Navigation bar** (`NativeHeader`): system Back and "Invitations".
- One card per pending invitation (`InvitationCard`): the role and project, the producer (with the verified mark), how long ago, the producer's note, a clash with the talent's calendar, then View role (tinted) and Decline (ghost).

## States
- Loading spinner; error with Retry; empty: the "next scene" art and "No invitations right now."
- Pull to refresh.

## Actions & navigation out
- `listMyInvitations()` on focus and when booking data changes, filtered to PENDING on the device.
- View role → `/roles/[id]`; applying there answers the invitation.
- Decline → confirm sheet → `declineInvitation(id)` → toast, card removed.
