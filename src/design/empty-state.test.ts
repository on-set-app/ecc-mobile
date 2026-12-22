import { emptyStateLayout, EmptyStateVariants, EMPTY_CARD_PADDING, EMPTY_INLINE_PADDING } from './empty-state';

describe('emptyStateLayout', () => {
  it('draws the card as its own glass card: start-aligned ink, padding 15, one text button allowed', () => {
    expect(emptyStateLayout(EmptyStateVariants.Card)).toEqual({
      ownCard: true,
      paddingVertical: EMPTY_CARD_PADDING,
      paddingHorizontal: EMPTY_CARD_PADDING,
      align: 'start',
      tone: 'primary',
      allowsAction: true,
    });
    expect(EMPTY_CARD_PADDING).toBe(15);
  });

  it('draws inline as one muted, centred phrase in its host, with no button', () => {
    expect(emptyStateLayout(EmptyStateVariants.Inline)).toEqual({
      ownCard: false,
      paddingVertical: EMPTY_INLINE_PADDING.vertical,
      paddingHorizontal: EMPTY_INLINE_PADDING.horizontal,
      align: 'center',
      tone: 'secondary',
      allowsAction: false,
    });
    expect(EMPTY_INLINE_PADDING).toEqual({ vertical: 36, horizontal: 10 });
  });

  it('aligns by reading direction, never by a physical side (RTL)', () => {
    for (const variant of Object.values(EmptyStateVariants)) {
      expect(['start', 'center']).toContain(emptyStateLayout(variant).align);
    }
  });
});
