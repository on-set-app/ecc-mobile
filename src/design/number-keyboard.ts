import { Platform, type KeyboardTypeOptions } from 'react-native';

// =============================================================================
// The keyboard for every number field (phone, pay, height, years, codes).
// -----------------------------------------------------------------------------
// Numbers are always entered as 0–9. An iPhone set to Arabic shows Arabic-
// Indic digits on number-pad, numeric and phone-pad; ascii-capable-number-pad
// is the iOS pad that always shows 0–9. Android's number pad is 0–9 already.
// Typed or pasted Arabic digits are still converted (numericInput,
// phoneDigitsFromInput), for hardware keyboards and paste.
// =============================================================================

export const NUMBER_KEYBOARD: KeyboardTypeOptions =
  Platform.OS === 'ios' ? 'ascii-capable-number-pad' : 'number-pad';
