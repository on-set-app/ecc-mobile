import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, SuccessMark, Text, TextureBackdrop } from '@/src/design/components';
import {
  SUCCESS_ACTION_MAX_WIDTH,
  SUCCESS_BODY_MAX_WIDTH,
  successBackdrop,
} from '@/src/design/success-moment';
import { useTheme } from '@/src/design/theme';
import { color, space } from '@/src/design/tokens';

// =============================================================================
// SuccessScreen — the moment after something is done (an application sent,
// an offer accepted, a project sent for review; DESIGN.md, Shared parts).
// -----------------------------------------------------------------------------
// The header names the event ("Application submitted"), start-aligned, with
// no Back. Below it, centred: the ivory glass circle with its check
// (SuccessMark), the result as the title ("Application sent"), one line on
// what happens next, and ONE gold button to the next place worth going.
// Behind it the moving ivory texture, or the amber one at 0.45 in dark; still
// without motion. `notes` carries a screen's own notices above the button.
// The page scrolls, so large text never pushes the button off screen.
// =============================================================================

interface Action {
  label: string;
  onPress: () => void;
}

export function SuccessScreen({
  heading,
  title,
  body,
  action,
  notes,
}: {
  /** The event, in the header: "Application submitted". */
  heading: string;
  /** The result: "Application sent". */
  title: string;
  /** What happens next, in a sentence or two. */
  body: string;
  /** The one way on. */
  action: Action;
  notes?: ReactNode;
}) {
  const theme = useTheme();
  const backdrop = successBackdrop(theme.scheme);
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <TextureBackdrop texture={backdrop.texture} opacity={backdrop.opacity} />
      <SafeAreaView style={{ flex: 1 }}>
        <View style={{ paddingHorizontal: space[4], paddingTop: space[2], paddingBottom: space[2] }}>
          <Text variant="title2" accessibilityRole="header">
            {heading}
          </Text>
        </View>
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: space[3],
            paddingTop: space[4],
            paddingBottom: space[8],
          }}
        >
          <SuccessMark />
          <Text variant="hero" align="center" style={{ marginBottom: space[3] + 2 }}>
            {title}
          </Text>
          <Text
            variant="body"
            align="center"
            style={{
              maxWidth: SUCCESS_BODY_MAX_WIDTH,
              marginBottom: space[8] - 2,
              color: color.successMoment.body[theme.scheme],
            }}
          >
            {body}
          </Text>
          <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: space[3] }}>
            {notes ? <View style={{ alignSelf: 'stretch', gap: space[2] }}>{notes}</View> : null}
            <View style={{ width: '100%', maxWidth: SUCCESS_ACTION_MAX_WIDTH }}>
              <Button label={action.label} variant="primary" size="lg" fullWidth onPress={action.onPress} />
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
