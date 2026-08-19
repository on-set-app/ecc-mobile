import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

import { color, space } from '../tokens';
import { useTheme } from '../theme';
import { Button } from './Button';
import { Stack } from './Stack';
import { Surface } from './Surface';
import { Text } from './Text';

// =============================================================================
// ConfirmSheet — the ON-SET replacement for Alert.alert and centered dialogs.
// -----------------------------------------------------------------------------
// The design language has no centered modal: every interruption rises from
// the bottom as a sheet (scrim + grabber + top-rounded surface), matching
// ReportSheet / TapeRequestSheet / the filter sheets. This provider gives
// screens an imperative Alert-shaped API so call sites stay one expression:
//
//   const confirmSheet = useConfirmSheet();
//   confirmSheet.show({
//     title, message,
//     actions: [{ label, variant: 'destructive', onPress }],
//     cancelLabel: t('common.cancel'),
//   });
//
// Actions render as stacked full-width buttons in the order given; the
// cancel label (when provided) renders last as a ghost button. Scrim tap,
// hardware back, and cancel all dismiss and fire onDismiss. An action press
// dismisses first, then runs its onPress — same contract as Alert.alert.
// =============================================================================

export interface ConfirmSheetAction {
  label: string;
  variant?: 'primary' | 'secondary' | 'destructive';
  onPress?: () => void;
}

export interface ConfirmSheetOptions {
  title: string;
  message?: string;
  actions?: ConfirmSheetAction[];
  /** Rendered last as a ghost button. Omit for sheets that must not offer a
   *  neutral way out (rare — prefer providing it). */
  cancelLabel?: string;
  /** Fired on scrim tap, hardware back, or the cancel button — not on
   *  action presses. */
  onDismiss?: () => void;
}

export interface ConfirmSheetApi {
  show(options: ConfirmSheetOptions): void;
}

const ConfirmSheetContext = createContext<ConfirmSheetApi | null>(null);

export function useConfirmSheet(): ConfirmSheetApi {
  const ctx = useContext(ConfirmSheetContext);
  if (!ctx) {
    throw new Error('useConfirmSheet must be used within ConfirmSheetProvider');
  }
  return ctx;
}

export function ConfirmSheetProvider({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const [options, setOptions] = useState<ConfirmSheetOptions | null>(null);
  // An action's onPress must run after the sheet has left the tree —
  // Alert.alert semantics; some handlers immediately present another sheet.
  const pendingRef = useRef<(() => void) | null>(null);

  const show = useCallback((next: ConfirmSheetOptions) => {
    pendingRef.current = null;
    setOptions(next);
  }, []);

  const dismiss = useCallback(() => {
    setOptions((current) => {
      current?.onDismiss?.();
      return null;
    });
  }, []);

  const runAction = useCallback((action: ConfirmSheetAction) => {
    if (Platform.OS === 'ios') {
      // Modal.onDismiss (iOS-only) fires the action once the sheet has
      // actually left the screen — required when the action presents
      // another modal.
      pendingRef.current = action.onPress ?? null;
      setOptions(null);
    } else {
      setOptions(null);
      action.onPress?.();
    }
  }, []);

  const onModalHidden = useCallback(() => {
    const pending = pendingRef.current;
    pendingRef.current = null;
    pending?.();
  }, []);

  const api = useMemo<ConfirmSheetApi>(() => ({ show }), [show]);

  return (
    <ConfirmSheetContext.Provider value={api}>
      {children}
      <Modal
        visible={options !== null}
        transparent
        animationType="slide"
        onRequestClose={dismiss}
        onDismiss={Platform.OS === 'ios' ? onModalHidden : undefined}
      >
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Pressable
            style={[StyleSheet.absoluteFill, { backgroundColor: color.scrim.strong }]}
            onPress={dismiss}
            accessibilityRole="button"
            accessibilityLabel={options?.cancelLabel ?? options?.title ?? ''}
          />
          <Surface
            padding={5}
            radiusKey="lg"
            variant="outlined"
            bordered={false}
            style={{
              borderBottomLeftRadius: 0,
              borderBottomRightRadius: 0,
              paddingBottom: Platform.OS === 'ios' ? space[8] : space[5],
            }}
          >
            {/* Grabber */}
            <View style={{ alignItems: 'center', paddingBottom: space[2] }}>
              <View
                style={{
                  width: 36,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: theme.border,
                }}
              />
            </View>
            <Stack gap={4}>
              <Stack gap={1}>
                <Text variant="h2" tone="primary">
                  {options?.title ?? ''}
                </Text>
                {options?.message ? (
                  <Text variant="body" tone="secondary">
                    {options.message}
                  </Text>
                ) : null}
              </Stack>
              <Stack gap={2}>
                {(options?.actions ?? []).map((action, index) => (
                  <Button
                    key={`${index}-${action.label}`}
                    label={action.label}
                    variant={action.variant ?? 'primary'}
                    size="lg"
                    fullWidth
                    onPress={() => runAction(action)}
                  />
                ))}
                {options?.cancelLabel ? (
                  <Button
                    label={options.cancelLabel}
                    variant="ghost"
                    size="lg"
                    fullWidth
                    onPress={dismiss}
                  />
                ) : null}
              </Stack>
            </Stack>
          </Surface>
        </View>
      </Modal>
    </ConfirmSheetContext.Provider>
  );
}
