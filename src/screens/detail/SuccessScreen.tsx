import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, QuietFadeIn, SuccessMark, Text } from '@/src/design/components';
import { SUCCESS_ACTION_MAX_WIDTH, SUCCESS_BODY_MAX_WIDTH } from '@/src/design/success-moment';
import { useTheme } from '@/src/design/theme';
import { color, space } from '@/src/design/tokens';

// =============================================================================
// SuccessScreen — the moment after something is done (an application sent,
// an offer accepted, a project sent for review; DESIGN.md, Shared parts).
// -----------------------------------------------------------------------------
// No header and no Back: the result is said once, centred. The ivory glass
// circle with its check (SuccessMark), the result as the title ("Application
// sent", the screen's heading for screen readers), one line on what happens
// next, and ONE gold button to the next place worth going. The plain canvas
// behind it; the mark and the title fade in once, quietly (QuietFadeIn), and
// are simply there under Reduce Motion. `notes` carries a screen's own
// notices above the button. The page scrolls, so large text never pushes the
// button off screen.
// =============================================================================

interface Action {
  label: string;
  onPress: () => void;
}

export function SuccessScreen({
  title,
  body,
  action,
  notes,
}: {
  /** The result: "Application sent". */
  title: string;
  /** What happens next, in a sentence or two. */
  body: string;
  /** The one way on. */
  action: Action;
  notes?: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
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
          <QuietFadeIn style={{ alignItems: 'center', alignSelf: 'stretch' }}>
            <SuccessMark />
            <Text variant="hero" align="center" accessibilityRole="header" style={{ marginBottom: space[3] + 2 }}>
              {title}
            </Text>
          </QuietFadeIn>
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
