import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, Chip, Input, Stack, Text, TickBox, useToast } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import {
  CONCERN_REASONS,
  SUPPORT_MESSAGE_MAX,
  isConcernReady,
  type ConcernReason,
} from '@/src/lib/support-requests';
import { SettingsPage } from '@/src/screens/settings/SettingsPage';
import { useSupportRequests } from '@/src/screens/settings/use-support-requests';

// =============================================================================
// /report — Report a concern (Privacy & security → Safety, Help & support).
// -----------------------------------------------------------------------------
// A general concern, not tied to one profile, project or message (those are
// reported from their own screen, through the report sheet and the reports
// API, and the note under the form says so). The person picks what it is
// about, describes it and ticks that it is made in good faith; Submit report
// waits for all three, sends it (src/lib/support-requests.ts), says "Report
// submitted" and goes back. When it does not go through, the page keeps
// what was typed.
// =============================================================================

function ReportConcernScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const requests = useSupportRequests();
  const [reason, setReason] = useState<ConcernReason | null>(null);
  const [details, setDetails] = useState('');
  const [goodFaith, setGoodFaith] = useState(false);
  const [sending, setSending] = useState(false);
  const ready = isConcernReady({ reason, details, goodFaith });
  const onBack = () => safeBack(router, '/settings');

  const onSubmit = async () => {
    if (!ready || reason === null || sending) return;
    setSending(true);
    try {
      const sent = await requests.submitGeneralConcern({
        reason,
        details,
        reasonLabel: t(`concern.reasons.${reason}`),
        subjectPrefix: t('concern.title'),
      });
      if (sent) {
        toast.showSuccess(t('concern.submitted'));
        onBack();
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <SettingsPage title={t('concern.title')} onBack={onBack} scrollProps={{ keyboardDismissMode: 'interactive' }}>
      <Stack gap={2}>
        <Text variant="footnote" tone="secondary">
          {t('concern.reasonLabel')}
        </Text>
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={t('concern.reasonLabel')}
          style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}
        >
          {CONCERN_REASONS.map((r) => (
            <Chip
              key={r}
              label={t(`concern.reasons.${r}`)}
              selected={reason === r}
              disabled={sending}
              accessibilityRole="radio"
              accessibilityState={{ checked: reason === r, disabled: sending }}
              onPress={() => setReason(r)}
            />
          ))}
        </View>
      </Stack>

      <Input
        label={t('concern.detailsLabel')}
        value={details}
        onChangeText={setDetails}
        maxLength={SUPPORT_MESSAGE_MAX}
        multiline
        textAlignVertical="top"
        editable={!sending}
      />

      <TickBox
        label={t('concern.goodFaith')}
        checked={goodFaith}
        disabled={sending}
        onToggle={() => setGoodFaith((v) => !v)}
      />

      <Stack gap={3}>
        <Button
          label={t('concern.submit')}
          size="lg"
          fullWidth
          disabled={!ready}
          loading={sending}
          onPress={() => void onSubmit()}
        />
        <Text variant="footnote" tone="secondary">
          {t('concern.fromScreenNote')}
        </Text>
      </Stack>
    </SettingsPage>
  );
}

export default withAuthRoute(ReportConcernScreen);
