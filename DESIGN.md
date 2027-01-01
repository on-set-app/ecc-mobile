# Design

> The glass phase (2026-12). Warm paper and ink, one gold accent, the system's Liquid Glass on what you tap that sits on the page or floats over it, and motion that can always be turned off. This file is the short, binding version every screen is checked against; the tokens are `src/design/tokens.ts` and the shared parts are `src/design/components`. Mode for all app screens: **Operate** (the user completes a task; precision and restraint over expression).

## Foundations, in priority order

1. **One system.** Every colour, size, radius, shadow and duration comes from the tokens; every surface comes from the material component. No screen draws its own glass, gradient or shadow.
2. **Content leads.** Headshots, posters and showreels are the content. Glass frames them and never hides them.
3. **Hierarchy comes from the type ramp and grouping, not from colour.**
4. **Everything has a still, solid version.** Glass has a solid fallback and motion has a still state, so the app reads the same with Reduce Transparency, Increase Contrast, Reduce Motion, on Android and on older iPhones.

## Navigation rules

- **Tab bars.** Talent: Today · Roles · Messages · Profile. Producer: Projects · Talent · Messages · Account. The bar is the system's own (expo-router `NativeTabs`, see "The tab bar" under Materials): the Liquid Glass tab bar on iOS 26+, the Material bottom navigation bar on Android. Icons are SF Symbols on iOS (outline, filled when selected, as Apple's apps do) and Material Symbols on Android: a house, a magnifying glass, a folder for Projects, a speech bubble with three dots for Messages, a person for Profile and Account (`TAB_SYMBOLS`, `src/lib/tab-bar-layout.ts`). The selected tab takes the amber ink (`accentText`); the system also marks it, so selection never rests on colour alone.
- **Pushed screens cover the bar.** My applications, Saved roles, Saved talent and Notifications are root stack screens: like any iOS push they slide over the tabs and hide the bar, and Back returns to the tab. Their URLs, deep links and stored routes are unchanged.
- The talent's applications and invitations are **My applications** (`/my-applications`), one step in from Roles. Stored notification routes naming the old `/(tabs)/applications` are folded to it in `src/lib/notice-route.ts` (keeping `?segment=invitations`).
- Only the role's four tabs have a Trigger. Every other route in `app/(tabs)` (the other role's tabs, `/(tabs)/applications`, `/(tabs)/bookings`, `/(tabs)/index`) is registered but never drawn: opening one shows the role's first tab. Stored routes that name them are rewritten before they open (`RETIRED_TAB_ROUTES`, `src/lib/notice-route.ts`): My applications, each role's applications (My applications or Projects), Me.
- **The navigation bar is the platform's own** (`NativeHeader`, `src/design/components/NativeHeader.tsx`). A screen never draws its own Back or title row: it renders `<NativeHeader title items backFallback />` and the native stack draws the bar, styled once for every screen (`useNativeHeaderStyle`).
  - **iOS 26+:** the system's Liquid Glass bar: the Back chevron and the bar items are glass, share one capsule, answer the finger and fold into the overflow menu when they do not fit. **Android:** the solid Material header in the canvas colour, ink glyphs with 48 dp targets and the ripple. Before iOS 26: the plain system bar.
  - **Pushed screens:** the compact title, centred, in the app's face, and the system Back with the edge swipe (Android's back too), no hairline. On iOS 26+ the bar is the system's own and **clear**, as in Apple's apps: the page is laid out from the top of the window, starts below the bar at rest and scrolls beneath it, under the system's scroll-edge effect. The page's main scroll view takes `useScrollUnderNavBar()` (`contentInsetAdjustmentBehavior="automatic"`, so UIKit insets it by the bar) and its wrapper's `underNavBar` (ScreenShell, DetailShell, ProjectPage; SettingsPage does both itself); anything else the wrapper lays out below the bar (`NavBarInset`, `src/design/components/nav-bar-inset.tsx`): a spinner, an error, and the pages with sticky rows (Legal, a talent's profile), which would pin under the bar. A scroll that brings a field or a section into view lands it below the bar (`useClearNavBarHeight`). Before iOS 26 the bar is opaque in the canvas colour and on Android it is the solid Material header; there the page starts below it. Back reads "Back" / «رجوع» to screen readers in every language, never the previous screen's title, and has no long-press menu. Opened with nothing under it (a notification, a link), the screen shows a Back item that goes to its `backFallback`; Android's back does the same. The routes with a bar are listed in `src/lib/native-header-routes.ts`, decided before the screen opens so the page never moves under it; `native-header-routes.test.ts` keeps the list in step with the screens.
  - **Tab roots:** each tab has its own stack (`TabRootStack`, `app/(tabs)/<tab>/_layout.tsx`; the URL stays `/<tab>`). Today, Roles, Projects, Talent, Profile and Account have the **large title**, collapsing into the bar as the list scrolls: the list is the screen's first view and takes `contentInsetAdjustmentBehavior="automatic"`, so it runs beneath both bars and UIKit insets it. On iOS 26 the bar's background is the system's (clear at rest, its scroll-edge effect once rows pass beneath). Messages keeps the compact bar, opaque in the canvas colour (the `pinned` look), so its search field and filter stay pinned below it. Android: the compact title in the solid header.
  - **The chat thread** has the same bar, with a view in the title's place (`titleView`): the other side's photo, the button to their page, and their name, the screen's heading, with the verified mark and the guardian line under it; the Conversation menu ("…") trailing.
  - **Bar items** (`items`, `src/design/header-items.ts`): SF Symbols on iOS (`bell` / `bell.badge`, `bookmark`, `line.3.horizontal.decrease.circle` with a count badge, `gearshape`, `plus`, `ellipsis`), the matching glyphs on Android; text items for Select, Done and Cancel; a "…" is the system menu on iOS and `ActionMenu` on Android. Every item keeps its accessibility label (the e2e flows tap it). The board's role switcher is the title itself (`titleMenu`).
  - **Not the native bar:** modal sheets keep `SheetHeader` (switching the native header on inside a modal froze it on iPhone; `src/design/modal-routes.test.ts`); the sign-in and setup steps keep their round Back drawn in the page; the success screens have no bar.
- **Photo pages** (a role, a project, a talent profile): the same native bar as any pushed screen, with the system Back and the bar items (Save, "…"); the photo (`Hero`, `ProfileHeroPager`) is the page's first block below it at rest, a card with the hero radius. Over the photo only what belongs to it: the label chip and counter (`OverlayChip`), the previous / next arrows (`RoundButton`, the bar's 44 glass circle), the page dots on their dark pill and one action (`OverlayPill`). A transparent bar over a full-bleed photo was weighed and set aside: the title, the bar's background and the sticky profile tabs would have to change with the scroll, and Android's ink glyphs would need a pill of their own over the photo.
- **Full-screen viewers** (`MediaViewerModal` for the gallery, `ReelViewer` for the showreel) are not routes and have no bar: the photo or video on black, close at the top leading edge, the position at the top trailing edge, and the video's mute beside its caption. Every control is a `MediaRoundButton`: the bar's 44 glass circle in the dark `mediaPill` glass with the white media glyph, solid on Android; the play, pause and replay mark in the middle of a video is the same glass (`MediaDisc`) with the frame as its touch. Close also by a swipe down (a fade under Reduce Motion), Android's back or the VoiceOver escape. The viewer fades in and out; nothing else moves.
- **The dock is for two screens.** The floating dock (`FloatingActionBar`) is drawn only on the talent profile (Save, Share, Invite to project) and the applicant screen (Message, Reject, Shortlist). Everywhere else the committing action (Apply, Accept offer, Submit) is a button in the page, at the end of what it commits to, and Save is a bar item. A tab screen never has a dock: two bars never stack. `src/design/dock-usage.test.ts` holds the rule.
- Sheets for focused sub-tasks (`FormSheet`; see Sheets below): grabber, pull down to dismiss, Cancel leading and the verb trailing.
- **Undo, not "Are you sure?"** A decision that can be taken back is taken at once and says so in a toast with Undo ("Omar moved to Shortlist"). One the other person would hear of (Not this time) is held for the Undo window first, so an Undo means nobody was told; it still goes through when the screen is left or the app goes to the background (`src/lib/applicant-decision.ts`), and a failed save says so, as does an Undo pressed after it was sent ("Too late to undo"). The applicant screen moves to the next person by itself after a decision, and back to the list after the last.

## Layout rules

- **Lead with the answer.** A detail screen puts the deciding facts in one line under the title. Secondary facts follow as fact rows: label leading, value trailing.
- **Shared parts:** `Section` (a titled block with an optional trailing text action), `ListGroup` and `ListRow` (rows 63 high, with an optional leading `IconBox`; fact rows 44), `ListGroupCell` (the same card drawn a row at a time inside a `FlatList`, for a long paged list such as the inbox), `Tile` (a card with a photo, for a role or a project; a placeholder stands in for a missing photo, and an accessory such as the bookmark sits in its bottom-end corner), `Hero` (the large photo with its chips, counter, paging and action), `Chip`, `Tag`, `Segment` (segmented tabs; no label is ever truncated: on iOS in English the system segmented control, Liquid Glass on iOS 26, while every label fits an even share of it, which is the usual case; in Arabic (the system control would draw the system face, and Arabic keeps IBM Plex Sans Arabic), when a label would be cut, and on Android and the web, our solid track with a raised thumb, even widths while every label fits, sized to the labels when one would not), `SearchField`, `Button`, `RoundButton`, `TickBox` (a tick box row: the box leading, its sentence beside it, the whole row one checkbox at least 48 high; never glass), `EmptyState` (an empty or failed list: one card with one ink sentence and at most one gold text button, or `inline`, one muted centred phrase inside a list's own card), `SuccessScreen` (no header: the ivory glass circle with its check, the result as the one heading, one line, one gold button, on the plain canvas; the mark and title fade in once through `QuietFadeIn`), `Notice` (the amber note: a soft amber box, 16 corner, one 12 pt sentence in deep amber, at most one text action; one per screen, for the closing note a screen wants read before acting, never for an error; "notifications are off" is a Notice too, `NotificationsOffTip`, with its "Turn on" action, and takes the place of the screen's own Notice while it shows).
- **No illustrations.** A header leads with its title; an empty list says so in an `EmptyState`; a success is the `SuccessScreen`.
- **No spec-sheet grids** of icon, label and value cells. **No hero-metric blocks**; counts go into a sentence. **No small label above a heading.**
- Spacing: 16 screen margin, 12 inside a section, 24 between groups, 32 between sections.
- Corners (`radius`): icon box 13, media inside a tile 14, field 16, search 18, tile 20, segmented track 22, card 23, button and hero 25, the producer's logo 30, sheet 38, the Welcome panel 32, pills for chips and tags.

### Using the display parts

```tsx
// A titled block with a trailing text action.
<Section title={title} action={<Button variant="ghost" size="sm" label={seeAll} onPress={openAll} />}>
  …tiles…
</Section>

// A role or project in a two-column grid (a plain card: content is never glass).
<Tile title={role.title} subtitle={`${category} · ${city}`} meta={status} image={{ uri: poster }} onPress={open} />

// The large photo at the top of a profile or a role: chip, counter, paging, one action.
<Hero
  source={{ uri }}
  accessibilityLabel={name}
  label={shotLabel}
  counter={{ text: '1/4', accessibilityLabel: photoOf }}
  paging={{ index, total, onPrevious, onNext, previousLabel, nextLabel }}
  action={<OverlayPill … />}
/>

// A success moment's one entrance: a short fade, opacity only.
<QuietFadeIn>{mark}</QuietFadeIn>
// The slow drift on anything decorative (Welcome's masked photos; still with motion off).
<DriftView style={box}>{photo}</DriftView>

// The frosted panel on a photo (Welcome), with its media buttons inside.
<MediaPanel>
  …
  <Button label={signIn} variant="media" fullWidth />
</MediaPanel>
```

## Messages

- **Inbox rows:** the avatar, the name in bold, "Project · Role" in gold on one line, the last message on one line; trailing the time, then the gold unread count or the pin.
- **Chat:** the project bar is a card with "Project · Role" in gold. The viewer's bubbles are amber with dark ink (`bubbleMine`, the same in both themes), the other side's the surface; the time (and a tick on the viewer's) sits inside the bubble. A live offer or booking is the booking card (status chip and fact rows) in the log. The composer is one capsule (`ComposerCapsule`): the reply being quoted, the text and the gold send disc with an up arrow. It floats over the conversation as Messages' field does: glass on iOS 26+ (the `composer` tone, its veil near opaque so the text, the placeholder and the quote hold AA over any bubble beneath), the solid surface with its float shadow on Android; the list pads its newest end by the composer's height, so the last message rests above it and older ones scroll beneath. It rides on the keyboard (Keyboard and fields) and never sits under it. Reply chips show only above an empty composer and float with it. An archived thread has the solid lock bar in its place, in the page. Every conversation action is a row of the Conversation menu, the bar's "…" (Pin, Project details, Send an offer, Report conversation, then Block last); there is no + in the composer.

## Sheets

One sheet, drawn by us, for every focused sub-task: forms, filters, pickers (date, time, month, skills), the action menu and, on Android and web, confirmations. Every one is drawn on `SheetPanel`, so all sheets look the same.

- **It floats, like the iOS 26 sheet:** 8 off the sides and the bottom edge (and off the top of the keyboard), all four corners round (`radius.sheet`, 38), the grabber on top. Glass (the `sheet` tone) on iOS 26+, the solid sheet fill with its shadow on Android, on web and with Reduce Transparency. A dimmed scrim behind it.
- **Bar:** `FormSheet` draws Cancel leading, the title centred and the verb trailing as the filled pill (or one big footer button for a commitment, such as Make an offer). An inner page (City in a filter) has Back leading. A sheet whose content opens with its own question (the photo's month) leaves the bar's title out.
- **Dismiss:** Cancel, a tap on the scrim, Android's back, or a pull down on the grabber or the bar (`src/lib/sheet-drag.ts`). While a request is in flight (`busy`) none of them closes it.
- **Motion:** the sheet slides up from the bottom and back down, the same everywhere; a pulled sheet follows the finger and settles back.
- **Not the system sheet.** `@expo/ui`'s `BottomSheet` (SwiftUI `.sheet`) was weighed and set aside because of the keyboard: React Native fields hosted in a SwiftUI sheet would be pushed up twice (SwiftUI's own keyboard inset and our `KeyboardAvoider`, which measures from the window), and a confirmation or a date picker opened from inside it would have to be presented by the SwiftUI sheet. Our sheet keeps the one keyboard behaviour below.
- Modal routes (`presentation: 'modal'`) are the system's page sheet with `SheetHeader` as their bar (see Navigation rules). Full-screen viewers (photos, reels, the map pin) are not sheets.

## Keyboard and fields

One behaviour on iOS and Android, for every screen and sheet with a text field (`src/design/components/KeyboardAvoider.tsx`, on `react-native-keyboard-controller`):

- **The form area shrinks above the keyboard.** Wrap the screen's body in `KeyboardAvoider` (the frames `AuthScreen`, `SettingsPage`, `ProjectPage` and `FormSheet` already are) and put the fields in `KeyboardScrollView`.
- **The focused field is always in view**, 24 clear of the keyboard or of the bar riding on it, when the keyboard opens, when focus moves and when a multiline field grows. The content stays scrollable while the keyboard is open, and a tap on a button lands on the first touch.
- **The main button:** a pinned bottom action (`BottomBar`, an `AuthScreen` footer, a sheet's footer) is the avoider's last child and rides above the keyboard; the chat composer floats at the avoider's bottom over the list, so it rides above the keyboard too. A sheet floats above the keyboard and shrinks to the room left, its content scrolling, its bar under the status bar at most. A button inside the form scrolls with it. The floating dock (`FloatingActionBar`) steps aside while the keyboard is up. A sheet's bar verb stays in its bar.
- A list under a search field (tabs, pickers) sits in a `KeyboardAvoider` too, so its last rows stay reachable.
- Never import React Native's `KeyboardAvoidingView` or set a `keyboardVerticalOffset`: `src/design/keyboard-usage.test.ts` fails.
- **Field text:** a single-line field has no `lineHeight` (on iOS it pushes the text below centre); the input fills its box and the platform centres the font's line, which leaves room for Arabic marks at the largest text size. A multiline field keeps the language's line height and starts at the top. Raw `TextInput` lives only in `Input`, `SearchField` and the chat composer (`src/design/input-text.ts`).

## Noise budget

- **Say each thing once per screen.** A status, a date or a fee appears on the most specific element only.
- **Three status tones:** neutral, gold (`accentText` on `chipAccent`), green (`successInk` on `chipSuccess`). No icons inside status tags.
- **Unread is gold.** An unread count is the gold pill (`unread` with `unreadInk`), an unread row or the bell carries a gold dot; red (`tally`) is never an unread mark. The pill is `CountBadge` (nothing for 0, "99+" above 99, Latin digits, never animated, hidden from the screen reader because its row or button says the count).
- **Notification counts** (`src/lib/badges.ts`, `src/store/badges.ts`, GET /v1/me/badges): Today = offers waiting, Roles = new invitations, Messages = unread chats for the talent; Projects = new applicants and Messages for the producer; never Profile, Talent or Account. Each shows on the tab bar (the system's badge) and on the in-page entry leading to it. Inside a `Segment` the number goes into the label, the same on the system and the drawn control: "Invited 3" (`labelWithCount`), read aloud as "Invited, 3 new". Elsewhere it is the `CountBadge`: Today's invitations row, a project card's new applicants, an inbox row's unread messages. An older server without the route shows no counts. "Mark all as read" has one wording everywhere.
- **Text buttons are never underlined.** They are gold ink (`ghost`).
- **Modal grammar:** a form sheet has Cancel leading and the verb trailing. A read-only sheet has only Done. A multi-step flow has Cancel on step 1 and Back after that.
- **Producer lists:** at most two control rows above the first item.

## Copy and consent

- Every string is in `en.json` and `ar.json` (formal Modern Standard Arabic, Latin digits; glossary in `docs/i18n/ar-style.md`). The locale parity test holds both files to the same keys.
- Consent is a sentence under the action, not a checkbox gate, unless the law or the product requires an explicit tick.
- **Stored ticks.** Apply, submitting a project, sending an offer, filing a report and confirming a plan each ask for their ticks (`ConsentTicks`, one `TickBox` per tick) right above the action, and the action's button waits for them. A tick is stored by the server with the version of its wording; the wording lives in the locale files per kind and version (`consents.ticks.<KIND>.<version>`), so a new wording is a new version beside the old one, never an edit of it.
- **Plans are hidden.** No plan, price, payment, receipt or trial is shown anywhere; old plan links open Settings.

## Colour and type

- **Grounds:** `bg` (warm paper / warm charcoal), `surface`, `chip`. **Ink:** `text.primary` and one muted ink, `text.secondary` (`text.tertiary` is the same value so nothing drops below AA).
- **Gold:** `accent` is a fill only; gold as text is `accentText` (a deep amber in light, a pale gold in dark). The primary button is gold-tinted glass with `accentContrast` ink, the gold gradient (`accentGradient`) where glass is not drawn. One primary per screen. Every switch is the shared `ToggleSwitch`, on in gold, its knob left to the system (glass under the finger on iOS 26+).
- **Green** only for verified, live and booked. **Red** (`danger` on `dangerSoft`) only for destructive actions and errors.
- **Type:** Inter for Latin script and digits, IBM Plex Sans Arabic for Arabic. `Text` sets each run in its own script's face, so a Latin name inside an Arabic line is Inter and an Arabic name inside an English line is Plex Arabic. Arabic always takes the ramp's `arLineHeight` (at least 1.5× the size, the face's own line box) and no letter spacing, so marks are never clipped; `src/design/type-ramp.test.ts` holds that for every style. Digits are always Latin.
- Text scales with Dynamic Type; only single-line labels inside a fixed control are capped (`compact`).

## Materials (glass)

One rule, as in Apple's own apps:

| | Material |
|---|---|
| **You tap it, and it sits on the page or floats** | Glass, always: the tab bar, round buttons (in the page, photo arrows), the media viewers' controls, the dock's pieces, sheets, the controls laid over a photo, the gold primary, the toast, the chat composer, and on the page the secondary and outline buttons, chips (applied filters, quick replies) and the search field |
| **You tap it, inside a card or a sheet** | Solid (chips, secondary buttons, search, our drawn segmented track, switches; a switch's own knob turns to glass under the finger, and the system segmented control is the system's wherever it sits). The one gold primary is the exception: glass wherever it sits |
| **You read it** | Solid: cards, tiles, list groups, tags, badges, fields, notices, chat bubbles |

No glass on glass, and no glass inside a scrolling row. It is the system's own Liquid Glass, so it has Apple's lensing and touch response.

- **One component.** Every surface is a `MaterialSurface` (`components/ui/chrome-material.tsx`) with a **tone** from `color.material`. **Plain tones** (content, opaque everywhere): `card`, `control`, `chip`, `chipAccent`, `chipSuccess`, `button` (the segment thumb). **Glass tones**: `roundButton` (round buttons and the dock's round secondaries; icons only), `sheet`, `goldButton` (the gold primary, `AccentSurface`: gold-tinted glass under a gold veil), `toast` (the message with Undo), `composer` (the chat composer, `ComposerCapsule`), the **page controls** `pageButton` (Button `secondary` and `outline`), `pageChip` and `pageChipOn` (`Chip`; a row of them on the page sits in a `ChipRow`, one glass group) and `searchField` (`SearchField`, a capsule), `overlay` (a label or labelled button over a photo: `OverlayChip`, `OverlayPill`), and the **media tones** for Welcome's photo — `mediaPanel` (`MediaPanel`), `mediaButton` (Button `media`) and `mediaPill` (Button `mediaPill`, and the viewers' `MediaRoundButton` and `MediaDisc`) — which are the same in light and dark, carry the white `onMedia` inks, draw their glass dark and press to their own solid twin. Screens use the shared parts, never the material directly.
- **The decision** (`materialKind` in `src/lib/material.ts`, tested): a plain tone is **Solid**, always. A page control inside content (a card, a list group, a field or a sheet: the material tells its children) is **Solid**. Otherwise a glass tone is **Glass** on iOS 26+ with transparency allowed; **Veil** (its veil alone) inside another glass surface, because glass never sits on glass (the gold primary on a sheet, a media button on the media panel); **Solid** everywhere else.
- **The regular variant, never clear.** Glass is `expo-glass-effect`'s regular style, which keeps text legible over changing content; the clear style is for media-rich backgrounds and is not used. It follows the app's theme (dark for the media tones), not only the system's.
- **Touch response.** A touch target on its own glass (`RoundButton`, the gold primary, secondary buttons and chips on the page, the dock's pieces, `OverlayPill`, Button `mediaPill`, `MediaRoundButton`) is `interactive`: the system's glass answers the finger, and there is no pressed fill, ripple or press scale on top. A surface that only holds controls (a sheet) is not interactive. Glass set side by side sits in a `GlassGroup`, the system's glass container on iOS: round buttons in the page apart, the dock's three pieces and a row of chips close enough to blend as they come and go. The dock has no bar behind its buttons.
- **A thin veil, as a contrast floor.** Over the glass each glass tone draws a veil only as opaque as its inks need. Our text is a fixed colour, not the system's adaptive label colour, so the veil guarantees a minimum: over the veil **alone**, composited on a pure black and a pure white backdrop as if the glass were fully clear (iOS 26/27's Clear setting), text keeps AA (4.5:1) and the icon-only round buttons keep 3:1. The real glass only adds to that, and the Tinted setting adds more. Chips and the search field are glass only straight on the page, never over a photo, a bar or a scrolling row, so their veil is held over the page grounds (`bg`, `surface`) instead, still fully clear: they wear the same thin veil as a page button (0.52 light, 0.73 dark). The gold primary can float over a photo in the dock, so it keeps the black-and-white floor: its gold veil is 0.68, the least that keeps its dark label at AA over black. This is why the round buttons, the dock, the gold primary, the page's buttons, chips and search field show real glass, while sheets (forms, secondary text, amber links), the chat composer and labels over photos keep a near-opaque veil and show the glass mostly at their rim and edges.
- **The gold primary's veil** keeps its dark label at AA over black and white too; the glass under it is tinted gold, so the button reads gold in every setting.
- **Content runs beneath the chrome.** On iOS the tab bar floats over the tab screens: a tab root's list runs beneath it (ScreenShell `underTabBar`) and UIKit insets it (see The tab bar). On Android the tab screens stop above the bar. Round buttons and the dock float over the scrolling page. The navigation bar is the system's (see Navigation rules): on iOS 26+ the page scrolls beneath it on pushed screens and on a tab root (under the large title); opaque before iOS 26 and on Android.
- **Lifted off the canvas.** An opaque surface (a plain tone, or a glass tone's solid fallback) carries its tone's shadow and a resting rim (a card keeps its own white edge, as the design draws it; `border` for the control, bar and sheet tones). A card with a radius of its own takes it as `Surface`'s `cornerRadius`, never as `borderRadius` in its style. On glass, the rim is the tone's light edge and glass casts its own shadow. An inner view that clips to a surface's corners uses `cornerRadius - useRimWidth()`.
- **Settings are read once.** Reduce Motion, Reduce Transparency and Increase Contrast are read at the root (`AccessibilitySettingsProvider`) and passed down by context, never subscribed per surface.
- **One tree.** A surface keeps the same view structure in every material (layers it does not draw are nulls; a glass-tone surface is a glass view on iOS whose effect is set to none while it is solid), so turning a setting on never remounts what it holds; `EnterView` likewise is always the same animated view.
- **Every glass surface has a solid fallback:** the tone's opaque `solid` fill, its rim and its shadow (`shadows`), the look the app had before real glass. It is used under **Reduce Transparency**, under **Increase Contrast** (every rim becomes the full-point `borderControl` outline and the gold gradient goes flat), on **iOS before 26**, on **Android** and on **web**. Layout, colour and type are the same in both materials.
- **Checked:** `scripts/check-contrast.ts` holds every plain tone and every solid fallback to AA with the inks it carries, every glass tone's veil stops (alone, over black and white) to the floor above, and the gold gradient.
- **Menus grow from what opens them.** A "…" menu, a long-press menu and a short pick list (the board's role switcher in its title, Profile visibility in its row) are the system menu (`ActionMenu`), anchored to the button, title or row that opens it: glass on iOS 26+, a dropdown from the button on Android, the bottom-sheet menu on web. The trigger has no tap of its own; the menu answers it, and the trigger keeps its label. On iOS a confirmation (`confirmSheet.show` without `presentation: 'menu'`) is the system confirmation dialog, growing from the button that asks (wrap it in `ConfirmAnchor` and pass the same id as `anchor`); where no button asks (it follows a network answer, a toast, a back gesture, a long press, another menu or sheet), it rises from the bottom centre. On iOS 26 it is a glass popover with no Cancel row (a tap outside cancels); earlier iOS shows the action sheet with Cancel apart. A destructive action is red, and an action runs once the dialog has gone. On Android and web confirmations keep the solid bottom sheet. The bottom-sheet menu stays for menus that need a detail line or a message, more than about eight items, a row that also opens on a tap, or no button to grow from.
- **Pressed without motion.** Where the glass does not answer the touch, a pressed surface swaps to `pressedFill` (`accentPressed` for the primary). The ripple and the press scale are extra.
- **Guard:** `src/design/glass-usage.test.ts` fails when a glass or blur view is used outside the material file, when anything but the shared design components imports the material, when the material stops reading the settings provider, drawing the regular variant, the touch response, the veil and the solid fallback in one tree, when a content part draws a glass tone, when a chrome part loses its glass tone, when chips, secondary buttons or the search field stop being page controls, when the gold primary stops being glass in one tree, when the dock gets a bar behind its buttons, when a switch is not the shared gold one, or when another file names the Glass kind.

### The tab bar

The tab bar is `NativeTabs` (`app/(tabs)/_layout.tsx`), the platform's own bar. It is drawn by the system, not by `MaterialSurface`: Apple's Liquid Glass tab bar on iOS 26+ (with its own scroll-edge effect, minimising and touch response), the translucent bar on older iOS, and the solid Material 3 navigation bar on Android (`surface` fill, an `accentSoft` indicator). Labels ask for the app's own faces (Inter Medium in English, Plex Sans Arabic Medium in Arabic) through the bar's label style; the system sets their size and line height, and whether iOS 26 honours the face is not yet seen on a device.

- **Role bars.** The layout renders a Trigger only for the signed-in role's four tabs; a role change rebuilds the bar. A route with no Trigger cannot be shown (NativeTabs replaces it with the first tab), so old links are rewritten in `src/lib/notice-route.ts` before they open.
- **Insets.** On iOS each tab screen's safe area includes the bar. A tab root's list takes `contentInsetAdjustmentBehavior="automatic"`, so UIKit insets it for the tab bar and the tab's navigation bar at once, and the large title collapses as it scrolls; nothing pads for the bar by hand (ScreenShell `underTabBar` drops its own bottom edge so rows pass beneath the glass). The layout keeps the system from changing other scroll views' insets (`disableAutomaticContentInsets`). On Android NativeTabs insets each tab screen above the bar and the system bar, and ScreenShell adds no bottom edge inside a tab. The toast clears the bar by a fixed height above the window's inset (49 pt on iOS, 80 dp on Android; `nativeTabBarClearance`), since NativeTabs reports no height.
- **Badges.** A tab's count is the system's badge (`NativeTabs.Trigger.Badge`): the system red on iOS, where only the fill can be set and white on gold would not be legible; the gold `unread` pill with `unreadInk` on Android. The screen reader hears it from the system, so the tab's label stays its name.
- **Direction.** Native stays left-to-right (`src/i18n/direction.ts`), so the layout hands the bar the app's direction (`direction` on the native tab host): the bar mirrors for Arabic, Today at the right.

## Motion

Decorative motion is the **press ripple** (controls the glass does not answer itself, and the gold primary), the **screen enter** (`EnterView`, inside every `ScreenShell`: a short rise and a hair of scale), the **moving background** (`DriftView`: a slow drift on the Welcome photos; Sign out and every success screen stand on the still canvas), the **success fade** (`QuietFadeIn`: a success screen's mark and title, and every other success moment, fade in once, opacity only, over `motion.duration.base`; no scale, no spring, no drawing, and the plain canvas behind). Durations and curves are `motion` tokens.

- It runs only when the system **Reduce Motion** setting is off (`motionAllowed`, `src/lib/motion.ts`; `useMotionAllowed`, `hooks/use-motion-allowed.ts`). There is no in-app switch. Otherwise backgrounds stand still (a still frame when one is given), and there is no ripple and no enter animation.
- Feedback that does not move (the pressed fill, haptics) stays either way.
- **Glass is never faded on its own.** A glass mark that comes and goes (the video's pause mark) appears and goes without a fade; a fading glass view drops its effect before the rest.

## House rules

- Logical sides only: `start` / `end`, never `left` / `right` in layout (a touch point measured from the left edge is the one physical value). No `I18nManager`; the layout direction comes from `LayoutDirectionProvider`.
- Touch targets at least 44 pt (the shared parts use 48 boxes). Every control has a role, a label and its state.
- Pure logic lives in `src/lib`, `src/store`, `src/i18n`, `src/shared` or `src/design` with a Jest test.

## Banned

Hand-drawn glass outside the material component, glass on what is read (cards, tiles, list rows, tags, fields), glass on a control inside a card or a sheet (the gold primary excepted), glass inside a scrolling row, glass on glass, the clear glass variant, decorative gradients other than the gold primary, the lens and the media scrim, motion that ignores Reduce Motion, `TouchableOpacity`, emoji icons, small labels above headings, web-style centred modals for picking.

## Verification

**Light, dark and the system's parts.** Settings → Appearance can pin the app to light or dark. On iOS the app's windows are told the same (`nativeColorSchemeOverride` in `src/lib/theme-preference.ts`), so the system's own parts (the tab bar, navigation bar, menus, confirmation dialogs and the keyboard) match the app, not the phone. "System" clears it. Android's bars take the app's colours directly.

Screens are judged on a 393×852 frame in both languages and both themes, then on devices with Dark Mode, a large Dynamic Type size, Reduce Transparency, Increase Contrast, Reduce Motion and Liquid Glass set to Clear and to Tinted before any release: an iPhone on iOS 26+, an iPhone on an older iOS, and an Android phone.
