import type { Href } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import {
  Button,
  EnterView,
  KeyboardAvoider,
  NativeHeader,
  NavBarInset,
  Stack,
  Text,
  useShellEdges,
  type HeaderItem,
  type HeaderTitleMenu,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';

// =============================================================================
// ProjectPage — the frame of a pushed producer screen (UI/UX step 4a; the
// project screens, then the applicants board, applicant, compare, booking
// and saved talent in step 4b): the canvas, the safe area, the screen
// enter, and the platform navigation bar (NativeHeader; DESIGN.md, Navigation
// rules): the system Back leading (or Cancel, on step 1 of a flow), the
// compact title (a menu button with `titleMenu`), bar items trailing. The
// body fills the rest; a screen with a
// BottomBar (which pads the home indicator itself) or a FloatingActionBar
// (whose content padding includes it) passes it as `bottomBar`, so the frame
// leaves the bottom edge to it.
//
// The page is the keyboard rule's KeyboardAvoider (DESIGN.md, Keyboard): a
// form body uses KeyboardScrollView, and the BottomBar rides on the keyboard.
//
// Under the clear bar of iOS 26+ the body starts below the bar, unless
// `underNavBar`: the body is the page's scroll view, which takes
// useScrollUnderNavBar and runs beneath the bar.
// =============================================================================

const EDGES_WITH_BAR: readonly Edge[] = ['top', 'left', 'right'];
const EDGES_ALONE: readonly Edge[] = ['top', 'left', 'right', 'bottom'];

export interface ProjectPageProps {
  title: string;
  /** Where Back goes when the page opened with nothing under it (NativeHeader). */
  backFallback?: Href;
  /**
   * Step 1 of a multi-step flow (DESIGN.md, Modal grammar): the word Cancel
   * leads in place of Back and runs this.
   */
  onCancel?: () => void;
  /** Bar items at the header's trailing end. */
  items?: readonly (HeaderItem | false | null | undefined)[];
  /** The title opens a menu (the board's role switcher). */
  titleMenu?: HeaderTitleMenu;
  /** The screen's BottomBar or FloatingActionBar: the last child of the root view. */
  bottomBar?: ReactNode;
  /** Modals the screen owns, drawn after everything else. */
  overlays?: ReactNode;
  /** The body is the page's scroll view (useScrollUnderNavBar): it runs beneath a clear bar. */
  underNavBar?: boolean;
  children: ReactNode;
}

export function ProjectPage({
  title,
  backFallback,
  onCancel,
  items,
  titleMenu,
  bottomBar,
  overlays,
  underNavBar = false,
  children,
}: ProjectPageProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const edges = useShellEdges(bottomBar ? EDGES_WITH_BAR : EDGES_ALONE);
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <NativeHeader
        title={title}
        backFallback={backFallback}
        leading={onCancel ? { type: 'button', label: t('common.cancel'), onPress: onCancel } : undefined}
        items={items}
        titleMenu={titleMenu}
      />
      <KeyboardAvoider>
        <SafeAreaView style={{ flex: 1 }} edges={edges}>
          <NavBarInset underNavBar={underNavBar}>
            <EnterView style={{ flex: 1 }}>
              <View style={{ flex: 1 }}>{children}</View>
            </EnterView>
          </NavBarInset>
        </SafeAreaView>
        {bottomBar}
      </KeyboardAvoider>
      {overlays}
    </View>
  );
}

/** The body while a project loads, or when it could not be read. */
export function ProjectPageState({
  error,
  onRetry,
  onBack,
  retryLabel,
  backLabel,
  errorTitle,
}: {
  /** Null while loading. */
  error: string | null;
  onRetry?: () => void;
  onBack?: () => void;
  retryLabel?: string;
  backLabel?: string;
  errorTitle: string;
}) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[6] }}>
      {error === null ? (
        <ActivityIndicator color={theme.text.secondary} />
      ) : (
        <Stack gap={3} style={{ alignItems: 'center' }}>
          <Text variant="title3" align="center">
            {errorTitle}
          </Text>
          {/* The fallback copy is often the title itself: say it once. */}
          {error !== errorTitle ? (
            <Text variant="callout" tone="secondary" align="center">
              {error}
            </Text>
          ) : null}
          {onRetry && retryLabel ? (
            <Button label={retryLabel} variant="secondary" size="md" onPress={onRetry} />
          ) : null}
          {onBack && backLabel ? (
            <Button label={backLabel} variant="ghost" size="md" onPress={onBack} />
          ) : null}
        </Stack>
      )}
    </View>
  );
}
