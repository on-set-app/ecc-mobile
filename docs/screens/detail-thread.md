# Thread detail (chat)

**Route:** `/threads/[id]` · **File:** `app/threads/[id].tsx`
**Who sees it:** both sides of a conversation (talent + producer). The viewer's role is whichever the counterparty is not.

> **Project team (B6).** A teammate's message (`fromSide` is the viewer's side, `fromId` someone else's) sits on the viewer's side with the teammate's company name over the bubble (`messagePlacement`, `src/lib/project-team.ts`). Without `fromSide` (older server) bubbles are placed by `fromId` as before; with no user id yet, viewer-side bubbles carry no name. A teammate's message counts as the viewer's side having spoken, so the canned openers go.

## Purpose
A 1:1 chat around an application, with the live booking offer as an interactive card inside it. Producers can also send (or re-send) a booking offer from here. Either side can reply to a message and pin the conversation.

## Entry points
- Inbox rows; notification routes (`/threads/:id`).

## UI structure
- **ChatHeader**: the native navigation bar (`NativeHeader`) with the system Back and, in the title's place (`titleView`), the other side's photo (32, in a 44 pt button), name and verified mark, and the guardian line under it when there is one. The name is the screen's header and is never inside a button. The photo opens the applicant (producer) or the producer's profile (talent, when the server sent `profileId`); not from a closed thread. While the thread loads only Back shows.
- **Conversation menu** (the bar's "…", the system menu on iOS, `ActionMenu` on Android): "Pin conversation" / "Unpin" for the talent and, on the producer side, the project's owner only (a team member's pin would be the owner's inbox state); Project details; Send an offer (producer); Report conversation; then "Block" / "Unblock" for the talent when the producer's profile id is known. With nothing in it the "…" is not shown.
- **Project bar** (`ThreadContextBar`):
  - A folder mark, "Role · Project", the shoot days and city.
  - Trailing: the one status (the live booking's, otherwise the application's), and a drill-in chevron (mirrored in Arabic) when it leads somewhere.
  - Talent → the role (`/roles/[id]`), not from a closed thread. Producer → the project (`/projects/[id]`).
- Inverted list of messages (role `log`, labelled "Messages"; newest at the bottom, pages of 50 on scroll-up), with day separators.
  - Mine: ink bubble, end-aligned. Theirs: the surface bubble, start-aligned. SYSTEM lines: centred footnote text.
  - A reply shows its quote above its text: the excerpt (up to three lines) on the chip fill, with a gold rule on the start side. The bubble reads "In reply to: …" first.
  - A bubble that can be replied to takes the pressed fill (with ink text) while pressed.
  - The SYSTEM `booking.issued` line of the embedded booking is the interactive **BookingOfferCard**.
  - The card shows the offer's **Usage rights** (`booking.usageTerms` on the thread's embedded `BookingView`, B8) to both sides when set: a full-width "Usage rights" label over the text, after the facts and before the note, wrapped in full (at most 1000 characters), each line in its own direction, read aloud as one "Usage rights, <text>" element. Nothing shows when it is null or missing (older servers).
  - The redaction note sits under the newest redacted message the viewer sent.
- Quick replies (`ChatQuickBar`) above an empty composer, floating with it.
- **ReplyStrip** while replying: a reply arrow (mirrored in Arabic), "Replying to {{name}}" (or "Replying to your message") and the one-line excerpt behind a gold start rule, then "Cancel reply" (44 pt).
- **Composer** (`ComposerCapsule`): one capsule floating over the conversation (glass on iOS 26+, solid on Android): the reply being quoted, the text and the gold send disc. There is no + in it; every conversation action is in the "…" menu. The list pads its newest end by the composer's height. A locked thread shows the solid `ArchivedLockBar` in the page instead (closed, archived, or "You blocked this producer").
- Footer caption: the contact-masking rule, or that sharing is open once the booking is accepted.
- Owns **BookingReasonSheet** (decline/cancel, "Optional reason") and **SendOfferSheet** ("Send booking offer" + role/project context, hint "Pay terms come from the role and are locked when you send.", optional note, optional **Usage rights** with a "n / 1000" counter under it (`UsageTermsField`, the same field as the applicant screen's Send offer sheet), and the stored tick "I understand ON-SET does not handle payments or contracts."). No Reply by day in the thread. Send offer waits for the tick and while the usage rights are over 1000 once trimmed. The draft and the tick clear when the sheet closes, not on a failed send.
- Project teams (B6): the menu's Send an offer shows to a teammate only with `OFFER_SEND` on the project (read with the role's pay; until that read lands, or when it fails, it shows as before and the server decides; a missing `myPermission` is the owner).

## States
- Loading: Back and a spinner. Error: the message + Back (`safeBack` → `/(tabs)/messages`).
- Empty thread: "No messages yet…" with the role's hint.
- Polling every 8 s while open; failures are silent.

## Actions & navigation out
- Load (focus): `GET /threads/:id` + `GET /threads/:id/messages?limit=50`, then `POST /threads/:id/read` and `syncAppBadge` (also after polled messages land).
- Reply: long press a USER message, or the screen reader's "Reply" action. SYSTEM lines and locked threads offer none. The quote is built like the server's excerpt (`quoteOf`, `src/lib/message-reply.ts`).
- Send: `POST /threads/:id/messages` with `{ body, replyToMessageId? }`; the returned message (with `replyTo`) is prepended and the quote cleared, unless another message was picked while sending. The quote belongs to its thread, so opening another thread never carries it over.
  - `REPLY_TARGET_INVALID` (`NOT_IN_THREAD` / `SYSTEM_MESSAGE`): a toast says why, the quote is dropped and the draft kept.
  - `THREAD_BLOCKED` / `THREAD_CLOSED`: the thread locks and reloads.
  - `MESSAGE_ONLY_CONTACT`: the draft stays to be reworded.
- Pin / Unpin ("…" menu): `POST` / `DELETE /threads/:id/pin`, optimistic; on failure the pin goes back and an error toast says so (no toast on success).
- Booking actions on the offer card: `POST /bookings/:id/accept|decline|cancel|complete`, then the thread reloads.
- Send offer (producer): `POST /applications/:id/book` (`issueBooking` with the thread's `context.applicationId`), then reload. The body comes from `issueBookingBody` (`src/lib/offer-extras.ts`): `note` and `usageTerms` each only when set (trimmed), `consents` (OFFER_NO_PAYMENTS_OR_CONTRACTS) once ticked, never `replyBy`. A 400 `VALIDATION_FAILED` naming `usageTerms` shows under the field (until it is edited) and keeps the sheet open; a project-team refusal closes the sheet, is toasted and reads the project again; any other refusal is a toast.

## Notes
- "Is this my bubble?" is `message.fromId === session user id`, never a name comparison.
- A polled SYSTEM line starting `booking.` refetches the thread so a fresh offer becomes the card without reopening.
- Only arriving bubbles animate (fade and rise), and only with motion allowed (`useMotionAllowed`: the system Reduce Motion setting off). A long press gives a selection haptic.

## Guardian-managed minors (B7)
- While the guardian switch is on, the producer's ChatHeader adds "Guardian-managed · via {guardian}" under the name (and in the avatar button's spoken label) when the other side is a guardian-managed child: the producer is writing to the guardian. This is the one place a producer reads the guardian's name.
- An offer refused for who the role is for (`BOOKING_NOT_ALLOWED` with `ROLE_FOR_MINORS` / `ROLE_FOR_ADULTS`) or for missing guardian consent (`TALENT_MINOR_CONSENT_REQUIRED`) says so calmly.
