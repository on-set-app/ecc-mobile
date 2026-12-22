import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  Button,
  Input,
  ListGroup,
  ListRow,
  Section,
  Stack,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import {
  SUPPORT_MESSAGE_MAX,
  SUPPORT_SUBJECT_MAX,
  isSupportRequestReady,
} from '@/src/lib/support-requests';
import { SettingsPage } from '@/src/screens/settings/SettingsPage';
import { useSupportRequests } from '@/src/screens/settings/use-support-requests';

// =============================================================================
// /support — Help & support (Settings → Help & support).
// -----------------------------------------------------------------------------
// Common questions as rows: a tap opens the answer in a read-only sheet
// (Done only). Report a concern opens /report. Contact support takes a
// subject and a message; Submit request sends them
// (src/lib/support-requests.ts), says "Request submitted" and clears the
// form. When it does not go through, the form keeps what was typed.
// =============================================================================

const FAQS = ['applications', 'payments'] as const;

function SupportScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const confirmSheet = useConfirmSheet();
  const toast = useToast();
  const requests = useSupportRequests();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const ready = isSupportRequestReady({ subject, message });

  const openAnswer = (faq: (typeof FAQS)[number]) => {
    confirmSheet.show({
      title: t(`support.faq.${faq}.question`),
      message: t(`support.faq.${faq}.answer`),
      cancelLabel: t('common.done'),
    });
  };

  const onSubmit = async () => {
    if (!ready || sending) return;
    setSending(true);
    try {
      if (await requests.submitSupportRequest({ subject, message })) {
        setSubject('');
        setMessage('');
        toast.showSuccess(t('support.submitted'));
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <SettingsPage
      title={t('settings.support')}
      onBack={() => safeBack(router, '/settings')}
      scrollProps={{ keyboardDismissMode: 'interactive' }}
    >
      <ListGroup>
        {FAQS.map((faq) => (
          <ListRow
            key={faq}
            icon="questionmark.circle"
            title={t(`support.faq.${faq}.question`)}
            subtitle={t(`support.faq.${faq}.hint`)}
            onPress={() => openAnswer(faq)}
          />
        ))}
        <ListRow
          icon="flag"
          title={t('concern.title')}
          subtitle={t('support.reportHint')}
          onPress={() => router.push('/report' as never)}
        />
      </ListGroup>

      <Section title={t('support.contact')}>
        <Stack gap={3}>
          <Input
            label={t('support.subject')}
            value={subject}
            onChangeText={setSubject}
            maxLength={SUPPORT_SUBJECT_MAX}
            editable={!sending}
            returnKeyType="next"
          />
          <Input
            label={t('support.message')}
            value={message}
            onChangeText={setMessage}
            maxLength={SUPPORT_MESSAGE_MAX}
            editable={!sending}
            multiline
            textAlignVertical="top"
          />
          <Button
            label={t('support.submit')}
            size="lg"
            fullWidth
            disabled={!ready}
            loading={sending}
            onPress={() => void onSubmit()}
          />
        </Stack>
      </Section>
    </SettingsPage>
  );
}

export default withAuthRoute(SupportScreen);
