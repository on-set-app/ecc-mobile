import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ScrollViewInstance } from 'react-native';

import {
  BottomBar,
  Button,
  ConfirmAnchor,
  FormMessage,
  Input,
  ListGroup,
  ListRow,
  Section,
  Stack,
  useConfirmSheet,
} from '@/src/design/components';
import { useFormErrors } from '@/src/design/use-form-errors';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { SUPPORT_FIELDS, supportRequestProblems, type SupportField } from '@/src/lib/support-requests';
import { SettingsPage } from '@/src/screens/settings/SettingsPage';
import { useSupportRequests } from '@/src/screens/settings/use-support-requests';
import {
  SUPPORT_MESSAGE_MAX,
  SUPPORT_MESSAGE_MIN,
  SUPPORT_SUBJECT_MAX,
  SUPPORT_SUBJECT_MIN,
} from '@/src/shared/dto/support';

// =============================================================================
// /support — Help & support (Settings → Help & support).
// -----------------------------------------------------------------------------
// Common questions as rows: a tap opens the answer in a read-only sheet
// (Done only). Report a concern opens /report. Contact support takes a
// subject (3 to 120 characters, one line) and a message (10 to 2000); Submit
// request checks both as the server will, then sends them
// (src/lib/support-requests.ts). The form clears, with a success toast, only
// when the request is known to have arrived ('sent'); after a handoff or a
// failure it keeps what was typed, so the person can come back to it. A
// refusal shows under its field or above the button (useFormErrors).
// =============================================================================

const FAQS = ['applications', 'payments'] as const;

const FIELD_LIMITS: Record<SupportField, { min: number; max: number }> = {
  subject: { min: SUPPORT_SUBJECT_MIN, max: SUPPORT_SUBJECT_MAX },
  message: { min: SUPPORT_MESSAGE_MIN, max: SUPPORT_MESSAGE_MAX },
};

function SupportScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const confirmSheet = useConfirmSheet();
  const requests = useSupportRequests();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);

  const fieldMessage = (field: SupportField) => t(`support.errors.${field}`, FIELD_LIMITS[field]);
  const errors: Partial<Record<SupportField, string>> = {};
  for (const field of supportRequestProblems({ subject, message })) errors[field] = fieldMessage(field);
  const form = useFormErrors({ order: SUPPORT_FIELDS, errors, values: { subject, message }, scrollRef });

  const openAnswer = (faq: (typeof FAQS)[number]) => {
    confirmSheet.show({
      anchor: `faq-${faq}`,
      title: t(`support.faq.${faq}.question`),
      message: t(`support.faq.${faq}.answer`),
      cancelLabel: t('common.done'),
    });
  };

  const onSubmit = async () => {
    if (sending || !form.validate()) return;
    setSending(true);
    try {
      const result = await requests.submitSupportRequest({ subject, message });
      if (result.outcome === 'sent') {
        setSubject('');
        setMessage('');
      } else if (result.outcome === 'failed' && result.refusal) {
        const refused = requests.refusalErrors(result.refusal, fieldMessage);
        if (refused) form.showServerErrors(refused);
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
      scrollRef={scrollRef}
      bottomBar={
        // Pinned under the form, it rides on the keyboard: never covered.
        <BottomBar>
          {/* A refusal tied to no field, right by the Submit it answers. */}
          <FormMessage ref={form.messageRef()} message={form.message} />
          <Button
            label={t('support.submit')}
            size="lg"
            fullWidth
            loading={sending}
            onPress={() => void onSubmit()}
          />
        </BottomBar>
      }
    >
      <ListGroup>
        {FAQS.map((faq) => (
          <ConfirmAnchor key={faq} id={`faq-${faq}`}>
            <ListRow
              icon="info.circle"
              title={t(`support.faq.${faq}.question`)}
              subtitle={t(`support.faq.${faq}.hint`)}
              onPress={() => openAnswer(faq)}
            />
          </ConfirmAnchor>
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
            // The end-to-end flows find these fields by id: each label reads the
            // same as its control (e2e/README.md).
            testID="support-subject"
            ref={form.inputRef('subject')}
            label={t('support.subject')}
            value={subject}
            onChangeText={setSubject}
            onBlur={() => form.blur('subject')}
            error={form.errorFor('subject')}
            maxLength={SUPPORT_SUBJECT_MAX}
            editable={!sending}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => form.focus('message')}
          />
          <Input
            testID="support-message"
            ref={form.inputRef('message')}
            label={t('support.message')}
            value={message}
            onChangeText={setMessage}
            onBlur={() => form.blur('message')}
            error={form.errorFor('message')}
            maxLength={SUPPORT_MESSAGE_MAX}
            editable={!sending}
            multiline
            textAlignVertical="top"
          />
        </Stack>
      </Section>
    </SettingsPage>
  );
}

export default withAuthRoute(SupportScreen);
