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
  Text,
  useConfirmSheet,
} from '@/src/design/components';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import {
  SUPPORT_EMAIL,
  SUPPORT_MESSAGE_MAX,
  SUPPORT_SUBJECT_MAX,
  isSupportRequestReady,
} from '@/src/lib/support-mail';
import { SettingsPage } from '@/src/screens/settings/SettingsPage';
import { useSupportMail } from '@/src/screens/settings/use-support-mail';

// =============================================================================
// /support — Help & support (Settings → Help & support).
// -----------------------------------------------------------------------------
// Common questions as rows: a tap opens the answer in a read-only sheet
// (Done only). Report a concern opens /report. Contact support takes a
// subject and a message and sends them from the person's email app,
// addressed to support (src/lib/support-mail.ts); the fields keep what was
// typed in case the email is not sent.
// =============================================================================

const FAQS = ['applications', 'payments'] as const;

function SupportScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const confirmSheet = useConfirmSheet();
  const sendMail = useSupportMail();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const ready = isSupportRequestReady(subject, message);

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
    await sendMail({ subject, body: message });
    setSending(false);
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
            returnKeyType="next"
          />
          <Input
            label={t('support.message')}
            value={message}
            onChangeText={setMessage}
            maxLength={SUPPORT_MESSAGE_MAX}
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
          <Text variant="footnote" tone="secondary">
            {t('support.mailNote', { email: SUPPORT_EMAIL })}
          </Text>
        </Stack>
      </Section>
    </SettingsPage>
  );
}

export default withAuthRoute(SupportScreen);
