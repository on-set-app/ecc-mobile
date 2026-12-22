import type { ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import {
  Button,
  EnterView,
  KeyboardAvoider,
  ScreenHeader,
  Stack,
  Text,
  type ScreenHeaderProps,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';

// =============================================================================
// ProjectPage — the frame of a pushed producer screen (UI/UX step 4a; the
// project screens, then the applicants board, applicant, compare, booking
// and saved talent in step 4b): the canvas, the safe area, the screen
// enter, and the header drawn in the page (DESIGN.md, Navigation rules): the
// round Back leading (or Cancel, on step 1 of a flow), the compact title
// (a menu button with `titleMenu`), round buttons trailing. The body fills the rest; a screen with a
// BottomBar (which pads the home indicator itself) or a FloatingActionBar
// (whose content padding includes it) passes it as `bottomBar`, so the frame
// leaves the bottom edge to it.
//
// The page is the keyboard rule's KeyboardAvoider (DESIGN.md, Keyboard): a
// form body uses KeyboardScrollView, and the BottomBar rides on the keyboard.
// =============================================================================

const EDGES_WITH_BAR: readonly Edge[] = ['top', 'left', 'right'];
const EDGES_ALONE: readonly Edge[] = ['top', 'left', 'right', 'bottom'];

export interface ProjectPageProps {
  title: string;
  onBack: () => void;
  /** 'cancel' on step 1 of a multi-step flow (DESIGN.md, Modal grammar). */
  backKind?: 'back' | 'cancel';
  /** Round buttons at the header's trailing end. */
  actions?: ReactNode;
  /** The title opens a menu (the board's role switcher). */
  titleMenu?: ScreenHeaderProps['titleMenu'];
  /** The screen's BottomBar or FloatingActionBar: the last child of the root view. */
  bottomBar?: ReactNode;
  /** Modals the screen owns, drawn after everything else. */
  overlays?: ReactNode;
  children: ReactNode;
}

export function ProjectPage({
  title,
  onBack,
  backKind,
  actions,
  titleMenu,
  bottomBar,
  overlays,
  children,
}: ProjectPageProps) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <KeyboardAvoider>
        <SafeAreaView style={{ flex: 1 }} edges={bottomBar ? EDGES_WITH_BAR : EDGES_ALONE}>
          <EnterView style={{ flex: 1 }}>
            <ScreenHeader
              title={title}
              onBack={onBack}
              backKind={backKind}
              actions={actions}
              titleMenu={titleMenu}
              style={{ paddingHorizontal: space[4], paddingTop: space[2] }}
            />
            <View style={{ flex: 1 }}>{children}</View>
          </EnterView>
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
