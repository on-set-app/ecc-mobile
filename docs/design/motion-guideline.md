# Motion guideline

ON-SET moves only to confirm that something changed. The reference is the Claude iOS app: quiet,
quick, and never in the way. If you are unsure whether something should move, it should not.

## When motion is allowed

Motion marks a **state change the person just caused or needs to notice**. Three cases:

| Case | Example | Effect |
| --- | --- | --- |
| Select | a tab becomes the selected tab | one bounce / scale on the icon |
| Success | an application is sent, a take is uploaded | one bounce / scale on the confirming icon |
| New badge | an unread count appears where there was none | one bounce / scale on the badge's icon |

Rules:

- **One effect per interaction.** The thing that changed moves; nothing else joins in.
- **Never looping, never ambient.** No pulsing, breathing or idle animation. Spinners and
  skeletons show progress and are not covered by this page.
- **Only on the change.** Not on first mount, not on a re-render, not on deselect, not when a screen
  regains focus with the same state.
- **Never blocks.** Touches are handled immediately; nothing waits for an animation to end.
- **Colour and shape still carry the meaning.** The effect is extra: selection is ink + filled
  symbol + label, with or without movement.

## How it moves

| Platform | Mechanism | Numbers |
| --- | --- | --- |
| iOS, SF Symbols | SF Symbol effect through `expo-symbols` `animationSpec` | `bounce`, played once (system timing) |
| Android, and any custom glyph | Reanimated transform on the icon | scale `0.86 → 1`, spring, 200 ms, damping ratio `0.6` |
| Fades (cross-platform, non-icon) | Reanimated opacity | `motion.duration.base` (220 ms), `motion.easing.standard` |

- `expo-symbols` supports three effect types: `bounce`, `pulse`, `scale`. Use `bounce` for
  select / success / new badge. `pulse` and anything with `repeating: true` are not allowed.
- SF Symbol effects need iOS 17. On iOS 16 the icon swaps with no movement, which is fine.
- Icon numbers live in `ICON_SELECT_MOTION` (`src/lib/icon-motion.ts`); general durations and
  easings live in `motion` (`src/design/tokens.ts`). Do not write new numbers in a component.
- Animate `transform` and `opacity` only. Never animate layout (width, height, margins).

## Reduce Motion

With Reduce Motion on, **nothing moves**. The only feedback is the instant state swap: outline →
filled symbol, secondary → ink. No shortened or "gentler" animation is substituted.

- Read it with `useReduceMotion()` from `hooks/use-reduce-motion.ts`. It is live: turning the
  setting on or off takes effect at once, with no relaunch. (Reanimated's `useReducedMotion()` is
  read once at app start; do not use it for new work.)
- The decision goes through `iconSelectMotion()`, which returns `none` under Reduce Motion, so the
  component never has to remember.

Related, for materials rather than motion: Reduce Transparency turns the tab bar's glass / blur
into the opaque canvas (`src/lib/tab-bar-layout.ts`).

## Haptics

Unchanged by this guideline. Haptics stay where they are today (the light impact on tab press-in,
iOS only) and are not added to accompany an animation. Reduce Motion does not turn haptics off.

## Adding an animated icon

1. Check the case is in the table above (select, success, new badge). If not, do not animate.
2. Pick an SF Symbol and add it to `MAPPING` in `components/ui/icon-symbol.tsx` so Android and web
   get a Material glyph. For a selectable icon add the outline and the `.fill` twin; if SF Symbols
   has no twin (e.g. `magnifyingglass`, `calendar`), use the one symbol for both states.
3. Decide in a pure function, not in the component: call `iconSelectMotion({ platform,
   reduceMotion, wasSelected, isSelected })` from `src/lib/icon-motion.ts` (or add a sibling there,
   with tests, for a new trigger). It returns `symbol-bounce`, `scale-spring` or `none`.
4. Render with `IconSymbol`:
   - `symbol-bounce`: pass `animationSpec={{ effect: { type: 'bounce' } }}` **only while the effect
     should play**, then remove it. `expo-symbols` replays an attached effect on every prop update,
     so an effect left attached bounces again on a theme change.
   - `scale-spring`: wrap the icon in an `Animated.View` and spring its scale with the numbers in
     `ICON_SELECT_MOTION`.
5. Fire on the edge only: compare the previous and current state, and skip first mount.
6. `components/ui/tab-bar-icon.tsx` is the worked example. Copy its structure.

## Checklist for review

- Fires once per change; not on mount, re-render or deselect.
- Reduce Motion: no movement at all, state still obvious.
- No loop, no second element moving, no new haptic.
- Numbers come from `ICON_SELECT_MOTION` or `motion` tokens.
- Decision is a tested pure function.
