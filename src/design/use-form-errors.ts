import { useMemo, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  Platform,
  type HostInstance,
  type TextInputInstance,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useClearNavBarHeight } from './components/nav-bar-inset';

import {
  FIELDS_NEED_ATTENTION_KEY,
  applyServerErrors,
  emptyFormErrors,
  errorCount,
  planReveal,
  revealAll,
  revealField,
  settleResolved,
  submitBlockers,
  visibleFieldErrors,
  withoutListRow,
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
//     and has VoiceOver/TalkBack say "N fields need attention". Only client
//     errors block it: a server error stays shown, but a resend goes to the
//     server to be judged again;
//   - `showServerErrors(result)` places a refusal under its fields and/or in
//     the one form message; a field's server error goes away once its value
//     changes (pass `values`). Map only what the user can fix by editing to a
//     field — a failed request (no network, a 500) is a toast or the message;
//   - a new form message (`setMessage`, or a refusal with only a message) is
//     scrolled into view (give the FormMessage `ref={form.messageRef()}`) and
//     read out by VoiceOver;
//   - `reveals` counts Submits and refusals: a collapsible section opens on
//     each new one that finds an error inside (sectionOpensOnReveal);
//   - where Submit lands is decided after the render that reveals the
//     errors (a collapsed section has opened by then); an error on a field
//     still not on screen is said in the form message too, so Submit never
//     scrolls to nothing and stops in silence (planReveal).
//
//   const form = useFormErrors({ order: FIELDS, errors, values, scrollRef });
//   <Input ref={form.inputRef('title')} onBlur={() => form.blur('title')}
//          error={form.errorFor('title')} … />
//   <View ref={form.fieldRef('type')} collapsable={false}>   // not a text box
//     <ChipGroup … />
//   </View>
//   <FormMessage ref={form.messageRef()} message={form.message} />
//   onPress={() => { if (!form.validate()) return; … }}
//   onPress={() => { if (!form.validate(['consent'])) return; … }}  // one field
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
  /** Move the keyboard to the field's text box (the keyboard's Next). */
  focus(field: F): void;
  /**
   * Callback ref for the field's FieldError, for a field with no text box:
   * screen-reader focus lands on the error line (an accessible element)
   * rather than on the field's wrapper, which may not be one.
   */
  errorRef(field: F): (node: HostInstance | null) => void;
  /**
   * Submit: true when the form is good to send; otherwise reveals and reports.
   * `only` checks just those fields (an action that needs one of them, like
   * Apple and Google needing the consent tick); the others are left as they are.
   */
  validate(only?: readonly F[]): boolean;
  /** A server refusal mapped to this form (see serverErrorToFormErrors). */
  showServerErrors(result: ServerFormErrors<F>): void;
  /**
   * Row `index` of a list of numbered fields was removed: its errors go and
   * the later rows' move up with them (withoutListRow).
   */
  removeListRow(fields: readonly F[], index: number): void;
  /** Set or clear the one form message directly (a new one is shown and read out). */
  setMessage(message: string | null): void;
  /** Callback ref for the FormMessage, so a new message is scrolled into view. */
  messageRef(): (node: HostInstance | null) => void;
  /** Bumped by every Submit and refusal; see sectionOpensOnReveal. */
  readonly reveals: number;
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
  // Under a clear navigation bar (iOS 26+) the page's scroll view runs
  // beneath the bar and its content is inset by it (useScrollUnderNavBar):
  // a revealed field lands below the bar, not under it.
  const barTop = useClearNavBarHeight();
  const [state, setState] = useState<FormErrorState<F>>(emptyFormErrors);
  // Bumped by every Submit, refusal and message; a delayed reveal from an
  // older one does nothing.
  const revealGeneration = useRef(0);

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
    errors: new Map<F, HostInstance>(),
    // One slot, kept in a Map like the others (a registry, not state).
    message: new Map<'node', HostInstance>(),
  }));
  const messageRef = useMemo(
    () => (node: HostInstance | null) => {
      if (node) nodes.message.set('node', node);
      else nodes.message.delete('node');
    },
    [nodes],
  );
  // One stable callback ref per field, made once for the field list.
  const refCallbacks = useMemo(() => {
    const field = new Map<F, (node: HostInstance | null) => void>();
    const input = new Map<F, (node: TextInputInstance | null) => void>();
    const error = new Map<F, (node: HostInstance | null) => void>();
    for (const name of order) {
      error.set(name, (node) => {
        if (node) nodes.errors.set(name, node);
        else nodes.errors.delete(name);
      });
      field.set(name, (node) => {
        if (node) nodes.fields.set(name, node);
        else nodes.fields.delete(name);
      });
      input.set(name, (node) => {
        if (node) nodes.inputs.set(name, node);
        else nodes.inputs.delete(name);
      });
    }
    return { field, input, error };
  }, [order, nodes]);

  /** Measure `node` against the scroll content and scroll it into view. */
  const scrollNodeNow = (node: HostInstance | null | undefined) => {
    const scroller = scrollRef?.current;
    const content = scroller?.getInnerViewRef?.();
    if (node && scroller && content) {
      // A node outside the scroll content (a message in the bottom bar)
      // fails to measure against it and is already on screen: no scroll.
      node.measureLayout(
        content,
        (_x, y) =>
          scroller.scrollTo({ y: Math.max(barTop > 0 ? -barTop : 0, y - barTop - SCROLL_MARGIN), animated: !reduceMotion }),
        () => undefined,
      );
    }
  };

  /** Scroll a node into view a beat later, after the render that shows it. */
  const scrollToNode = (pick: () => HostInstance | null | undefined) => {
    setTimeout(() => scrollNodeNow(pick()), MEASURE_DELAY_MS);
  };

  /**
   * A new form message: scroll it into view and have VoiceOver read it (an
   * "alert" role does not announce by itself on iOS; on Android the
   * message's live region does, so it is not announced twice).
   */
  const showMessage = (message: string) => {
    scrollToNode(() => nodes.message.get('node'));
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
  };

  /**
   * Bring the first bad field into view, focus it and say how many there
   * are. Decided a beat later, after the render that reveals the errors: a
   * collapsed section opens on that render and only then mounts its fields
   * (planReveal). A field still not on screen then is said in the message.
   */
  const reveal = (shown: FieldErrorMap<F>, message: string | null) => {
    const total = errorCount(shown);
    const generation = revealGeneration.current;
    setTimeout(() => {
      // A later Submit, refusal or message replaced this one: its plan (and
      // the message it would write) is stale.
      if (generation !== revealGeneration.current) return;
      const plan = planReveal({
        shown,
        order,
        message,
        isOnScreen: (field) => nodes.fields.has(field) || nodes.inputs.has(field),
        isTextBox: (field) => nodes.inputs.has(field),
        countLine: total > 0 ? t(FIELDS_NEED_ATTENTION_KEY, { count: total }) : null,
        sayMessage: Platform.OS === 'ios',
      });
      if (plan.message !== message) setState((prev) => ({ ...prev, message: plan.message }));
      if (plan.announcement) AccessibilityInfo.announceForAccessibility(plan.announcement);
      const target = plan.target;
      if (target) {
        // A text box is its own scroll target; other fields register a wrapper.
        scrollNodeNow(nodes.fields.get(target) ?? nodes.inputs.get(target));
        setTimeout(() => {
          const input = nodes.inputs.get(target);
          const node = nodes.errors.get(target) ?? nodes.fields.get(target);
          if (input) input.focus();
          else if (node) AccessibilityInfo.sendAccessibilityEvent(node, 'focus');
        }, FOCUS_DELAY_MS - MEASURE_DELAY_MS);
      } else if (plan.message) {
        scrollToNode(() => nodes.message.get('node'));
      }
    }, MEASURE_DELAY_MS);
  };

  const validate = (only?: readonly F[]) => {
    const scope = only ? order.filter((field) => only.includes(field)) : order;
    revealGeneration.current += 1;
    const next = revealAll(settled, errors, scope);
    setState(next);
    // Standing server errors stay shown but do not block: the server judges
    // the resend. Focus and the count still cover everything on screen.
    if (errorCount(submitBlockers(errors, scope)) === 0) return true;
    reveal(visibleFieldErrors(next, errors, scope, values), null);
    return false;
  };

  const showServerErrors = (result: ServerFormErrors<F>) => {
    revealGeneration.current += 1;
    const next = applyServerErrors(settled, result, values);
    setState(next);
    if (errorCount(result.fields) > 0) {
      reveal(visibleFieldErrors(next, errors, order, values), result.message);
    } else if (result.message) {
      showMessage(result.message);
    }
  };

  const removeListRow = (fields: readonly F[], index: number) =>
    setState((prev) => withoutListRow(prev, fields, index));

  const setMessage = (message: string | null) => {
    revealGeneration.current += 1;
    setState((prev) => ({ ...prev, message }));
    if (message) showMessage(message);
  };

  return {
    visible,
    errorFor: (field) => visible[field],
    message: settled.message,
    blur: (field) => setState((prev) => revealField(prev, field, errors)),
    fieldRef: (field) => refCallbacks.field.get(field) ?? noopRef,
    inputRef: (field) => refCallbacks.input.get(field) ?? noopRef,
    focus: (field) => nodes.inputs.get(field)?.focus(),
    errorRef: (field) => refCallbacks.error.get(field) ?? noopRef,
    validate,
    showServerErrors,
    removeListRow,
    setMessage,
    messageRef: () => messageRef,
    reveals: settled.reveals,
  };
}
