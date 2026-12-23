# Motion guideline

ON-SET moves only to confirm that something changed. The reference is the Claude iOS app: quiet,
quick, and never in the way. If you are unsure whether something should move, it should not.

## When motion is allowed

Motion marks a **state change the person just caused or needs to notice**. These cases:

| Case | Example | Effect |
| --- | --- | --- |
| Tab select | a tab becomes the selected tab | one bounce / scale on the icon |
| Tile select | a press picks a category tile, an account-type card, a checkbox, a radio, a bookmark | one bounce / scale on the tile's icon (or its box) |
| Success | a verification is submitted or approved, a booking is accepted, a project is sent for review | one quiet fade-in (`QuietFadeIn`, opacity only) on the confirming icon, or on the success screen's mark and title |
| New badge | an unread count appears where there was none | one bounce / scale on the badge's icon |

Where each one is wired today is in [Where it plays](#where-it-plays).

Rules:

- **One effect per interaction.** The thing that changed moves; nothing else joins in.
- **Never looping, never ambient.** No pulsing, breathing or idle animation. Spinners and
  skeletons show progress and are not covered by this page.
- **Only on the change.** Not on first mount, not on a re-render, not on deselect, not when a screen
  regains focus with the same state. The exception is an arrival that *is* the change: a success
  screen's mark plays when the screen opens. Empty states do not move.
- **Only what the person caused.** A tile moves for the press that selected it, not for picks
  restored from storage after mount or a server refresh (`useSelectIconTrigger`).
- **Never blocks.** Touches are handled immediately; nothing waits for an animation to end.
- **Colour and shape still carry the meaning.** The effect is extra: selection is ink + filled
  symbol + label, with or without movement.

## How it moves

| Platform | Mechanism | Numbers |
| --- | --- | --- |
| iOS, SF Symbols | SF Symbol effect through `expo-symbols` `animationSpec` | `bounce`, played once (system timing) |
| Android, and any custom glyph | Reanimated transform on the icon | scale `0.86 → 1`, spring, 200 ms, damping ratio `0.6` |
| Success (`QuietFadeIn`), any platform | Reanimated opacity, once, on mount | opacity `0 → 1`, `motion.duration.base`, `motion.easing.standard`; no scale, no spring, no stroke drawing, nothing moving behind (`src/design/success-moment.ts`) |
| Entrance (the remaining page art), any platform | Reanimated opacity + scale | opacity `0 → 1`, scale `0.96 → 1`, `motion.duration.base` (220 ms), `motion.easing.standard` |
| Fades (cross-platform, non-icon) | Reanimated opacity | `motion.duration.base` (220 ms), `motion.easing.standard` |

Web plays no icon motion.

- `expo-symbols` (58.0.x, the installed version) supports three effect types: `bounce`, `pulse`,
  `scale`. Use `bounce` for select / new badge. `pulse` and anything with
  `repeating: true` are not allowed. There is no `appear` or `drawOn` effect in this version, so
  entrances are always the Reanimated fade, even for an SF Symbol.
- Almost every icon in the app is our own SVG or a Material icon, not an SF Symbol, so on iOS too
  they get the Reanimated spring. Only the tab bar plays the native SF Symbol bounce today.
- SF Symbol effects need iOS 17. On iOS 16 the icon swaps with no movement, which is fine.
- Icon numbers live in `ICON_SELECT_MOTION` and `ICON_APPEAR_MOTION` (`src/lib/icon-motion.ts`);
  general durations and easings live in `motion` (`src/design/tokens.ts`). Do not write new numbers
  in a component.
- Animate `transform` and `opacity` only. Never animate layout (width, height, margins).

## Reduce Motion

With Reduce Motion on, **nothing moves**. The only feedback is the instant state swap: outline →
filled symbol, secondary → ink. No shortened or "gentler" animation is substituted.

- Read it with `useReduceMotion()` from `hooks/use-reduce-motion.ts`. It is live: turning the
  setting on or off takes effect at once, with no relaunch. (Reanimated's `useReducedMotion()` is
  read once at app start; do not use it for new work.)
- The decision goes through `iconTriggerMotion()` / `iconMountMotion()`, which return `none` under
  Reduce Motion, so the component never has to remember. An entrance under Reduce Motion shows the
  art at once, at full opacity, from the first frame.

Related, for materials rather than motion: Reduce Transparency turns the tab bar's glass / blur
into the opaque canvas (`src/lib/tab-bar-layout.ts`).

## Haptics

Unchanged by this guideline. Haptics stay where they are today (the light impact on tab press-in,
iOS only) and are not added to accompany an animation. Reduce Motion does not turn haptics off.

## Adding an animated icon: `AnimatedIcon`

Every animated icon goes through one primitive, `AnimatedIcon`
(`src/design/components/AnimatedIcon.tsx`, exported from `@/src/design/components`). It watches a
`trigger` value and asks `src/lib/icon-motion.ts` what to play; it never decides on its own.

| Prop | Meaning |
| --- | --- |
| `trigger` | Plays when it changes to an "on" value. `null`, `undefined` and `false` are "off": changing to them is silent (deselect). The same value again (a re-render) is silent. A counter works: every bump plays. |
| `effect` | `IconEffects.Bounce` (default; select, new badge) or `IconEffects.Appear` (entrance). |
| `playOnMount` | Also play when it first mounts. Only for arrivals that are the change (a success screen). Off by default. |
| `symbol` | `{ name, size, color }` of an SF Symbol: iOS plays the native bounce. |
| children | Any other glyph (SVG, Material icon, a checkbox box): Reanimated spring everywhere. |
| `style` | Style of the wrapping view (it can be the icon's own box, e.g. a checkbox). |

1. Check the case is in the table at the top. If not, do not animate.
2. For an SF Symbol, add it to `MAPPING` in `components/ui/icon-symbol.tsx` so Android and web get
   a Material glyph. For a selectable icon add the outline and the `.fill` twin; if SF Symbols has
   no twin (e.g. `magnifyingglass`, `calendar`), use the one symbol for both states.
3. Pick the trigger:
   - **Tile select:** `const select = useSelectIconTrigger(selected)`; call `select.arm()` in the
     press handler (and in any accessibility "activate" action) before the selection changes, and
     pass `trigger={select.trigger}`. The parent must apply the selection in that same handler
     (optimistically, if it then calls the server). The icon plays once if the render after the
     press shows `selected` on. The arm is one-shot, so restored picks, refreshes, and a later
     selection after a press that selected nothing (a list at its cap, a failed save) stay silent.
   - **Success on an icon that stays on screen:** not `AnimatedIcon`. A pure function maps the
     state to the trigger, `null` for states that are not a success (e.g.
     `verificationSuccessTrigger`), and the icon sits in a `QuietFadeIn` remounted on each change
     into a success (`successFadePlays`).
   - **Success art:** `effect={IconEffects.Appear}` and `playOnMount`, set only when the art is
     news. If the host can hide the art and show it again (big text, rotation), spread
     `useFirstEntrance(entrance)` onto `AnimatedIcon` instead, so the entrance plays only the first
     time. A new success screen uses `SuccessScreen`, whose mark and title fade in through
     `QuietFadeIn`.
4. Wrap the glyph so the wrapper hugs it (`alignSelf: 'flex-start'` in a stretched column), or
   the scale will pull it toward the middle of its row.
5. Put any new decision in a pure, tested function (`src/lib`, `src/design`), never inline.

```tsx
const select = useSelectIconTrigger(selected);
<Pressable onPress={() => { select.arm(); onPress(); }} …>
  <AnimatedIcon trigger={select.trigger}>
    <MyGlyph />
  </AnimatedIcon>
</Pressable>
```

Under the hood, `symbol-bounce` attaches `animationSpec={{ effect: { type: 'bounce' } }}` only
while the effect plays and detaches it after `ICON_SELECT_MOTION.symbolEffectWindowMs`, because
`expo-symbols` replays an attached effect on every prop update (a theme change would bounce it
again).

## Where it plays

| Case | Where | Trigger |
| --- | --- | --- |
| Tab select | `components/ui/tab-bar-icon.tsx` | the tab navigator's focused route becomes this tab (active layer only) |
| Tile select | `src/components/ConsentCheckbox.tsx` (box) | press ticks the box |
| Tile select | `src/design/components/ChecklistField.tsx` (box; dialects and every other checklist) | press ticks the row |
| Tile select | `src/design/components/OptionRow.tsx` (radio; Edit profile's choices) | press selects the row |
| Tile select | `src/screens/skills/SkillsAccordion.tsx` (the Skills page), `src/screens/projects/RoleSkillPicker.tsx` (box) | press picks the skill |
| Tile select | `src/screens/client-links/PersonPickRow.tsx` (circle) | press or VoiceOver activate ticks the person |
| Tile select | `src/screens/search/RoleTile.tsx` `BookmarkButton` (bookmark, outline → filled) | press saves the role (the role page saves from the floating action bar instead) |
| Success | `src/screens/verification/VerificationStateIcon.tsx` with `playOnSuccess` (verification status page: summary and rows) | state changes into in review (just submitted) or approved |
| Success | `src/screens/detail/SuccessScreen.tsx`, mark and title in `QuietFadeIn` (application sent, offer accepted, project sent for review or published, account ready at the end of the talent and producer setup) | the screen opens (it only opens after the action) |
| Success | `src/screens/referral/SeatEarnedNote.tsx` (Invite friends), in `QuietFadeIn` | a seat was earned since the last visit |

Not animated, on purpose: toasts (they already have their own entrance and no icon), rows whose
check only appears on the picked row in a picker sheet (the sheet usually closes on pick, and a
wrapper there would change the row's layout), the Me tab's verification row (its state can load in
after mount and would read as a change), and the talent wizard's checklist marks (they remount on
every focus refresh).

## Checklist for review

- Goes through `AnimatedIcon`; no hand-rolled `Animated.View` springs for icons. A success moment
  goes through `QuietFadeIn` instead: opacity only, and `SuccessMark` itself never moves.
- Fires once per change; not on mount (unless it is a success arrival),
  re-render, deselect, or a selection the person did not press for.
- Reduce Motion: no movement at all, state still obvious.
- No loop, no second element moving, no new haptic.
- Numbers come from `ICON_SELECT_MOTION`, `ICON_APPEAR_MOTION` or `motion` tokens.
- Decision is a tested pure function.
