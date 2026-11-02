import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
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
  Surface,
  Text,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { safeBack } from '@/src/lib/safe-back';
import {
  listOwnVerifications,
  submitVerification,
  uploadVerificationDocument,
  VERIFICATION_ERROR_CODES,
  VerificationDocTooLargeError,
} from '@/src/lib/verification-client';
import { formatZodIssues } from '@/src/lib/zod-i18n';
import { DocumentCapture } from '@/src/screens/verification/DocumentCapture';
import { CreateVerificationInput } from '@/src/shared/dto/verification';
import {
  isVerificationLinkKind,
  VERIFICATION_PRODUCER_KINDS,
  type VerificationKind,
} from '@/src/shared/enums';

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
  const [documentUri, setDocumentUri] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  // QA 2026-11-02: a producer with a request already in review was shown
  // the empty form, filled it in, and got a 409 at Submit. Check first and
  // show the pending state instead. 'unknown' falls through to the form.
  const [pending, setPending] = useState<'checking' | 'pending' | 'unknown'>('checking');
  const toast = useToast();

  useEffect(() => {
    let cancelled = false;
    void listOwnVerifications()
      .then((list) => {
        if (cancelled) return;
        setPending(list.some((v) => v.status === 'PENDING') ? 'pending' : 'unknown');
      })
      .catch(() => {
        if (!cancelled) setPending('unknown');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // PORTFOLIO_URL / REFERENCE genuinely ARE public links — an IMDb page is
  // meant to be seen. Licence and registry scans are not.
  const isLinkKind = kind ? isVerificationLinkKind(kind) : false;

  const onSubmit = async () => {
    if (!kind) {
      toast.showError(t('verifyProducer.errors.kind'), { id: 'verify-kind' });
      return;
    }
    setSubmitting(true);
    try {
      // Document kinds upload first so the request carries an object key.
      // Link kinds have nothing to upload.
      const documentKey =
        !isLinkKind && documentUri
          ? await uploadVerificationDocument(documentUri)
          : undefined;

      const parsed = CreateVerificationInput.safeParse({
        kind,
        documentUrl: isLinkKind ? documentUrl.trim() : undefined,
        documentKey,
        note: note.trim() || undefined,
      });
      if (!parsed.success) {
        toast.showErrors(formatZodIssues(parsed.error.issues, t));
        return;
      }

      await submitVerification(parsed.data);
      toast.showSuccess(
        t('verifyProducer.submitSuccess', {
          defaultValue: 'Verification submitted. We will review it shortly.',
        }),
      );
      safeBack(router, '/(tabs)');
    } catch (err) {
      if (err instanceof VerificationDocTooLargeError) {
        toast.showError(t('verifyIdentity.errors.tooLarge'));
      } else if (
        err instanceof ApiError &&
        err.code === VERIFICATION_ERROR_CODES.PendingExists
      ) {
        setPending('pending');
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

      {pending === 'checking' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      ) : pending === 'pending' ? (
        <View style={{ paddingHorizontal: space[5], paddingTop: space[4] }}>
          <Surface padding={5} radiusKey="lg" variant="outlined">
            <Stack gap={3}>
              <Text variant="h3" tone="primary" weight="600">
                {t('projects.verifyBanner.pendingTitle')}
              </Text>
              <Text variant="body" tone="secondary">
                {t('projects.verifyBanner.pendingBody')}
              </Text>
              <Button
                label={t('common.back')}
                variant="secondary"
                size="md"
                fullWidth
                onPress={() => safeBack(router, '/(tabs)')}
              />
            </Stack>
          </Surface>
        </View>
      ) : (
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
              {/* Producer kinds only. ON-SET Phase 6 added NATIONAL_ID and
                  PASSPORT to the enum; those are talent kinds and the server
                  rejects them here, so they must not be offered. */}
              {VERIFICATION_PRODUCER_KINDS.map((k) => (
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
                {isLinkKind ? (
                  <Input
                    label={t('verifyProducer.urlLabel')}
                    placeholder={t(`verifyProducer.kinds.${kind}.placeholder`)}
                    value={documentUrl}
                    onChangeText={setDocumentUrl}
                    autoCapitalize="none"
                    keyboardType="url"
                    helper={t('verifyProducer.urlHelper')}
                  />
                ) : (
                  // Licence and registry scans are private documents, not
                  // links. Before Phase 6 this screen asked a producer to
                  // paste a URL to a document they hosted themselves —
                  // which meant their licence lived wherever they'd put it,
                  // usually somewhere public.
                  <DocumentCapture
                    label={t('verifyProducer.documentLabel')}
                    hint={t('verifyProducer.documentHint')}
                    uri={documentUri}
                    onPicked={setDocumentUri}
                    disabled={submitting}
                  />
                )}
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
              disabled={
                !kind ||
                (isLinkKind ? documentUrl.trim().length === 0 : !documentUri)
              }
              onPress={onSubmit}
            />

            <Text variant="caption" tone="tertiary" align="center">
              {t('verifyProducer.disclaimer')}
            </Text>
          </Stack>
        </ScrollView>
      </KeyboardAvoidingView>
      )}
      </SafeAreaView>
    </View>
  );
}
