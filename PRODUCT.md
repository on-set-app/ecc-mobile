# Product

<!-- impeccable:product-schema 1 -->

> Written 2026-11-06 from the ON-SET 2 design system brand book, the screen stories and the voice guide. The owner asked for decisions to be made without an interview, so every fact below comes from those documents; nothing was invented.

## Platform

ios

The app is Expo / React Native and also ships to Android. iOS is the design reference; Android follows Material where the platform owns the chrome (see DESIGN.md, "Platform chrome").

## Users

- **Talent** in Egypt and the Arab world: actors, models and voice artists, often between jobs, on set or commuting. They check the app in short bursts to answer: is there a role for me, where do I stand, what do I owe next (a tape, a reply), when and where is the shoot.
- **Producers and casting agents**: post roles, triage applicants (often dozens per role), request tapes, compare, send offers and track bookings. They work in batches and need speed and certainty.

## Product Purpose

A casting marketplace where producers post real roles, talent apply with a comp card and a self-tape, and both sides talk and book in one place. Success: talent always know where they stand, producers fill roles faster, and nobody pays to be seen.

## Positioning

1. Applying is free, forever. No paid ranking or paid visibility.
2. Honest status: Sent → Seen → Shortlisted or Tape requested → Offer → Booked, or "Not this time". No silent rejection.
3. Trust you can see: ID verification, verified producers, a "paid on time" record reported by talent, contact details hidden until a booking is accepted.
4. A real self-tape studio (slate, sides prompter, takes, trim, resumable upload).
5. Offers are real objects: shoot days, call time, fee as text, place, and a clash check.
6. Arabic first: Egyptian dialect, right-to-left. Digits are Western (0–9) in both languages, with Arabic month and day names (`src/lib/intl-locale.ts`, decided 2026-09-15: one numbering system per screen, matching how prices and dates are written in Egypt).

## Operating Context

Phones only, one hand, often outdoors or on set. Notifications drive most sessions (tape requested, shortlisted, offer). Producers review applicants in long sessions on a phone.

## Capabilities and Constraints

- Terminology is fixed: role, project, self-tape (tape), take, sides, slate, comp card, shortlist, offer, booking. "Not this time" replaces "Rejected".
- Money is text the producer wrote; the app never holds or implies holding funds.
- Match is a tier (Strong, Good), never a percentage.
- Contact details and the street address stay hidden until a booking is accepted.
- Applicants are ordered by verification, then tape, then time. Never by anything paid.

## Brand Commitments

- Name: ON-SET (أون سِت), the Frame logo, Slate Amber as the only accent, paper and ink grounds, IBM Plex in both scripts. The colour scheme is binding (owner, 2026-11-06).
- Voice: a direct, warm, specific casting assistant. Friendly Egyptian Arabic, sentence case English, no exclamation marks, no emoji.

## Evidence on Hand

No real headshots, posters or testimonials yet. Mock screens use placeholder media; future work must not fabricate users, reviews or numbers.

## Product Principles

1. The next step is always obvious: one primary action per screen, named as a verb.
2. Status over decoration: each item shows one honest status in a fixed place.
3. Faces lead: media is the content; chrome stays native and quiet.
4. Trust is shown, not claimed: only verifications ON-SET performed.
5. Arabic is designed, not translated.

## Accessibility & Inclusion

Dynamic Type to AX5, VoiceOver and TalkBack, Reduce Motion, Reduce Transparency, Increase Contrast, RTL. Never carry state by colour alone. Headshots are labelled "Headshot of {name}".
