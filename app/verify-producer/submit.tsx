import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
} from 'react-native';

import {
  Button,
  FieldError,
  FormMessage,
  ListGroup,
  ListRow,
  OptionRow,
  SheetHeader,
  Stack,
  Text,
  useToast,
} from '@/src/design/components';
import { FIELDS_NEED_ATTENTION_KEY } from '@/src/lib/form-errors';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { formatDayYear } from '@/src/lib/date-format';
import { getOwnProducerProfile } from '@/src/lib/producer-client';
import { sentProducerEntityType } from '@/src/lib/producer-verification';
import {
  calendarDate,
  hasPendingFor,
  producerSubmitFailure,
  producerSubmitFields,
  producerSubmitForm,
  producerSubmitSchemaFailure,
  validateProducerSubmission,
  type ProducerSubmitErrors,
  type ProducerSubmitFailure,
  type ProducerSubmitField,
  type ProducerSubmitForm,
} from '@/src/lib/producer-verification-submit';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { parseVerificationChecks } from '@/src/lib/verification-checks';
import {
  listOwnVerifications,
  submitVerification,
  uploadVerificationDocument,
  VERIFICATION_ERROR_CODES,
  VerificationDocTooLargeError,
} from '@/src/lib/verification-client';
import {
  VERIFY_PRODUCER_ROUTE,
  VERIFY_SUBMIT_KIND_PARAM,
  VERIFY_SUBMIT_LEGACY_PARAM,
} from '@/src/lib/verification-routes';
import { ProducerSubmitFields, type ProducerSubmitValues } from '@/src/screens/verification/ProducerSubmitFields';
import { verificationKindTitle } from '@/src/screens/verification/VerificationCheckRow';
import { CreateVerificationInput } from '@/src/shared/dto/verification';
import { isVerificationTalentKind, type VerificationKind } from '@/src/shared/enums';

// =============================================================================
// Producer verification submit screen — one document per request.
// -----------------------------------------------------------------------------
// Round 4 (A3): this form sits BEHIND the status page (/verify-producer). On
// success, or Cancel, it goes back to the status page, which re-fetches on
// focus and shows the new check "In review".
//
// Round 4 set 2: the checklist opens it on one need, `?kind=`:
//   - one kind (TAX_ID, REPRESENTATIVE_ID, …): no picker, the form is that
//     document's;
//   - two kinds (an individual's NATIONAL_ID or PASSPORT): a picker between
//     them;
//   - none (an old link), or `?legacy=1` from the set-1 status page (a server
//     without the verification summary): the set-1 picker over the kinds that
//     server takes, with `?kind=` (Resubmit) only preselecting in it.
// A kind that an account of this entity type can't file is dropped; with
// none left the screen goes back to the status page.
// What each kind asks for, the checks before sending and where a refusal is
// shown are src/lib/producer-verification-submit. Every problem is text
// under its field, or above Submit when it is about the whole request;
// nothing is a toast but the success line.
//
// ON-SET 2 (P-13): presented as a modal — Cancel leading in the native
// header; Submit stays the one big button at the end of the form because it
// uploads a document (a consequential, multi-field commit).
// =============================================================================

const EMPTY_VALUES: ProducerSubmitValues = {
  documentUrl: '',
  frontUri: null,
  backUri: null,
  taxIdNumber: '',
  note: '',
};

/** Which error an edit of a value clears. */
const ERROR_FOR_VALUE: Partial<Record<keyof ProducerSubmitValues, ProducerSubmitField>> = {
  documentUrl: 'url',
  frontUri: 'front',
  backUri: 'back',
  taxIdNumber: 'taxId',
};

/** An upload that failed, and the side it was. */
class SideUploadError extends Error {
  constructor(
    readonly side: 'front' | 'back',
    readonly reason: unknown,
  ) {
    super('upload failed');
  }
}

async function uploadSide(side: 'front' | 'back', uri: string): Promise<string> {
  try {
    return await uploadVerificationDocument(uri);
  } catch (reason) {
    throw new SideUploadError(side, reason);
  }
}

type SubmitForm = Extract<ProducerSubmitForm, { mode: 'form' }>;

type SubmitParams = Partial<Record<typeof VERIFY_SUBMIT_KIND_PARAM | typeof VERIFY_SUBMIT_LEGACY_PARAM, string>>;

/** What is known before the form is drawn. */
type Gate = { status: 'checking' } | { status: 'pending' } | { status: 'form'; form: SubmitForm };

function VerifyProducerScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();
  const params = useLocalSearchParams<SubmitParams>();
  const [route] = useState(() => ({
    kind: params[VERIFY_SUBMIT_KIND_PARAM],
    legacy: params[VERIFY_SUBMIT_LEGACY_PARAM],
  }));
  // QA 2026-11-02: a producer with a request already in review was shown
  // the empty form, filled it in, and got a 409 at Submit. Check first and
  // show the pending state instead. A failed read falls through to the form.
  const [gate, setGate] = useState<Gate>({ status: 'checking' });

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      listOwnVerifications().catch(() => null),
      // Names the entity type the kinds are checked against. Without it (a
      // failed read, or a server from before the field) nothing is dropped.
      getOwnProducerProfile().catch(() => null),
    ]).then(([list, profile]) => {
      if (cancelled) return;
      const form = producerSubmitForm(route, profile ? sentProducerEntityType(profile) : null);
      if (form.mode === 'redirect') {
        safeBack(router, VERIFY_PRODUCER_ROUTE);
        return;
      }
      const waiting = list !== null && hasPendingFor(parseVerificationChecks(list), form.asked);
      setGate(waiting ? { status: 'pending' } : { status: 'form', form });
    });
    return () => {
      cancelled = true;
    };
  }, [route, router]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {/* Cancel (not back) — abandons the verification form. */}
      <SheetHeader
        title={t('verifyProducer.headerTitle')}
        leftAction={{ label: t('common.cancel'), onPress: () => safeBack(router, VERIFY_PRODUCER_ROUTE) }}
      />

      {gate.status === 'checking' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      ) : gate.status === 'pending' ? (
        // A request in review blocks a second one: say so, nothing to do.
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: space[4] }}>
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
        <SubmitFormBody form={gate.form} onPending={() => setGate({ status: 'pending' })} />
      )}
    </View>
  );
}

function SubmitFormBody({ form, onPending }: { form: SubmitForm; onPending: () => void }) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const router = useRouter();
  const toast = useToast();
  const { asked, offered } = form;

  const [kind, setKind] = useState<VerificationKind | null>(form.preselected);
  const [values, setValues] = useState<ProducerSubmitValues>(EMPTY_VALUES);
  const [errors, setErrors] = useState<ProducerSubmitErrors>({});
  /** A problem with the whole request, shown above Submit. */
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onChange = <K extends keyof ProducerSubmitValues>(key: K, value: ProducerSubmitValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    const field = ERROR_FOR_VALUE[key];
    if (field) setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
    setFormError(null);
  };

  const pickKind = (next: VerificationKind) => {
    if (next === kind || submitting) return;
    setKind(next);
    // What was captured was for the other kind (a passport page is not the
    // front of a national ID): start that document clean. The note stays.
    setValues((prev) => ({ ...EMPTY_VALUES, note: prev.note }));
    setErrors({});
    setFormError(null);
  };

  /** Put a failure where it belongs: under its field, or above Submit. */
  const showFailure = (failure: ProducerSubmitFailure) => {
    if ('text' in failure) {
      setFormError(failure.text);
    } else if (failure.field === 'form') {
      setFormError(
        t(failure.key, failure.date ? { date: formatDayYear(calendarDate(failure.date), lang) } : undefined),
      );
    } else {
      setErrors({ [failure.field]: failure.key });
    }
  };

  const onSubmit = async () => {
    if (submitting) return;
    const found = validateProducerSubmission({ kind, ...values });
    setErrors(found);
    setFormError(null);
    const problems = Object.keys(found).length;
    if (problems > 0) {
      // Round 4 (F): the errors are under their fields; say how many.
      AccessibilityInfo.announceForAccessibility(t(FIELDS_NEED_ATTENTION_KEY, { count: problems }));
    }
    if (!kind || problems > 0) return;

    const fields = producerSubmitFields(kind);
    setSubmitting(true);
    try {
      // Document kinds upload first so the request carries object keys. One
      // upload per side; link kinds have nothing to upload.
      const documentKey = !fields.link && values.frontUri ? await uploadSide('front', values.frontUri) : undefined;
      const backKey = fields.twoSided && values.backUri ? await uploadSide('back', values.backUri) : undefined;

      const parsed = CreateVerificationInput.safeParse({
        kind,
        documentUrl: fields.link ? values.documentUrl.trim() : undefined,
        documentKey,
        backKey,
        taxIdNumber: fields.taxId ? values.taxIdNumber : undefined,
        note: values.note.trim() || undefined,
      });
      if (!parsed.success) {
        // The checks above cover every field; this is the schema the server
        // applies too, pointed at the field it names.
        showFailure(producerSubmitSchemaFailure(parsed.error.issues));
        return;
      }

      await submitVerification(parsed.data);
      toast.showSuccess(t('verifyProducer.submitSuccess'));
      safeBack(router, VERIFY_PRODUCER_ROUTE);
    } catch (err) {
      if (err instanceof SideUploadError) {
        const key =
          err.reason instanceof VerificationDocTooLargeError
            ? 'verifyIdentity.errors.tooLarge'
            : 'verifyIdentity.errors.upload';
        setErrors({ [err.side]: key });
      } else if (err instanceof ApiError && err.code === VERIFICATION_ERROR_CODES.PendingExists) {
        onPending();
      } else {
        showFailure(producerSubmitFailure(err instanceof ApiError ? err : null));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const kindCopy = (k: VerificationKind, part: 'title' | 'subtitle') =>
    part === 'title'
      ? verificationKindTitle(t, k)
      : t(`${isVerificationTalentKind(k) ? 'verifyIdentity' : 'verifyProducer'}.kinds.${k}.subtitle`);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingHorizontal: space[4], paddingTop: space[4], paddingBottom: space[8] }}
        keyboardShouldPersistTaps="handled"
      >
        <Stack gap={8}>
          {/* The bar names the screen; the content leads with the one
              document asked for, or the one deciding sentence. */}
          <WithPageIllustration kind="production-papers">
            {asked.length === 1 ? (
              <Stack gap={1}>
                <Text variant="title3" accessibilityRole="header">
                  {kindCopy(asked[0], 'title')}
                </Text>
                <Text variant="callout" tone="secondary">
                  {kindCopy(asked[0], 'subtitle')}
                </Text>
              </Stack>
            ) : (
              <Text variant="callout" tone="secondary">
                {t(asked.length > 1 ? 'verifyProducer.requirements.IDENTITY.subtitle' : 'verifyProducer.subtitle')}
              </Text>
            )}
          </WithPageIllustration>

          {offered.length > 1 ? (
            <Stack gap={2}>
              <Text
                variant="footnote"
                tone="secondary"
                accessibilityRole="header"
                style={{ paddingHorizontal: space[4] }}
              >
                {t(asked.length > 1 ? 'verifyIdentity.kindLabel' : 'verifyProducer.kindLabel')}
              </Text>
              {offered.map((k) => (
                <OptionRow
                  key={k}
                  title={kindCopy(k, 'title')}
                  subtitle={kindCopy(k, 'subtitle')}
                  selected={kind === k}
                  onPress={() => pickKind(k)}
                />
              ))}
              {errors.kind ? (
                <View style={{ paddingHorizontal: space[4] }}>
                  <FieldError message={t(errors.kind)} />
                </View>
              ) : null}
            </Stack>
          ) : null}

          {kind ? (
            <ProducerSubmitFields
              kind={kind}
              values={values}
              errors={errors}
              disabled={submitting}
              onChange={onChange}
            />
          ) : null}

          <Stack gap={3}>
            <FormMessage message={formError} />
            {/* Always tappable: a tap with something missing says what, under its field. */}
            <Button
              label={t('verifyProducer.submit')}
              variant="primary"
              size="lg"
              fullWidth
              loading={submitting}
              onPress={() => void onSubmit()}
            />
            <Text variant="footnote" tone="secondary" align="center">
              {t('verifyProducer.disclaimer')}
            </Text>
          </Stack>
        </Stack>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export default withProducerRoute(VerifyProducerScreen);
