// Which view presents a confirmation on iOS (ConfirmSheetProvider). A
// confirmation grows from the button that asks: each ConfirmAnchor mounted
// under a provider registers here by its id, and `show({ anchor })` hands the
// dialog to the newest anchor mounted with that id. A confirmation with no
// anchor, or one whose anchor is not mounted (the row went away, the button is
// on another screen), rises from the bottom centre (`null`). Kept free of
// React Native so the logic tests can read it.

/** The mounted anchors: each id with the tokens of its anchors, oldest first. */
export type AnchorRegistry = ReadonlyMap<string, readonly string[]>;

export const noAnchors: AnchorRegistry = new Map();

/** The registry with one more anchor mounted under `id`. */
export function withAnchor(registry: AnchorRegistry, id: string, token: string): AnchorRegistry {
  const next = new Map(registry);
  next.set(id, [...(registry.get(id) ?? []).filter((t) => t !== token), token]);
  return next;
}

/** The registry without the anchor `token` under `id`. */
export function withoutAnchor(registry: AnchorRegistry, id: string, token: string): AnchorRegistry {
  const left = (registry.get(id) ?? []).filter((t) => t !== token);
  const next = new Map(registry);
  if (left.length > 0) next.set(id, left);
  else next.delete(id);
  return next;
}

/**
 * The token of the anchor that presents a confirmation asked for with
 * `anchor`: the newest one mounted under that id, so a screen pushed over
 * another with the same button presents from its own. `null` means the
 * bottom centre.
 */
export function resolveAnchor(registry: AnchorRegistry, anchor: string | undefined): string | null {
  if (!anchor) return null;
  const tokens = registry.get(anchor);
  return tokens && tokens.length > 0 ? tokens[tokens.length - 1] : null;
}
