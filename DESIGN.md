# Design

> The visual world is ON-SET 2 "Call Sheet". Full tokens, components and rules live in the design system (https://claude.ai/artifact/1maFof3nZZVrwQTAw1SHRK). This file is the short, binding version every screen is checked against. Mode for all app screens: **Operate** (the user completes a task; precision and restraint over expression).

## Foundations, in priority order

1. **The platform owns the structure.** Navigation bar, tab bar, sheets, alerts, menus, pickers, switches, swipe actions and context menus are the system's own (`expo-router` stack and `NativeTabs`, `@expo/ui`). They are configured, never redrawn.
2. **Content leads; chrome is quiet.** Headshots, posters and tapes are the content. Brand shows in tint, type, the slate and copy, never in custom bars.
3. **Hierarchy comes from the type ramp and grouping, not from boxes or colour.**

## Navigation rules

- Tab roots: large title, bar items trailing (bell, add, edit). No sticky primary button on a tab root; its actions live in the bar or in the content.
- Every pushed screen has Back on the leading side and keeps the edge swipe. Opened from a notification, Back returns to the tab root.
- A pushed screen with one committing action (Apply, Accept offer, View offer) shows it in a bottom bar and **hides the tab bar**. Two bars never stack.
- Stepping through a list from a detail screen (next or previous applicant) uses up and down chevrons in the bar, the Mail idiom, so it never reads as Back.
- Sheets for focused sub-tasks: grabber, swipe to dismiss, Cancel leading and the verb trailing.

## Layout rules

- **Lead with the answer.** A detail screen puts the deciding facts in one line under the title, for example "EGP 4,000 / day · 12–16 Dec · Cairo". Secondary facts follow as an inset grouped list: label leading, value trailing, hairline separators.
- **No spec-sheet grids** of icon, label and value cells. The one exception is the offer card, which is a ticket.
- **No card around every section.** Group with the inset list surface; keep cards for things you tap as a whole (a role, a project, a person).
- **One status per item**, in a fixed spot (trailing on rows, top of the detail). Verification is a check next to the name; match is plain text.
- **No hero-metric blocks** (big number plus small label). Counts go into a sentence: "4 of 4 checks · 3 of 4 skills · rated 4.8 by 3".
- **No small label above a heading**. The heading carries itself. Reference numbers are data, set in mono, never in place of a localised word.
- Spacing: 16 screen margin, 12 inside a section, 24 between groups, 32 between sections. Rows from 48 high.

## Noise budget (from the 2026-11-08 HIG audit)

- **Say each thing once per screen.** A status, a date or a fee appears on the most specific element only. No countdown chip next to the real date; use relative wording ("Due tomorrow, 6 PM") only inside 48 hours.
- **Three status tones only:** neutral (Sent, Seen, Not this time, Closed), accent text (Shortlisted, Tape requested, Offer), green (Booked, Verified). No blue, no green fees, no icons inside status tags.
- **Boxes only when the user can act** or would lose something. Everything else is a footnote under the thing it explains. Each promise ("Free to apply", "Paid directly", "Contact hidden") appears once per flow, at the moment of decision.
- **Text buttons are never underlined.** Bar actions are plain text or a glyph; the bell appears only on the home tab, with an unread dot.
- **Modal grammar:** a form sheet has Cancel leading and the verb trailing in the header. Apply, Accept offer and Make an offer keep one big footer button. A read-only sheet has only Done. A multi-step flow has Cancel on step 1 and Back after that, never Back and X together.
- **Fact rows and skills are text**: label leading, value trailing, no glyphs. Chips only where they are tappable filters or pickers.
- **Producer lists:** at most two control rows above the first item. Switch the role from the title menu, and put view, sort and select in "…".

## Copy and consent

- Consent is a sentence under the action ("By continuing you agree to the Terms and Privacy Policy"), not a checkbox gate, unless the law requires an explicit tick.
- Helper text sits in the field it explains (for example, "We'll email you a 6-digit code" under Email), not in a separate box.

## Colour, type, shape (unchanged, binding)

- Paper and ink grounds, one Slate Amber accent for the single primary action, the current step and the Booked moment. Ink does the selecting. Green only for verified and confirmed. Tally red only for recording and unread badges.
- IBM Plex Sans and Plex Sans Arabic at the iOS text-style sizes; Plex Condensed for one display line per screen; Plex Mono for slate data only.
- Concentric corners: lists and cards 16, media 12, buttons 14, pills for chips and segments.

## Banned (from Impeccable's quality floor and Expo's native-slop list)

Hand-drawn navigation bars, custom back gestures, web-style centered modals for picking, emoji icons, decorative gradients other than the media scrim, shadows on content in light mode, 1px borders around every container, `TouchableOpacity`, grand entrance animations on routine screens, small labels above headings.

## Verification

Screens are judged on a 393×852 frame in both languages and both themes, then on a simulator (`xcrun simctl io booted screenshot`) with Dark Mode and a large Dynamic Type size before any release.
