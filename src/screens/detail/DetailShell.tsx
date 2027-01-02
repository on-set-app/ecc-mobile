import type { ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EnterView, NavBarInset, useShellEdges } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';

// =============================================================================
// DetailShell — the canvas of a pushed talent screen under the platform
// navigation bar (NativeHeader): the paper ground, the side safe areas (the
// top one too where no bar is shown), the screen enter, and the floating dock
// as the root's last child, where it positions itself above the home
// indicator. Under the clear bar of iOS 26+ the children start below the
// bar, unless `underNavBar`: the child is the page's scroll view, which
// takes useScrollUnderNavBar and runs beneath the bar.
//
//   <DetailShell dock={<FloatingActionBar primary={…} />}>
//     <NativeHeader title={…} backFallback="/(tabs)/explore" />
//     <ScrollView …>…</ScrollView>
//   </DetailShell>
// =============================================================================

const DETAIL_EDGES = ['top', 'left', 'right'] as const;

export function DetailShell({
  children,
  dock,
  underNavBar = false,
}: {
  children: ReactNode;
  dock?: ReactNode;
  /** The child is the page's scroll view (useScrollUnderNavBar): it runs beneath a clear bar. */
  underNavBar?: boolean;
}) {
  const theme = useTheme();
  const edges = useShellEdges(DETAIL_EDGES);
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }} edges={edges}>
        <NavBarInset underNavBar={underNavBar}>
          <EnterView style={{ flex: 1 }}>{children}</EnterView>
        </NavBarInset>
      </SafeAreaView>
      {dock}
    </View>
  );
}
