// =============================================================================
// Empty state layout (DESIGN.md, Shared parts): the two ways the app says a
// list has nothing in it, or that it could not load. Kept free of React
// Native imports so the rules are unit-tested under plain Node; the view is
// src/design/components/EmptyState.tsx.
//
//   card    one glass card in the page flow, start-aligned: one ink sentence
//           and, optionally, one gold text button under it ("Find roles",
//           "Try again"). No icon, no title, no art.
//   inline  inside a list's own card (the Messages inbox): one short muted
//           phrase, centred, no button.
// =============================================================================

export const EmptyStateVariants = {
  Card: 'card',
  Inline: 'inline',
} as const;

export type EmptyStateVariant = (typeof EmptyStateVariants)[keyof typeof EmptyStateVariants];

export interface EmptyStateLayout {
  /** Whether the state draws its own glass card (the card variant), or sits in its host's. */
  ownCard: boolean;
  paddingVertical: number;
  paddingHorizontal: number;
  /** Logical alignment of the sentence. */
  align: 'start' | 'center';
  /** The sentence's ink: the primary ink in a card, the muted one inline. */
  tone: 'primary' | 'secondary';
  /** Whether a text button may follow the sentence. */
  allowsAction: boolean;
}

/** The card's padding on every side, and its corner (the card radius). */
export const EMPTY_CARD_PADDING = 15;
/** The inline state's padding: tall enough to read as the list's whole content. */
export const EMPTY_INLINE_PADDING = { vertical: 36, horizontal: 10 } as const;

const LAYOUTS: Record<EmptyStateVariant, EmptyStateLayout> = {
  card: {
    ownCard: true,
    paddingVertical: EMPTY_CARD_PADDING,
    paddingHorizontal: EMPTY_CARD_PADDING,
    align: 'start',
    tone: 'primary',
    allowsAction: true,
  },
  inline: {
    ownCard: false,
    paddingVertical: EMPTY_INLINE_PADDING.vertical,
    paddingHorizontal: EMPTY_INLINE_PADDING.horizontal,
    align: 'center',
    tone: 'secondary',
    allowsAction: false,
  },
};

export function emptyStateLayout(variant: EmptyStateVariant): EmptyStateLayout {
  return LAYOUTS[variant];
}
