import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  Input,
  OptionRow,
  Stack,
  Text,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { safeBack } from '@/src/lib/safe-back';
import { submitVerification } from '@/src/lib/verification-client';
import { formatZodIssues } from '@/src/lib/zod-i18n';
import { CreateVerificationInput } from '@/src/shared/dto/verification';
import { VerificationKindValues, type VerificationKind } from '@/src/shared/enums';

// =============================================================================
// Producer verification submit screen.
// -----------------------------------------------------------------------------
// User picks a verification kind, supplies a URL pointing at the supporting
// document/profile, optionally adds a note, and submits. The 4 kinds map to
// the strategy doc's trust gate options:
//   - FILM_SYNDICATE    — Egyptian Film Syndicate license URL/scan
//   - COMMERCIAL_REGISTRY — Egyptian Commercial Registry record
//   - PORTFOLIO_URL     — IMDb credit, company site, Behance, etc.
//   - REFERENCE         — public LinkedIn-of-existing-producer / vouch link
//
// On success, navigate back to /(tabs); the producer home re-fetches its
// verification list on focus and shows a "Pending review" card.
// =============================================================================

const NOTE_MAX = 500;

export default function VerifyProducerScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();

  const [kind, setKind] = useState<VerificationKind | null>(null);
  const [documentUrl, setDocumentUrl] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const toast = useToast();

  const onSubmit = async () => {
    if (!kind) {
      toast.showError(t('verifyProducer.errors.kind'), { id: 'verify-kind' });
      return;
    }
    const parsed = CreateVerificationInput.safeParse({
      kind,
      documentUrl: documentUrl.trim(),
      note: note.trim() || undefined,
    });
    if (!parsed.success) {
      toast.showErrors(formatZodIssues(parsed.error.issues, t));
      return;
    }
    setSubmitting(true);
    try {
      await submitVerification(parsed.data);
      toast.showSuccess(
        t('verifyProducer.submitSuccess', {
          defaultValue: 'Verification submitted. We will review it shortly.',
        }),
      );
      safeBack(router, '/(tabs)');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'VERIFICATION_PENDING_EXISTS') {
        toast.showError(t('verifyProducer.errors.pending'), { id: 'verify-pending' });
      } else if (err instanceof ApiError) {
        toast.showServerError(err.message);
      } else {
        toast.showServerError(t('verifyProducer.errors.generic'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
      {/* Top bar — Cancel left, screen title centered. */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: space[5],
          paddingTop: space[2],
          paddingBottom: space[3],
        }}
      >
        {/* Cancel (not back) — abandons the verification form, so the
            visible label and the a11y label both say Cancel. */}
        <Pressable
          onPress={() => safeBack(router, '/(tabs)')}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('common.cancel')}
        >
          <Text variant="label" tone="secondary">
            {t('common.cancel')}
          </Text>
        </Pressable>
        <Text variant="label" tone="primary" weight="600">
          {t('verifyProducer.headerTitle')}
        </Text>
        <View style={{ width: 48 }} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: space[5], paddingBottom: space[8] }}
          keyboardShouldPersistTaps="handled"
        >
          <Stack gap={6}>
            <Stack gap={3}>
              <Text variant="display" tone="primary">
                {t('verifyProducer.title')}
              </Text>
              <Text variant="body" tone="secondary">
                {t('verifyProducer.subtitle')}
              </Text>
            </Stack>

            <Stack gap={3}>
              <Text variant="label" tone="secondary">
                {t('verifyProducer.kindLabel')}
              </Text>
              {VerificationKindValues.map((k) => (
                <OptionRow
                  key={k}
                  title={t(`verifyProducer.kinds.${k}.title`)}
                  subtitle={t(`verifyProducer.kinds.${k}.subtitle`)}
                  selected={kind === k}
                  onPress={() => setKind(k)}
                />
              ))}
            </Stack>

            {kind ? (
              <Stack gap={4}>
                <Input
                  label={t('verifyProducer.urlLabel')}
                  placeholder={t(`verifyProducer.kinds.${kind}.placeholder`)}
                  value={documentUrl}
                  onChangeText={setDocumentUrl}
                  autoCapitalize="none"
                  keyboardType="url"
                  helper={t('verifyProducer.urlHelper')}
                />
                <Input
                  label={t('verifyProducer.noteLabel')}
                  placeholder={t('verifyProducer.notePlaceholder')}
                  value={note}
                  onChangeText={(v) => setNote(v.slice(0, NOTE_MAX))}
                  helper={t('common.optional')}
                  multiline
                />
              </Stack>
            ) : null}

            <Button
              label={t('verifyProducer.submit')}
              variant="primary"
              size="lg"
              fullWidth
              loading={submitting}
              disabled={!kind || documentUrl.trim().length === 0}
              onPress={onSubmit}
            />

            <Text variant="caption" tone="tertiary" align="center">
              {t('verifyProducer.disclaimer')}
            </Text>
          </Stack>
        </ScrollView>
      </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
