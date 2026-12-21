import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo } from 'react-native';

import { useToast } from '@/src/design/components';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { readAudioDurationMs } from '@/src/lib/audio-duration';
import { UploadError, uploadAsset } from '@/src/lib/upload-asset';
import {
  VOICE_SAMPLE_PROBLEM_COPY,
  checkVoiceSampleDuration,
  checkVoiceSampleFile,
  voiceSampleUploadProblem,
} from '@/src/lib/voice-sample';

// =============================================================================
// Pick and upload the voice sample (UX phase B3b): the system file chooser
// for audio (expo-document-picker; no recording in the app), the checks in
// src/lib/voice-sample.ts, then the usual upload-url → PUT → register with
// kind AUDIO. The new sample replaces the live one on the server. `busy`
// covers the whole run, from reading the file to the register. The picker
// module loads on the first tap, so a development build made before the
// dependency was added fails there (a toast), not when the Me tab opens.
// =============================================================================

export function useVoiceSampleUpload(onUploaded: () => void) {
  const { t } = useTranslation();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  const refuse = (message: string) => {
    toast.showError(message);
    AccessibilityInfo.announceForAccessibility(message);
  };

  // A failed PUT or a picker error is not an API answer: the plain line.
  const apiErrorOrFallback = (err: unknown): string =>
    err instanceof ApiError
      ? apiErrorCopy(err, t, { fallbackKey: 'profile.voiceSample.uploadFailed' })
      : t('profile.voiceSample.uploadFailed');

  const failureCopy = (err: unknown): string => {
    const problem = voiceSampleUploadProblem(err);
    if (problem !== null) return t(VOICE_SAMPLE_PROBLEM_COPY[problem]);
    if (err instanceof UploadError) {
      if (err.stage === 'fetch') return t(VOICE_SAMPLE_PROBLEM_COPY.empty);
      return apiErrorOrFallback(err.cause);
    }
    return apiErrorOrFallback(err);
  };

  const pickAndUpload = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const DocumentPicker = await import('expo-document-picker');
      const picked = await DocumentPicker.getDocumentAsync({
        type: 'audio/*',
        multiple: false,
        copyToCacheDirectory: true,
      });
      if (picked.canceled || picked.assets.length === 0) return;
      const file = picked.assets[0];
      const checked = checkVoiceSampleFile(file);
      if (!checked.ok) {
        refuse(t(VOICE_SAMPLE_PROBLEM_COPY[checked.problem]));
        return;
      }
      setBusy(true);
      const length = checkVoiceSampleDuration(await readAudioDurationMs(file.uri));
      if (!length.ok) {
        refuse(t(VOICE_SAMPLE_PROBLEM_COPY[length.problem]));
        return;
      }
      const { durationMs } = length;
      await uploadAsset({
        uri: file.uri,
        kind: 'AUDIO',
        contentType: checked.contentType,
        ...(durationMs !== null ? { durationMs } : {}),
      });
      toast.showSuccess(t('profile.voiceSample.uploaded'));
      onUploaded();
    } catch (err) {
      refuse(failureCopy(err));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  return { busy, pickAndUpload };
}
