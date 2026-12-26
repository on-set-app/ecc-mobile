import { forwardRef, useEffect, useRef, useState, type ReactNode, type Ref } from 'react';

import { navTrace } from '@/src/lib/nav-trace';
import {
  Platform,
  TextInput,
  type TextInputInstance,
  type TextInputProps,
  View,
  type HostInstance,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import { inputTextAlign } from '../../i18n/direction';
import { fieldLocked, fieldLockProps } from '../input-lock';
import { FIELD_MIN_HEIGHT, INPUT_MAX_FONT_SCALE, ROW_VALUE_MIN_HEIGHT, inputTextLayout } from '../input-text';
import { useLayoutDirection } from '../../i18n/layout-direction-context';
import { fontFamilyFor, radius, space, typography } from '../tokens';
import { useTheme } from '../theme';
import { spokenName } from '../field-affix';
import { FieldAffix } from './FieldAffix';
import { FieldFootnote } from './FormErrors';
import { Text } from './Text';

const MULTILINE_MIN_HEIGHT = 72;

interface Props extends TextInputProps {
  label?: string;
  helper?: string;
  error?: string;
  /**
   * A fixed box at the start of the field, inside its outline: "+20" before
   * a phone number, the currency before an amount (FieldAffix). It is not
   * part of the value, takes no typing or focus, and is read to screen
   * readers after the field's name.
   */
  prefix?: string;
  /**
   * The whole field reads left to right, in Arabic too: the prefix box on
   * the left, the text after it (a phone number).
   */
  ltr?: boolean;
  /**
   * No typing. `editable={false}` and `readOnly` do the same (a form saving
   * passes `editable={!saving}`): any of the three locks the field, drawn
   * on the chip fill with secondary text (src/design/input-lock.ts).
   */
  disabled?: boolean;
  /**
   * A control at the end of the box, inside the outline (the password
   * field's Show / Hide). It brings its own 44 pt hit area.
   */
  trailing?: ReactNode;
  /**
   * 'box' (default): the outlined field. 'row': a row of a form card
   * (FormCard / FormCardInput): no outline or fill, a small label that
   * turns `danger` on error and `primary` while focused. The label is then
   * hidden from screen readers; give the text box `accessibilityLabel`.
   */
  appearance?: 'box' | 'row';
  /** useFormErrors' `errorRef(field)`, for screen-reader focus on the message. */
  errorRef?: Ref<HostInstance>;
}

export const Input = forwardRef<TextInputInstance, Props>(function Input(
  {
    label,
    helper,
    error,
    prefix,
    ltr = false,
    disabled,
    editable,
    readOnly,
    trailing,
    appearance = 'box',
    errorRef,
    style,
    onFocus,
    onBlur,
    ...rest
  },
  ref,
) {
  const { i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const direction = useLayoutDirection();
  const [focused, setFocused] = useState(false);
  // DIAGNOSTIC (typing loss): which field, by its label or placeholder; lengths only, never text.
  const traceId = String(rest.testID ?? label ?? rest.placeholder ?? '?').slice(0, 40);
  const valueLength = typeof rest.value === 'string' ? rest.value.length : -1;
  const lastTyped = useRef<number | null>(null);
  useEffect(() => {
    navTrace('input:value', { f: traceId, len: valueLength, typed: lastTyped.current });
  }, [traceId, valueLength]);

  // QA 2026-11-02: a multiline field kept the single-line box (fixed 52 pt,
  // centred), so a caller's taller input overflowed it and the placeholder
  // spilled above the border. Multiline grows the box and top-aligns text.
  const multiline = rest.multiline === true;
  const locale = i18n.language === 'en' ? 'en' : 'ar';
  // Single line: no line height (it pushes iOS text off centre); the input
  // fills the box and the platform centres it. Multiline: the language's
  // line height, text from the top (src/design/input-text.ts).
  const textLayout = inputTextLayout(multiline, locale);
  const row = appearance === 'row';
  // Saving (editable={false}), readOnly or disabled: one lock, so a caller's
  // prop is never overwritten and the field never takes typing mid-save.
  const locked = fieldLocked({ disabled, editable, readOnly });
  // A field locked while focused shows no focus ring.
  const showFocus = focused && !locked;

  // ON-SET 2: the outline identifies the control (borderControl, 1.5 pt,
  // 3:1 on every ground). Focus and error thicken it to 2 pt.
  const borderColor = error ? theme.danger : showFocus ? theme.focusRing : theme.borderControl;
  const borderWidth = showFocus || error ? 2 : 1.5;

  return (
    <View style={{ gap: row ? 2 : 6 }}>
      {label && row ? (
        <Text
          variant="footnote"
          weight={showFocus || error ? '600' : undefined}
          tone={error ? 'danger' : showFocus ? 'primary' : 'secondary'}
          // The text box carries the label; read once.
          aria-hidden
        >
          {label}
        </Text>
      ) : label ? (
        <Text variant="subhead" tone="secondary">
          {label}
        </Text>
      ) : null}
      <View
        style={
          row
            ? // The card draws the field; the row only lays out the value and its control.
              {
                flexDirection: 'row',
                alignItems: 'center',
                gap: space[2],
                minHeight: ROW_VALUE_MIN_HEIGHT,
                ...(ltr ? { direction: 'ltr' as const } : null),
              }
            : {
                flexDirection: 'row',
                // A left-to-right field keeps its prefix box on the left in Arabic too.
                ...(ltr ? { direction: 'ltr' as const } : null),
                alignItems: multiline ? 'stretch' : 'center',
                borderRadius: radius.md,
                borderColor,
                borderWidth,
                // Keep the text in place when the border thickens on focus.
                paddingHorizontal: space[4] - (borderWidth - 1.5),
                paddingVertical: multiline ? space[3] : 0,
                minHeight: FIELD_MIN_HEIGHT,
                backgroundColor: theme.surface,
                // Locked: the chip fill (text.primary and text.secondary
                // both pass AA on it, scripts/check-contrast.ts).
                ...(locked ? { backgroundColor: theme.chip, borderColor: theme.border } : null),
              }
        }
      >
        {prefix ? <FieldAffix text={prefix} theme={theme} locale={locale} locked={locked} ltr={ltr} /> : null}
        <TextInput
          ref={ref}
          {...rest}
          // The field's name for VoiceOver and TalkBack (and UI tests): the caller's own, else the
          // label shown above it, else the placeholder. Without it a field whose label is a
          // separate text was announced as an unnamed "text field" once it held a value.
          accessibilityLabel={spokenName(rest.accessibilityLabel ?? label ?? rest.placeholder, prefix)}
          // After the caller's props, from the one lock: neither editable
          // nor readOnly can reopen a locked field.
          {...fieldLockProps(locked)}
          accessibilityState={{ ...rest.accessibilityState, disabled: locked }}
          onChangeText={(text) => {
            lastTyped.current = text.length;
            navTrace('input:change', { f: traceId, len: text.length, prop: valueLength, locked });
            rest.onChangeText?.(text);
          }}
          onKeyPress={(e) => {
            navTrace('input:key', { f: traceId, k: e.nativeEvent.key.length === 1 ? 'c' : e.nativeEvent.key });
            rest.onKeyPress?.(e);
          }}
          onFocus={(e) => {
            navTrace('input:focus', { f: traceId, len: valueLength, locked });
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            navTrace('input:blur', { f: traceId, len: valueLength });
            setFocused(false);
            onBlur?.(e);
          }}
          placeholderTextColor={theme.text.tertiary}
          maxFontSizeMultiplier={INPUT_MAX_FONT_SCALE}
          style={[
            {
              flex: 1,
              ...textLayout,
              fontFamily: fontFamilyFor(locale),
              fontSize: typography.scale.callout.size,
              // Locked text stays readable: secondary passes AA on the chip
              // fill and on the row's card.
              color: locked ? theme.text.secondary : theme.text.primary,
              // A TextInput aligns physically, and unset it follows the
              // device language on iOS — pin it to the app's start side.
              // Callers can still override (e.g. an email field).
              textAlign: ltr ? 'left' : inputTextAlign(direction),
              ...(ltr ? { writingDirection: 'ltr' as const } : null),
              paddingVertical: 0,
              ...(multiline ? { minHeight: MULTILINE_MIN_HEIGHT } : null),
              ...(Platform.OS === 'android'
                ? ({ includeFontPadding: false } as object)
                : null),
            },
            style,
          ]}
        />
        {trailing}
      </View>
      <FieldFootnote error={error} helper={helper} errorRef={errorRef} />
    </View>
  );
});
