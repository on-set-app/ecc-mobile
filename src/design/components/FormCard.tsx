import {
  Children,
  Fragment,
  forwardRef,
  isValidElement,
  useRef,
  type ReactNode,
  type Ref,
} from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type HostInstance,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native';

import { useRimWidth } from '@/components/ui/chrome-material';

import { radius, space } from '../tokens';
import { useTheme } from '../theme';
import { Input } from './Input';
import { Surface } from './Surface';

// =============================================================================
// FormCard / FormCardInput — a form's fields in one rounded card (the auth
// screens, 2026-12-22): one row per field, a small label above the value,
// hairlines between rows. The card grows with Dynamic Type; nothing in it has
// a fixed height.
//
//   <FormCard>
//     <FormCardInput ref={form.inputRef('email')} label={t('auth.emailLabel')}
//       value={email} onChangeText={setEmail} onBlur={() => form.blur('email')}
//       error={form.errorFor('email')} />
//     <FormCardInput … trailing={<ShowHide />} />
//   </FormCard>
//
// Errors follow the one form-error pattern (useFormErrors, FormErrors.tsx):
// a field's message sits directly under its value, inside its row (the
// danger mark and words; the label turns `danger` too, never colour alone);
// a problem that belongs to no field is the one FormMessage above the
// primary button. Never both for the same problem.
//
// Material: the `card` tone. A form card stands alone on its screen, so it
// may own glass (`glass`, on by default) and has its solid twin under Reduce
// Transparency, Increase Contrast, older iOS, Android and web (Surface).
// =============================================================================

export function FormCard({ children, glass = true }: { children: ReactNode; glass?: boolean }) {
  const theme = useTheme();
  const rimWidth = useRimWidth();
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <Surface glass={glass} padding={0}>
      {/* The clip is on an inner view so the solid twin's shadow is not cut off on iOS. */}
      <View style={{ borderRadius: radius.lg - rimWidth, borderCurve: 'continuous', overflow: 'hidden' }}>
        {rows.map((row, i) => (
          <Fragment key={row.key ?? i}>
            {i > 0 ? (
              <View
                aria-hidden
                style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.border, marginStart: space[4] }}
              />
            ) : null}
            {row}
          </Fragment>
        ))}
      </View>
    </Surface>
  );
}

interface FormCardInputProps extends Omit<TextInputProps, 'style'> {
  /** The small label above the value; also the text box's accessibility label. */
  label: string;
  /** The field's one message, under its value (from useFormErrors' `errorFor`). */
  error?: string;
  /** A quiet line under the value while there is no error ("At least 8 characters"). */
  helper?: string;
  /** A control at the row's end (Show / Hide, Paste). It brings its own 44 pt hit area. */
  trailing?: ReactNode;
  /** Text-box style: an address or a code is typed left to right (`writingDirection: 'ltr'`). */
  inputStyle?: TextInputProps['style'];
  /** useFormErrors' `errorRef(field)`, for screen-reader focus on the message. */
  errorRef?: Ref<HostInstance>;
}

/** Room above and below a row's label and value. */
const ROW_PADDING_VERTICAL = 10;

/**
 * One row of a FormCard: the shared Input in its `row` appearance, so it
 * keeps the app's one text-box behaviour (keyboard, text centring, focus).
 * A tap anywhere on the row focuses the text box.
 */
export const FormCardInput = forwardRef<TextInputInstance, FormCardInputProps>(function FormCardInput(
  { label, inputStyle, editable, readOnly, ...rest },
  ref,
) {
  const theme = useTheme();
  const own = useRef<TextInputInstance | null>(null);
  const setRef = (node: TextInputInstance | null) => {
    own.current = node;
    if (typeof ref === 'function') ref(node);
    else if (ref) ref.current = node;
  };
  const locked = editable === false || readOnly === true;

  return (
    // The row is a bigger tap target for its text box, not a second
    // accessible element: the text box is the control.
    <Pressable
      accessible={false}
      onPress={() => own.current?.focus()}
      style={{ paddingHorizontal: space[4], paddingVertical: ROW_PADDING_VERTICAL }}
    >
      <Input
        ref={setRef}
        {...rest}
        appearance="row"
        label={label}
        accessibilityLabel={rest.accessibilityLabel ?? label}
        disabled={editable === false}
        readOnly={readOnly}
        style={[
          // A web text box will not shrink below its intrinsic width
          // otherwise, pushing the trailing control out of the row.
          { minWidth: 0 },
          locked ? { color: theme.text.secondary } : null,
          inputStyle,
        ]}
      />
    </Pressable>
  );
});
