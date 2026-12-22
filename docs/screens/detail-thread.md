# Thread detail (chat)

**Route:** `/threads/[id]` · **File:** `app/threads/[id].tsx`
**Who sees it:** Both sides of a conversation (talent + producer). Viewer role is inferred: it's whatever the counterparty is NOT.

## Purpose
1:1 chat around an application, with the live booking offer rendered as an interactive card inside the stream. Producers can also issue (or re-issue) a booking offer from here.

## Entry points
- Messages tab inbox rows; notification actionRoutes (`/threads/:id`).

## UI structure
- **ThreadHeader**: back chevron, counterparty Avatar + name + optional "Verified" Tag, eyebrow "ROLE TITLE · Project title". Animated hairline fades in on scroll.
- Inverted `Animated.FlatList` of messages (newest at bottom, page size 50, cursor pagination on scroll-up via `onEndReached`).
  - Own bubbles: gold, end-aligned, asymmetric "tail" corner (RTL-flipped); counterparty: neutral surface, start-aligned; SYSTEM: centered glass pill + slim gold underline.
  - The SYSTEM `booking.issued` message whose `bookingId` matches the thread's embedded `thread.booking` renders as an interactive **BookingOfferCard** (accept / decline / request changes / cancel / mark complete, per viewer role + status). Older/superseded booking narrations stay plain pills.
  - The card shows the offer's **Usage rights** (`booking.usageTerms` on the thread's embedded `BookingView`, B8) to both sides when set: a full-width "Usage rights" label over the text, after the facts and before the note, wrapped in full (at most 1000 characters), each line in its own direction, read aloud as one "Usage rights, <text>" element. Nothing shows when it is null or missing (older servers).
  - Sanitization footnote below own bubble when the send response reported redactions ("We removed {{kinds}} — share them off-platform once booked."), kinds: phone number / email / link.
- "Send booking offer" primary button above the composer when `canSendOffer` (producer + `applicationStatus === 'SHORTLISTED'` + no live booking or last one DECLINED/CANCELLED).
- **Composer**: glass pill with transparent multiline input + 40pt circular gold send button (SVG paper-plane, RTL-mirrored). Disabled/placeholder "This conversation is closed." when `thread.state === 'CLOSED'`.
- Persistent caption under composer (unless CLOSED): "Contact details are shared automatically once a booking is confirmed."
- Owns **BookingReasonSheet** (decline/cancel, "Optional reason") and **SendOfferSheet** ("Send booking offer" + role/project context, hint "Pay terms come from the role and are locked when you send.", optional note, optional **Usage rights** with a "n / 1000" counter under it: `UsageTermsField`, the same field as the applicant screen's Send offer sheet). No Reply by day in the thread. The draft clears when the sheet closes; Send offer waits while the usage rights are over 1000 once trimmed.

## States
- Loading spinner; error: message + Back (`safeBack` → `/(tabs)/messages`).
- Empty thread: centered "No messages yet. Say hello and get the conversation going." (scaleY-flipped for the inverted list).
- Older-page loading spinner in the list footer. Polling every 8s while ready; poll failures silent.

## Actions & navigation out
- Load (focus): `GET /threads/:id` + `GET /threads/:id/messages?limit=50`; marks read `POST /threads/:id/read` (best-effort, also after new polled messages).
- Send: `POST /threads/:id/messages` — prepends the returned message; toast if sanitization stripped contact details.
- Booking actions on the offer card: `POST /bookings/:id/accept|decline|cancel|complete`; on success the whole thread reloads (`loadInitial`) to re-embed the updated booking + narration.
- "Request changes": no API — prefills the composer with "About the booking offer — could we adjust: " and focuses it.
- Send offer: `POST /applications/:id/book` (`issueBooking` with the thread's `context.applicationId`) then reload. The body comes from `issueBookingBody` (`src/lib/offer-extras.ts`): `note` and `usageTerms` each only when set (trimmed), never `replyBy`, so an offer without them sends what older builds send. A 400 `VALIDATION_FAILED` naming `usageTerms` shows under the field (until it is edited) and keeps the sheet open; any other refusal is a toast.

## Notes
- "Is this my bubble?" uses a display-name heuristic (`fromDisplayName !== counterparty.displayName`) — acknowledged edge case for identical names.
- Poll detects SYSTEM messages starting `booking.` and refetches the thread so a fresh offer becomes an interactive card without reopening.
- Only arriving bubbles animate (spring slide/scale); initial history renders static.
