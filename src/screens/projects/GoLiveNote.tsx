import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { StyleProp, ViewStyle } from 'react-native';

import { Notice } from '@/src/design/components';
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
// The design's Notice: one sentence and its text action.
//
// useProjectGoLiveNote answers null — draw nothing — while loading, when the
// read fails, when the producer is approved, and on a server without the
// summary route (404). That server still refuses the submit, and set 1's
// verify note covers it: `legacyBanner` tells the Review step to draw that
// one instead (only once the 404 is in, so the two never swap on screen).
// =============================================================================

export interface ProjectGoLiveNoteState {
  note: ProjectGoLiveNote | null;
  /** The server has no summary route: fall back to the set-1 verify note. */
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
  const router = useRouter();
  return (
    <Notice
      style={style}
      message={t(`projects.goLiveNote.body.${note}`)}
      action={{
        label: t(`projects.goLiveNote.cta.${note}`),
        onPress: () => router.push(VERIFY_PRODUCER_ROUTE as never),
      }}
    />
  );
}
