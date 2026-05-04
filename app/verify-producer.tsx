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

import {
  Button,
  GlassBackdrop,
  Input,
  OptionRow,
  Stack,
  Text,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { submitVerification } from '@/src/lib/verification-client';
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
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async () => {
    setError(null);
    if (!kind) {
      setError(t('verifyProducer.errors.kind'));
      return;
    }
    const parsed = CreateVerificationInput.safeParse({
      kind,
      documentUrl: documentUrl.trim(),
      note: note.trim() || undefined,
    });
    if (!parsed.success) {
      setError(t('verifyProducer.errors.url'));
      return;
    }
    setSubmitting(true);
    try {
      await submitVerification(parsed.data);
      router.back();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'VERIFICATION_PENDING_EXISTS') {
        setError(t('verifyProducer.errors.pending'));
      } else if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(t('verifyProducer.errors.generic'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <GlassBackdrop>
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
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel={t("common.back")}>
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

            {error ? (
              <Text variant="caption" tone="danger">
                {error}
              </Text>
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
    </GlassBackdrop>
  );
}
