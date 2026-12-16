import { useMemo, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, type HostInstance, type TextInputInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import {
  FIELDS_NEED_ATTENTION_KEY,
  applyServerErrors,
  emptyFormErrors,
  errorCount,
  firstErrorField,
  revealAll,
  revealField,
  settleResolved,
  visibleFieldErrors,
  type FieldErrorMap,
  type FormErrorState,
  type ServerFormErrors,
} from '../lib/form-errors';

// =============================================================================
// useFormErrors — the one way a form shows what is wrong (round 4, F).
// -----------------------------------------------------------------------------
// The screen passes its current client-side errors (recomputed every render
// from its values) and gets back what to show. The timing rules live in
// src/lib/form-errors.ts:
//   - `blur(field)` when the user leaves a field reveals its error;
//   - an error clears the moment the input is valid, and does not come back
//     while typing — only on the next blur or Submit;
//   - `validate()` on Submit reveals every error, scrolls the first bad
//     field into view, focuses it (the text box itself when there is one),
//     and has VoiceOver/TalkBack say "N fields need attention";
//   - `showServerErrors(result)` places a refusal under its fields and/or in
//     the one form message above the primary button; a field's server error
//     goes away once its value changes (pass `values`).
//
//   const form = useFormErrors({ order: FIELDS, errors, values, scrollRef });
//   <Input ref={form.inputRef('title')} onBlur={() => form.blur('title')}
//          error={form.errorFor('title')} … />
//   <View ref={form.fieldRef('type')} collapsable={false}>   // not a text box
//     <ChipGroup … />
//   </View>
//   <FormMessage message={form.message} />
//   onPress={() => { if (!form.validate()) return; … }}
// =============================================================================

/** The scroll view a form lives in: enough of ScrollView to bring a field into view. */
export interface FormScrollable {
  scrollTo(options: { y: number; animated?: boolean }): void;
  getInnerViewRef?(): HostInstance | null;
}

export interface FormErrorsOptions<F extends string> {
  /** Every field, in screen order — the first bad one is the one revealed. */
  readonly order: readonly F[];
  /** Current client-side problems, localized; absent = fine. */
  readonly errors: FieldErrorMap<F>;
  /** Current values, so a server error clears once its field changes. */
  readonly values?: Partial<Record<F, unknown>>;
  readonly scrollRef?: RefObject<FormScrollable | null>;
}

export interface FormErrors<F extends string> {
  /** What is on screen now, per field. */
  readonly visible: FieldErrorMap<F>;
  errorFor(field: F): string | undefined;
  /** The one message tied to no field (render it in a FormMessage). */
  readonly message: string | null;
  /** The user left `field`. */
  blur(field: F): void;
  /**
   * Callback ref for a field that is not a text box (a picker, chips): its
   * container is the scroll and focus target. Give that View
   * `collapsable={false}` so Android keeps it as a real view to measure.
   */
  fieldRef(field: F): (node: HostInstance | null) => void;
  /** Callback ref for the field's text box, focused when it is the first bad field. */
  inputRef(field: F): (node: TextInputInstance | null) => void;
  /** Submit: true when the form is good to send; otherwise reveals and reports. */
  validate(): boolean;
  /** A server refusal mapped to this form (see serverErrorToFormErrors). */
  showServerErrors(result: ServerFormErrors<F>): void;
  /** Set or clear the one form message directly. */
  setMessage(message: string | null): void;
}

const noopRef = () => undefined;

/** Room left above the field when it is scrolled into view. */
const SCROLL_MARGIN = 24;
/** Wait for the render that shows the errors before measuring. */
const MEASURE_DELAY_MS = 50;
/** Let the scroll settle before focus moves, so focus lands on what is shown. */
const FOCUS_DELAY_MS = 350;

export function useFormErrors<F extends string>({
  order,
  errors,
  values,
  scrollRef,
}: FormErrorsOptions<F>): FormErrors<F> {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const [state, setState] = useState<FormErrorState<F>>(emptyFormErrors);

  // A revealed field that is valid again is dropped right away (adjusting
  // state while rendering — React's pattern for derived resets), so a later
  // mistake waits for the next blur instead of showing mid-typing.
  const settled = settleResolved(state, errors);
  if (settled !== state) setState(settled);

  const visible = visibleFieldErrors(settled, errors, order, values);

  // Mounted field and text-box nodes, written by the callback refs below and
  // read only by Submit. A plain registry object (not a ref): it never
  // drives rendering.
  const [nodes] = useState(() => ({
    fields: new Map<F, HostInstance>(),
    inputs: new Map<F, TextInputInstance>(),
  }));
  // One stable callback ref per field, made once for the field list.
  const refCallbacks = useMemo(() => {
    const field = new Map<F, (node: HostInstance | null) => void>();
    const input = new Map<F, (node: TextInputInstance | null) => void>();
    for (const name of order) {
      field.set(name, (node) => {
        if (node) nodes.fields.set(name, node);
        else nodes.fields.delete(name);
      });
      input.set(name, (node) => {
        if (node) nodes.inputs.set(name, node);
        else nodes.inputs.delete(name);
      });
    }
    return { field, input };
  }, [order, nodes]);

  /**
   * Scroll `field` into view, then move focus to it. Measured a beat later,
   * after the render that reveals the error — a collapsed section may only
   * just have opened around the field.
   */
  const bringIntoView = (field: F) => {
    setTimeout(() => {
      // A text box is its own scroll target; other fields register a wrapper.
      const node = nodes.fields.get(field) ?? nodes.inputs.get(field);
      const scroller = scrollRef?.current;
      const content = scroller?.getInnerViewRef?.();
      if (node && scroller && content) {
        node.measureLayout(
          content,
          (_x, y) =>
            scroller.scrollTo({ y: Math.max(0, y - SCROLL_MARGIN), animated: !reduceMotion }),
          () => undefined,
        );
      }
    }, MEASURE_DELAY_MS);
    setTimeout(() => {
      const input = nodes.inputs.get(field);
      const node = nodes.fields.get(field);
      if (input) input.focus();
      else if (node) AccessibilityInfo.sendAccessibilityEvent(node, 'focus');
    }, FOCUS_DELAY_MS);
  };

  const report = (shown: FieldErrorMap<F>) => {
    const first = firstErrorField(shown, order);
    if (!first) return;
    AccessibilityInfo.announceForAccessibility(
      t(FIELDS_NEED_ATTENTION_KEY, { count: errorCount(shown) }),
    );
    bringIntoView(first);
  };

  const validate = () => {
    const next = revealAll(settled, errors, order);
    setState(next);
    const shown = visibleFieldErrors(next, errors, order, values);
    if (errorCount(shown) === 0) return true;
    report(shown);
    return false;
  };

  const showServerErrors = (result: ServerFormErrors<F>) => {
    const next = applyServerErrors(settled, result, values);
    setState(next);
    const shown = visibleFieldErrors(next, errors, order, values);
    if (errorCount(result.fields) > 0) report(shown);
    else if (result.message) AccessibilityInfo.announceForAccessibility(result.message);
  };

  return {
    visible,
    errorFor: (field) => visible[field],
    message: settled.message,
    blur: (field) => setState((prev) => revealField(prev, field, errors)),
    fieldRef: (field) => refCallbacks.field.get(field) ?? noopRef,
    inputRef: (field) => refCallbacks.input.get(field) ?? noopRef,
    validate,
    showServerErrors,
    setMessage: (message) => setState((prev) => ({ ...prev, message })),
  };
}
