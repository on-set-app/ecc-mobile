import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type ScrollViewInstance } from 'react-native';

import {
  BottomBar,
  Button,
  Chip,
  FieldError,
  FormMessage,
  Input,
  Notice,
  Stack,
  Text,
  TickBox,
} from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { useFormErrors } from '@/src/design/use-form-errors';
import { consentTickCopyKey } from '@/src/lib/consent-ticks';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import {
  CONCERN_FIELDS,
  CONCERN_REASONS,
  concernProblems,
  type ConcernField,
  type ConcernReason,
} from '@/src/lib/support-requests';
import { SettingsPage } from '@/src/screens/settings/SettingsPage';
import { useSupportRequests } from '@/src/screens/settings/use-support-requests';
import { ConsentTickKinds } from '@/src/shared/constants/consents';
import { GENERAL_REPORT_NOTES_MIN, REPORT_NOTES_MAX } from '@/src/shared/dto/report';

// =============================================================================
// /report — Report a concern (Privacy & security → Safety, Help & support).
// -----------------------------------------------------------------------------
// A general concern, not tied to one profile, project or message (those are
// reported from their own screen, through the report sheet, and the note
// under the form says so). The person picks what it is about, describes it
// (10 to 1000 characters) and ticks that it is made in good faith (worded
// at the version sent, consents.ticks.REPORT_GOOD_FAITH); Submit
// report checks all three, as the server will, then sends a GENERAL report
// (src/lib/support-requests.ts). The page goes back, with a success toast,
// only when the report is known to have arrived ('sent'); after a handoff or
// a failure it stays with what was typed. A refusal shows under its field,
// a refused tick under the tick box, the rest above the button.
// =============================================================================

function ReportConcernScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const requests = useSupportRequests();
  const [reason, setReason] = useState<ConcernReason | null>(null);
  const [details, setDetails] = useState('');
  const [goodFaith, setGoodFaith] = useState(false);
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const onBack = () => safeBack(router, '/settings');

  const fieldMessage = (field: ConcernField) =>
    t(`concern.errors.${field}`, { min: GENERAL_REPORT_NOTES_MIN, max: REPORT_NOTES_MAX });
  const errors: Partial<Record<ConcernField, string>> = {};
  for (const field of concernProblems({ reason, details, goodFaith })) errors[field] = fieldMessage(field);
  const form = useFormErrors({
    order: CONCERN_FIELDS,
    errors,
    values: { reason, details, goodFaith },
    scrollRef,
  });
  const reasonError = form.errorFor('reason');
  const goodFaithError = form.errorFor('goodFaith');

  const onSubmit = async () => {
    if (sending || !form.validate() || reason === null) return;
    setSending(true);
    try {
      const result = await requests.submitGeneralConcern({
        reason,
        details,
        reasonLabel: t(`concern.reasons.${reason}`),
        subjectPrefix: t('concern.title'),
      });
      if (result.outcome === 'sent') {
        onBack();
      } else if (result.outcome === 'failed' && result.refusal) {
        const refused = requests.refusalErrors(result.refusal, fieldMessage, 'goodFaith');
        if (refused) form.showServerErrors(refused);
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <SettingsPage
      title={t('concern.title')}
      backFallback="/settings"
      scrollProps={{ keyboardDismissMode: 'interactive' }}
      scrollRef={scrollRef}
      bottomBar={
        // Pinned under the form, it rides on the keyboard: never covered.
        <BottomBar>
          {/* A refusal tied to no field, right by the Submit it answers. */}
          <FormMessage ref={form.messageRef()} message={form.message} />
          <Button
            label={t('concern.submit')}
            size="lg"
            fullWidth
            loading={sending}
            onPress={() => void onSubmit()}
          />
        </BottomBar>
      }
    >
      <View ref={form.fieldRef('reason')} collapsable={false}>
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
          {reasonError ? <FieldError ref={form.errorRef('reason')} message={reasonError} /> : null}
        </Stack>
      </View>

      <Input
        // The end-to-end flows find this field by id: its label reads the same
        // as the control (e2e/README.md).
        testID="report-details"
        ref={form.inputRef('details')}
        label={t('concern.detailsLabel')}
        value={details}
        onChangeText={setDetails}
        onBlur={() => form.blur('details')}
        error={form.errorFor('details')}
        maxLength={REPORT_NOTES_MAX}
        multiline
        textAlignVertical="top"
        editable={!sending}
      />

      <View ref={form.fieldRef('goodFaith')} collapsable={false}>
        <Stack gap={1}>
          <TickBox
            label={t(consentTickCopyKey(ConsentTickKinds.ReportGoodFaith))}
            checked={goodFaith}
            disabled={sending}
            onToggle={() => setGoodFaith((v) => !v)}
          />
          {goodFaithError ? <FieldError ref={form.errorRef('goodFaith')} message={goodFaithError} /> : null}
        </Stack>
      </View>

      {/* The design's closing amber note. */}
      <Notice message={t('concern.fromScreenNote')} />
    </SettingsPage>
  );
}

export default withAuthRoute(ReportConcernScreen);
