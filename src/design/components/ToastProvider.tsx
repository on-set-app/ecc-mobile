import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { usePathname } from 'expo-router';
import { Keyboard, Platform, View } from 'react-native';
import { FullWindowOverlay } from 'react-native-screens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { space } from '../tokens';
import { UNDO_WINDOW_MS } from '../../lib/deferred-commit';
import { enqueueToast, toastHostBottom } from '../toast-layout';
import { Toast, type ToastAction, type ToastSeverity } from './Toast';

// =============================================================================
// ToastProvider — global queue + bottom-anchored portal.
//
// API:
//   showError(message, options?)       → 5500ms, dismissible, returns id
//   showWarning(message, options?)     → 4500ms
//   showInfo(message, options?)        → 4000ms
//   showSuccess(message, options?)     → 4000ms
//   options.action { label, onPress }  → trailing text action (Undo), 6000ms
//   showServerError(message)           → persistent (no auto-dismiss)
//   dismiss(id) / dismissAll()
//
// Round 4 (F): toasts are for results only — Saved, Undo, a network failure.
// A field the user can fix is said under the field (FieldError), and a
// refusal tied to no field above the primary button (FormMessage); the old
// `showErrors` fan-out is gone. One error toast at a time: a new error
// replaces the one showing (toast-layout.ts).
//
// Stack: 3 visible, max 5 in queue. Newer = top of stack (closest to thumb).
// Keyboard-aware: lifts above keyboard when visible, and above the focused
// screen's bottom button bar (BottomBar registers its height here), so a
// toast never covers the primary action.
//
// IDENTITY CONTRACT: the object handed to <ToastContext.Provider> is stable for
// the provider's whole lifetime. Screens legitimately put `toast` in useCallback
// / useEffect dependency arrays; if the context value flipped on every queue
// mutation, showing a toast would invalidate those callbacks and re-run their
// effects — which is how a failing fetch + its error toast became an infinite
// refetch loop in the media manager (ManageMedia). Nothing below may depend on `queue` state:
// reads go through `queueRef`, writes go through `commitQueue`.
// =============================================================================

const VISIBLE_CAP = 3;
const QUEUE_CAP = 5;
const DEFAULT_DURATIONS: Record<ToastSeverity, number> = {
  error: 5500,
  warning: 4500,
  info: 4000,
  success: 4000,
};
const DEDUP_WINDOW_MS = 500;
/** A toast with an action (Undo) stays long enough to reach for it. */
export const TOAST_ACTION_DURATION_MS = UNDO_WINDOW_MS;

// Severities cleared when the route changes. An error or a warning describes
// the state of the screen that raised it — a producer who fails validation in
// onboarding and then signs out should not still be told to "Choose a profile
// type." on the welcome screen. Success and info toasts survive: several
// screens deliberately confirm and then navigate (save profile → back), and
// clearing those would swallow the confirmation.
const SEVERITIES_CLEARED_ON_NAVIGATION: readonly ToastSeverity[] = ['error', 'warning'];

interface ToastInstance {
  id: string;
  message: string;
  severity: ToastSeverity;
  durationMs: number; // 0 = persistent
  createdAt: number;
  action?: ToastAction;
}

export interface ShowOptions {
  durationMs?: number;
  /** Stable id for de-duplication. Two showError calls with the same id within 500ms collapse into one. */
  id?: string;
  /** Trailing text action, e.g. Undo. Raises the default duration to TOAST_ACTION_DURATION_MS. */
  action?: ToastAction;
}

export interface ToastApi {
  showError: (message: string, options?: ShowOptions) => string;
  showWarning: (message: string, options?: ShowOptions) => string;
  showInfo: (message: string, options?: ShowOptions) => string;
  showSuccess: (message: string, options?: ShowOptions) => string;
  showServerError: (message: string) => string;
  dismiss: (id: string) => void;
  dismissAll: () => void;
}

const ToastContext = createContext<ToastApi | null>(null);

/** Registers a bottom button bar's height (null = gone) under a key. */
type SetBottomBar = (key: string, height: number | null) => void;
const ToastBottomBarContext = createContext<SetBottomBar | null>(null);

/**
 * For BottomBar: report this bar's measured height (null when it is not on
 * the focused screen) so the toast host sits above it. A no-op outside the
 * provider.
 */
export function useToastBottomBar(): (height: number | null) => void {
  const set = useContext(ToastBottomBarContext);
  const key = useId();
  return useCallback((height: number | null) => set?.(key, height), [set, key]);
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error(
      'useToast() called outside ToastProvider. Make sure <ToastProvider> wraps your screen tree.',
    );
  }
  return ctx;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [queue, setQueue] = useState<ToastInstance[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const idCounterRef = useRef(0);
  const [keyboardOffset, setKeyboardOffset] = useState(0);
  const [bottomBars, setBottomBars] = useState<Readonly<Record<string, number>>>({});

  const setBottomBar = useCallback<SetBottomBar>((key, height) => {
    setBottomBars((prev) => {
      if (height === null) {
        if (!(key in prev)) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      }
      return prev[key] === height ? prev : { ...prev, [key]: height };
    });
  }, []);

  // Mirror of `queue` that stable callbacks can read. Kept in lockstep by
  // `commitQueue` so `enqueue` never needs `queue` in its deps.
  const queueRef = useRef<ToastInstance[]>([]);


  /** setQueue + queueRef mirror. The updater stays pure, so a StrictMode
   *  double-invoke lands on the same value and the mirror stays correct. */
  const commitQueue = useCallback((updater: (prev: ToastInstance[]) => ToastInstance[]) => {
    setQueue((prev) => {
      const next = updater(prev);
      queueRef.current = next;
      return next;
    });
  }, []);

  // Keyboard handling — lift the toast host above the keyboard top edge.
  useEffect(() => {
    const onShow = (e: { endCoordinates: { height: number }; duration?: number }) => {
      setKeyboardOffset(e.endCoordinates.height);
    };
    const onHide = () => setKeyboardOffset(0);
    const showSub = Keyboard.addListener('keyboardWillShow', onShow);
    const hideSub = Keyboard.addListener('keyboardWillHide', onHide);
    const showSubAnd = Keyboard.addListener('keyboardDidShow', onShow);
    const hideSubAnd = Keyboard.addListener('keyboardDidHide', onHide);
    return () => {
      showSub.remove();
      hideSub.remove();
      showSubAnd.remove();
      hideSubAnd.remove();
    };
  }, []);

  // Cleanup timers on unmount. The map is never replaced, only emptied.
  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach(clearTimeout);
      timers.clear();
    };
  }, []);

  const dismiss = useCallback(
    (id: string) => {
      commitQueue((prev) => prev.filter((toast) => toast.id !== id));
      const timer = timersRef.current.get(id);
      if (timer) {
        clearTimeout(timer);
        timersRef.current.delete(id);
      }
    },
    [commitQueue],
  );

  const dismissAll = useCallback(() => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current.clear();
    commitQueue(() => []);
  }, [commitQueue]);

  const dismissSeverities = useCallback(
    (severities: readonly ToastSeverity[]) => {
      // Timers are cleared before the commit so the updater handed to
      // commitQueue stays pure — see the IDENTITY CONTRACT note above.
      for (const toast of queueRef.current) {
        if (!severities.includes(toast.severity)) continue;
        const timer = timersRef.current.get(toast.id);
        if (timer) clearTimeout(timer);
        timersRef.current.delete(toast.id);
      }
      commitQueue((prev) => prev.filter((toast) => !severities.includes(toast.severity)));
    },
    [commitQueue],
  );

  // Clear screen-scoped toasts on navigation. The first render is not a
  // navigation, so the ref starts at the current path rather than null.
  const pathname = usePathname();
  const lastPathnameRef = useRef(pathname);
  useEffect(() => {
    if (lastPathnameRef.current === pathname) return;
    lastPathnameRef.current = pathname;
    dismissSeverities(SEVERITIES_CLEARED_ON_NAVIGATION);
  }, [pathname, dismissSeverities]);

  const enqueue = useCallback(
    (message: string, severity: ToastSeverity, options: ShowOptions = {}): string => {
      const now = Date.now();
      const id = options.id ?? `toast-${++idCounterRef.current}`;
      const duration =
        options.durationMs ??
        (options.action ? TOAST_ACTION_DURATION_MS : DEFAULT_DURATIONS[severity]);

      // De-dup: if a toast with the same id was shown within 500ms, reset its
      // timer rather than spawning a duplicate (prevents N keystrokes triggering
      // N identical "invalid format" toasts). Read the mirror, not the state —
      // depending on `queue` here is what destabilised the context value.
      const existing = queueRef.current.find((toast) => toast.id === id);
      if (existing && now - existing.createdAt < DEDUP_WINDOW_MS) {
        const oldTimer = timersRef.current.get(id);
        if (oldTimer) clearTimeout(oldTimer);
        if (duration > 0) {
          const timer = setTimeout(() => dismiss(id), duration);
          timersRef.current.set(id, timer);
        }
        return id;
      }

      // A new error replaces the one on screen (one error toast at a time);
      // the oldest beyond QUEUE_CAP is evicted. Dropped toasts' timers are
      // cleared here, outside the updater, so it stays pure.
      const incoming: ToastInstance = {
        id,
        message,
        severity,
        durationMs: duration,
        createdAt: now,
        action: options.action,
      };
      const { dropped } = enqueueToast(queueRef.current, incoming, QUEUE_CAP);
      for (const toast of dropped) {
        const timer = timersRef.current.get(toast.id);
        if (timer) clearTimeout(timer);
        timersRef.current.delete(toast.id);
      }
      commitQueue((prev) => enqueueToast(prev, incoming, QUEUE_CAP).queue);

      // A toast shown again under the same id restarts its clock.
      const previousTimer = timersRef.current.get(id);
      if (previousTimer) clearTimeout(previousTimer);
      if (duration > 0) {
        const timer = setTimeout(() => dismiss(id), duration);
        timersRef.current.set(id, timer);
      }
      return id;
    },
    [commitQueue, dismiss],
  );

  const api = useMemo<ToastApi>(
    () => ({
      showError: (message, options) => enqueue(message, 'error', options),
      showWarning: (message, options) => enqueue(message, 'warning', options),
      showInfo: (message, options) => enqueue(message, 'info', options),
      showSuccess: (message, options) => enqueue(message, 'success', options),
      showServerError: (message) =>
        enqueue(message, 'error', { durationMs: 0 }),
      dismiss,
      dismissAll,
    }),
    [enqueue, dismiss, dismissAll],
  );

  // Visible toasts ordered top-of-stack → bottom-of-stack. The newest
  // is rendered LAST so it draws on top under React Native's z-index model.
  const visible = queue.slice(0, VISIBLE_CAP);
  const overflow = queue.length - VISIBLE_CAP;

  const hostBottom = toastHostBottom({
    keyboard: keyboardOffset,
    safeBottom: insets.bottom,
    bottomBar: Math.max(0, ...Object.values(bottomBars)),
  });

  return (
    <ToastContext.Provider value={api}>
      <ToastBottomBarContext.Provider value={setBottomBar}>{children}</ToastBottomBarContext.Provider>
      {visible.length > 0 ? (
        <AboveModals>
          <View
            pointerEvents="box-none"
            style={{
              position: 'absolute',
              start: 0,
              end: 0,
              bottom: hostBottom,
              paddingHorizontal: space[5],
              gap: space[2],
            }}
          >
            {/* Render bottom-of-stack first so newer toasts overlay older ones. */}
            {visible
              .slice()
              .reverse()
              .map((toast, reverseIdx) => {
                const stackIdx = visible.length - 1 - reverseIdx;
                return (
                  <Toast
                    key={toast.id}
                    message={toast.message}
                    severity={toast.severity}
                    stackIndex={stackIdx}
                    action={toast.action}
                    onDismiss={() => dismiss(toast.id)}
                  />
                );
              })}
            {overflow > 0 ? (
              <View
                pointerEvents="none"
                style={{
                  alignSelf: 'center',
                  paddingVertical: 4,
                  paddingHorizontal: space[3],
                }}
              >
                {/* Tertiary-tone hint that more issues are queued behind. */}
              </View>
            ) : null}
          </View>
        </AboveModals>
      ) : null}
    </ToastContext.Provider>
  );
}

/**
 * On iOS the toast host is drawn in its own full-window overlay, above
 * native modal sheets (the role builder, profile edit…): drawn in the app
 * root it sat under them and a toast raised from a sheet was never seen.
 * The overlay passes touches through everywhere except on its own views
 * (RNSFullWindowOverlay's hit test), and it is mounted only while a toast
 * shows, so it can never be left behind catching taps. Elsewhere a plain
 * view in the root is already on top.
 */
function AboveModals({ children }: { children: ReactNode }) {
  if (Platform.OS !== 'ios') return <>{children}</>;
  // Not an accessibility-modal container (the native default is): as one,
  // VoiceOver would ignore the rest of the app while any toast shows, and
  // focus would jump to the toast, away from the field useFormErrors focuses.
  return (
    <FullWindowOverlay unstable_accessibilityContainerViewIsModal={false}>{children}</FullWindowOverlay>
  );
}
