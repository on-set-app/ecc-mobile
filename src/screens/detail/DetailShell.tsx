import type { ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EnterView, useShellEdges } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';

// =============================================================================
// DetailShell — the canvas of a pushed talent screen under the platform
// navigation bar (NativeHeader): the paper ground, the side safe areas (the
// top one too where no bar is shown) and the screen enter. The committing
// action is a button in the page (DESIGN.md, Navigation: the dock rule).
//
//   <DetailShell>
//     <NativeHeader title={…} backFallback="/(tabs)/explore" />
//     <ScrollView …>…</ScrollView>
//   </DetailShell>
// =============================================================================

const DETAIL_EDGES = ['top', 'left', 'right'] as const;

export function DetailShell({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const edges = useShellEdges(DETAIL_EDGES);
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }} edges={edges}>
        <EnterView style={{ flex: 1 }}>{children}</EnterView>
      </SafeAreaView>
    </View>
  );
}
