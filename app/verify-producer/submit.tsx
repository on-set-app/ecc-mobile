import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
} from 'react-native';

import {
  Button,
  Input,
  ListGroup,
  ListRow,
  SheetHeader,
  OptionRow,
  Stack,
  Text,
  useToast,
} from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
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
import { VERIFY_PRODUCER_ROUTE, VERIFY_SUBMIT_KIND_PARAM } from '@/src/lib/verification-routes';
import { formatZodIssues } from '@/src/lib/zod-i18n';
import { withProducerRoute } from '@/src/lib/route-guard';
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
// Round 4 (A3): this form sits BEHIND the status page (/verify-producer).
// Start / Resubmit there open it; Resubmit passes `?kind=` to preselect the
// kind that was rejected. On success, or Cancel, it goes back to the status
// page, which re-fetches on focus and shows the new check "In review".
//
// ON-SET 2 (P-13): presented as a modal — Cancel leading in the native
// header; Submit stays the one big button at the end of the form because it
// uploads a document (a consequential, multi-field commit).
// =============================================================================

const NOTE_MAX = 500;

/** The `?kind=` param, when it names a kind a producer may file. */
function producerKindParam(value: string | string[] | undefined): VerificationKind | null {
  const kind = Array.isArray(value) ? value[0] : value;
  return VERIFICATION_PRODUCER_KINDS.find((k) => k === kind) ?? null;
}

function VerifyProducerScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();

  const params = useLocalSearchParams<Record<typeof VERIFY_SUBMIT_KIND_PARAM, string>>();
  const [kind, setKind] = useState<VerificationKind | null>(() =>
    producerKindParam(params[VERIFY_SUBMIT_KIND_PARAM]),
  );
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
      safeBack(router, VERIFY_PRODUCER_ROUTE);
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
      {/* Cancel (not back) — abandons the verification form. */}
      <SheetHeader
        title={t('verifyProducer.headerTitle')}
        leftAction={{ label: t('common.cancel'), onPress: () => safeBack(router, VERIFY_PRODUCER_ROUTE) }}
      />

      {pending === 'checking' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      ) : pending === 'pending' ? (
        // A request in review blocks a second one: say so, nothing to do.
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{ padding: space[4] }}
        >
          <WithPageIllustration kind="production-papers">
            <ListGroup>
              <ListRow
                title={t('projects.verifyBanner.pendingTitle')}
                subtitle={t('projects.verifyBanner.pendingBody')}
              />
            </ListGroup>
          </WithPageIllustration>
        </ScrollView>
      ) : (
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{ paddingHorizontal: space[4], paddingTop: space[4], paddingBottom: space[8] }}
          keyboardShouldPersistTaps="handled"
        >
          <Stack gap={8}>
            {/* The bar names the screen; the content leads with the one
                deciding sentence. */}
            <WithPageIllustration kind="production-papers">
              <Text variant="callout" tone="secondary">
                {t('verifyProducer.subtitle')}
              </Text>
            </WithPageIllustration>

            <Stack gap={2}>
              <Text
                variant="footnote"
                tone="secondary"
                accessibilityRole="header"
                style={{ paddingHorizontal: space[4] }}
              >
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

            <Stack gap={3}>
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

              <Text variant="footnote" tone="secondary" align="center">
                {t('verifyProducer.disclaimer')}
              </Text>
            </Stack>
          </Stack>
        </ScrollView>
      </KeyboardAvoidingView>
      )}
    </View>
  );
}

export default withProducerRoute(VerifyProducerScreen);
