import { Platform } from 'react-native';

import { IconSymbol } from '@/components/ui/icon-symbol';

import { BackGlyph } from '../icons/glyphs';
import { RoundButton } from './RoundButton';

// =============================================================================
// SheetCloseButton — the leading action of a sheet's bar (DESIGN.md, Sheets):
// the round close button of the iOS 26 sheet, an xmark in a 44 circle
// (RoundButton `tinted`) at the leading edge (the right in Arabic). The circle
// is the sheet's one warm tint (`sheetTint`), the same as its chips and
// secondary buttons, laid flat on the sheet's glass; a modal page's bar
// (SheetHeader) draws the same button.
// `back` draws the back chevron instead, for a sheet that steps (Back after
// step 1), mirrored in right-to-left.
//
// The button has no text: the label it replaces ("Cancel", "Not yet",
// "Keep booking") is its accessibility label, so screen readers and the
// e2e flows still find it by that name.
// =============================================================================

/**
 * The xmark inside the 44 circle: the size of Apple's own sheet close glyph.
 * Material's `close` fills less of its box, so Android asks for a larger box
 * to draw the same mark.
 */
const CLOSE_GLYPH_SIZE = Platform.OS === 'ios' ? 17 : 22;

interface Props {
  /** What closing does, spoken by screen readers ("Cancel", "Not now"). */
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** `back`: the back chevron of a stepping sheet. Default `close`. */
  kind?: 'close' | 'back';
  accessibilityHint?: string;
}

export function SheetCloseButton({ label, onPress, disabled = false, kind = 'close', accessibilityHint }: Props) {
  return (
    <RoundButton
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      disabled={disabled}
      mirrored={kind === 'back'}
      tinted
    >
      {({ color }) =>
        kind === 'back' ? (
          <BackGlyph color={color} />
        ) : (
          <IconSymbol name="xmark" size={CLOSE_GLYPH_SIZE} weight="semibold" color={color} />
        )
      }
    </RoundButton>
  );
}
