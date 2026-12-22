import type { ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EnterView } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';

// =============================================================================
// DetailShell — the canvas of a pushed talent screen whose header is drawn
// in the page (ScreenHeader, round Back leading): the paper ground, the top
// safe area, the screen enter, and the floating dock as the root's last
// child, where it positions itself above the home indicator.
//
//   <DetailShell dock={<FloatingActionBar primary={…} />}>
//     <ScrollView …><ScreenHeader title={…} onBack={goBack} />…</ScrollView>
//   </DetailShell>
// =============================================================================

export function DetailShell({ children, dock }: { children: ReactNode; dock?: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
        <EnterView style={{ flex: 1 }}>{children}</EnterView>
      </SafeAreaView>
      {dock}
    </View>
  );
}
