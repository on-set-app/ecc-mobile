import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, Chip, Input, Stack, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import {
  CONCERN_REASONS,
  SUPPORT_EMAIL,
  SUPPORT_MESSAGE_MAX,
  concernMail,
  type ConcernReason,
} from '@/src/lib/support-mail';
import { SettingsPage } from '@/src/screens/settings/SettingsPage';
import { useSupportMail } from '@/src/screens/settings/use-support-mail';

// =============================================================================
// /report — Report a concern (Privacy & security → Safety, Help & support).
// -----------------------------------------------------------------------------
// A general concern, not tied to one profile, project or message (those are
// reported from their own screen, through the report sheet and the reports
// API, and the note under the form says so). The person picks what it is
// about, describes it, and sends it from their email app to support
// (src/lib/support-mail.ts); the page keeps what was typed in case the email
// is not sent. Sending confirms it is made in good faith, said in one
// sentence under the action.
// =============================================================================

function ReportConcernScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const sendMail = useSupportMail();
  const [reason, setReason] = useState<ConcernReason | null>(null);
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);
  const ready = reason !== null && details.trim().length > 0;
  const onBack = () => safeBack(router, '/settings');

  const onSubmit = async () => {
    if (!ready || sending) return;
    setSending(true);
    // The page stays with what was typed, in case the email is not sent.
    await sendMail(
      concernMail({
        subjectPrefix: t('concern.title'),
        reasonLabel: t(`concern.reasons.${reason}`),
        details,
      }),
    );
    setSending(false);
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
          {t('concern.goodFaith')}
        </Text>
        <Text variant="footnote" tone="secondary">
          {t('support.mailNote', { email: SUPPORT_EMAIL })}
        </Text>
        <Text variant="footnote" tone="secondary">
          {t('concern.fromScreenNote')}
        </Text>
      </Stack>
    </SettingsPage>
  );
}

export default withAuthRoute(ReportConcernScreen);
