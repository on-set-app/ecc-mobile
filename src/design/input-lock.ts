// =============================================================================
// When a text field takes no typing (DESIGN.md, Keyboard and fields).
// -----------------------------------------------------------------------------
// A form locks its fields while it saves (`editable={!saving}`), a sign-in
// card marks them `readOnly`, and some callers say `disabled`. The shared
// Input used to spread the caller's props and then set `editable={!disabled}`
// last, so `editable={false}` was overwritten and the field stayed open while
// saving: text typed then was lost when the save cleared or replaced it.
//
// Any of the three locks the field. The field then gets both `editable` and
// `readOnly` from this one answer, so neither prop can reopen it (React
// Native lets `readOnly` win over `editable` when both are set).
// =============================================================================

export interface FieldLockProps {
  readonly disabled?: boolean;
  readonly editable?: boolean;
  readonly readOnly?: boolean;
}

/** True when the caller asked, in any of the three ways, for no typing. */
export function fieldLocked({ disabled, editable, readOnly }: FieldLockProps): boolean {
  return disabled === true || editable === false || readOnly === true;
}

/** The props a locked (or open) field hands its TextInput, after the caller's. */
export function fieldLockProps(locked: boolean): { editable: boolean; readOnly: boolean } {
  return { editable: !locked, readOnly: locked };
}
