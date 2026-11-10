import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { usePathname } from 'expo-router';
import { Keyboard, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { space } from '../tokens';
import { UNDO_WINDOW_MS } from '../../lib/deferred-commit';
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
//   showErrors(messages: string[])     → fans out into N toasts (max 5),
//                                        the 5th becomes "+ N more" if overflow
//   showServerError(message)           → persistent (no auto-dismiss)
//   dismiss(id) / dismissAll()
//
// Stack: 3 visible, max 5 in queue. Newer = top of stack (closest to thumb).
// Keyboard-aware: lifts above keyboard when visible.
//
// IDENTITY CONTRACT: the object handed to <ToastContext.Provider> is stable for
// the provider's whole lifetime. Screens legitimately put `toast` in useCallback
// / useEffect dependency arrays; if the context value flipped on every queue
// mutation, showing a toast would invalidate those callbacks and re-run their
// effects — which is how a failing fetch + its error toast became an infinite
// refetch loop in GalleryManager. Nothing below may depend on `queue` state:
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
  showErrors: (messages: string[]) => string[];
  showServerError: (message: string) => string;
  dismiss: (id: string) => void;
  dismissAll: () => void;
}

const ToastContext = createContext<ToastApi | null>(null);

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
  const { t } = useTranslation();
  const [queue, setQueue] = useState<ToastInstance[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const idCounterRef = useRef(0);
  const [keyboardOffset, setKeyboardOffset] = useState(0);

  // Mirror of `queue` that stable callbacks can read. Kept in lockstep by
  // `commitQueue` so `enqueue` never needs `queue` in its deps.
  const queueRef = useRef<ToastInstance[]>([]);

  // Latest `t` without making the API depend on it — a language switch must
  // not flip the context identity either.
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);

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

  // Cleanup timers on unmount.
  useEffect(() => {
    return () => {
      timersRef.current.forEach(clearTimeout);
      timersRef.current.clear();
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

      commitQueue((prev) => {
        const filtered = prev.filter((toast) => toast.id !== id);
        // Newest unshifted to index 0 — top of the visual stack.
        const next = [
          { id, message, severity, durationMs: duration, createdAt: now, action: options.action },
          ...filtered,
        ];
        // Evict oldest beyond QUEUE_CAP.
        if (next.length > QUEUE_CAP) {
          const evicted = next.slice(QUEUE_CAP);
          evicted.forEach((toast) => {
            const timer = timersRef.current.get(toast.id);
            if (timer) clearTimeout(timer);
            timersRef.current.delete(toast.id);
          });
          return next.slice(0, QUEUE_CAP);
        }
        return next;
      });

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
      showErrors: (messages) => {
        if (messages.length === 0) return [];
        const visible = messages.slice(0, 4);
        const overflow = messages.length - 4;
        const ids = visible.map((m) => enqueue(m, 'error'));
        if (overflow > 0) {
          ids.push(
            enqueue(tRef.current('common.moreIssues', { count: overflow }), 'error'),
          );
        }
        return ids;
      },
      dismiss,
      dismissAll,
    }),
    [enqueue, dismiss, dismissAll],
  );

  // Visible toasts ordered top-of-stack → bottom-of-stack. The newest
  // is rendered LAST so it draws on top under React Native's z-index model.
  const visible = queue.slice(0, VISIBLE_CAP);
  const overflow = queue.length - VISIBLE_CAP;

  const hostBottom = (keyboardOffset > 0 ? keyboardOffset : insets.bottom) + space[4];

  return (
    <ToastContext.Provider value={api}>
      {children}
      {visible.length > 0 ? (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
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
      ) : null}
    </ToastContext.Provider>
  );
}
