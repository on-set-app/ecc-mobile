import { type ComponentProps } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Stack, Text } from '@/src/design/components';
import { StateIllustration } from '@/src/design/illustrations/StateIllustration';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';

// =============================================================================
// SuccessScreen — the moment after a talent finishes something (an
// application sent, an offer accepted): the art, a title and one line,
// centred, then the next place worth going as the one primary and a quiet
// way out. The title is announced as the screen's header.
// =============================================================================

/** Keeps the centred lines readable on a wide screen. */
const CONTENT_MAX_WIDTH = 360;

interface Action {
  label: string;
  onPress: () => void;
}

export function SuccessScreen({
  art,
  title,
  body,
  primary,
  secondary,
}: {
  art: ComponentProps<typeof StateIllustration>['kind'];
  title: string;
  body: string;
  primary: Action;
  secondary: Action;
}) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[6] }}>
          <Stack gap={3} style={{ alignItems: 'center', maxWidth: CONTENT_MAX_WIDTH }}>
            <StateIllustration kind={art} />
            <Text variant="title2" align="center" accessibilityRole="header">
              {title}
            </Text>
            <Text variant="callout" tone="secondary" align="center">
              {body}
            </Text>
          </Stack>
        </View>
        <Stack gap={2} style={{ paddingHorizontal: space[4], paddingVertical: space[3] }}>
          <Button label={primary.label} variant="primary" size="lg" fullWidth onPress={primary.onPress} />
          <Button label={secondary.label} variant="ghost" size="lg" fullWidth onPress={secondary.onPress} />
        </Stack>
      </SafeAreaView>
    </View>
  );
}
