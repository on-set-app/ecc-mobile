import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';

import { Stack, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { projectGoLiveNote, type ProjectGoLiveNote } from '@/src/lib/producer-verification';
import { loadProducerVerificationSummary } from '@/src/lib/verification-client';
import { VERIFY_PRODUCER_ROUTE } from '@/src/lib/verification-routes';

// =============================================================================
// GoLiveNote (round 4 set 2) — "this project goes live after verification".
// -----------------------------------------------------------------------------
// Submitting a project needs no verification any more, but it does not go
// live until the producer's verification is approved. The Review step and
// the Submitted screen say so, calmly, whenever the summary is anything but
// APPROVED, with the way to the status page. It never blocks Submit.
//
// The same flat card as VerifyBanner (a box because the producer can act on
// it): headline, one sentence, a plain text action.
//
// useProjectGoLiveNote answers null — draw nothing — while loading, when the
// read fails, when the producer is approved, and on a server without the
// summary route (404). That server still refuses the submit, and set 1's
// VerifyBanner covers it: `legacyBanner` tells the Review step to draw that
// one instead (only once the 404 is in, so the two never swap on screen).
// =============================================================================

export interface ProjectGoLiveNoteState {
  note: ProjectGoLiveNote | null;
  /** The server has no summary route: fall back to the set-1 VerifyBanner. */
  legacyBanner: boolean;
}

/** Reads the summary on every focus, so coming back from verification updates the note. */
export function useProjectGoLiveNote(): ProjectGoLiveNoteState {
  const [state, setState] = useState<ProjectGoLiveNoteState>({ note: null, legacyBanner: false });
  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadProducerVerificationSummary()
        .then((summary) => {
          if (active) setState({ note: projectGoLiveNote(summary), legacyBanner: summary === null });
        })
        // A failed read says nothing: no note, and not the old banner either.
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );
  return state;
}

export function GoLiveNote({ note, style }: { note: ProjectGoLiveNote; style?: StyleProp<ViewStyle> }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const title = t('projects.goLiveNote.title');
  const body = t(`projects.goLiveNote.body.${note}`);
  const cta = t(`projects.goLiveNote.cta.${note}`);
  return (
    <Pressable
      onPress={() => router.push(VERIFY_PRODUCER_ROUTE as never)}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${body} ${cta}`}
      style={({ pressed }) => [
        {
          backgroundColor: pressed ? theme.pressedFill : theme.surface,
          borderRadius: radius.lg,
          padding: space[4],
        },
        style,
      ]}
    >
      <Stack gap={1}>
        <Text variant="headline">{title}</Text>
        <Text variant="subhead" tone="secondary">
          {body}
        </Text>
        <Text variant="label" tone="accent" style={{ paddingTop: space[2] }}>
          {cta}
        </Text>
      </Stack>
    </Pressable>
  );
}
