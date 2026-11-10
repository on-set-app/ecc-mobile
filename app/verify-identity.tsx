import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Button,
  ListGroup,
  ListRow,
  NativeHeader,
  OptionRow,
  Stack,
  Text,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { withTalentRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import {
  listOwnVerifications,
  submitVerification,
  uploadVerificationDocument,
  VerificationDocTooLargeError,
} from '@/src/lib/verification-client';
import { DocumentCapture } from '@/src/screens/verification/DocumentCapture';
import type { VerificationView } from '@/src/shared/dto/verification';
import {
  isVerificationTwoSidedKind,
  VERIFICATION_TALENT_KINDS,
  type VerificationKind,
} from '@/src/shared/enums';

// =============================================================================
// Talent identity verification (ON-SET Phase 6).
// -----------------------------------------------------------------------------
// Pick a document type, capture it, submit. A human reviews it, and the
// image is destroyed once they record a verdict — the copy says so plainly,
// because "we'll delete it" is the reason a talent agrees to hand over a
// national ID at all.
//
// ON-SET 2 (P-11): native header titled "Verify your ID"; the retention
// promise is one footnote under the submit button, at the moment of
// decision, not a grey box.
//
// Face matching is NOT here. That needs a vendor and is a fast-follow; the
// wizard checklist still shows it as "soon" rather than pretending
// otherwise.
// =============================================================================

type Stage = 'idle' | 'uploading' | 'submitting';

function VerifyIdentityScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();

  const [kind, setKind] = useState<VerificationKind>('NATIONAL_ID');
  const [frontUri, setFrontUri] = useState<string | null>(null);
  const [backUri, setBackUri] = useState<string | null>(null);
  const [stage, setStage] = useState<Stage>('idle');
  const [existing, setExisting] = useState<VerificationView | null>(null);

  const needsBack = isVerificationTwoSidedKind(kind);
  const busy = stage !== 'idle';

  // A pending request blocks a second one server-side, so read it first and
  // render the waiting state rather than letting the user hit a 409.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void (async () => {
        try {
          const rows = await listOwnVerifications();
          const identity = rows.find((r) =>
            (VERIFICATION_TALENT_KINDS as readonly string[]).includes(r.kind),
          );
          if (!cancelled) setExisting(identity ?? null);
        } catch {
          // A failed read must not block a first-time submission.
        }
      })();
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const onSubmit = async () => {
    if (busy || !frontUri || (needsBack && !backUri)) return;

    setStage('uploading');
    try {
      // Sequential, not parallel: two large uploads over a phone connection
      // compete for the same bandwidth, and a failure on the second is
      // clearer to report when the first has definitely finished.
      const documentKey = await uploadVerificationDocument(frontUri);
      const backKey = needsBack && backUri
        ? await uploadVerificationDocument(backUri)
        : undefined;

      setStage('submitting');
      await submitVerification({ kind, documentKey, backKey });

      toast.showSuccess(t('verifyIdentity.submitted'));
      safeBack(router, '/(tabs)');
    } catch (err) {
      if (err instanceof VerificationDocTooLargeError) {
        toast.showError(t('verifyIdentity.errors.tooLarge'));
      } else if (err instanceof ApiError) {
        toast.showServerError(err.message);
      } else {
        toast.showError(t('verifyIdentity.errors.upload'));
      }
    } finally {
      setStage('idle');
    }
  };

  if (existing?.status === 'PENDING') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <NativeHeader title={t('verifyIdentity.title')} />
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{ padding: space[4] }}
        >
          <ListGroup>
            <ListRow
              title={t('verifyIdentity.status.pending')}
              subtitle={t('verifyIdentity.pendingBody')}
            />
          </ListGroup>
        </ScrollView>
      </View>
    );
  }

  const missingSide = !frontUri || (needsBack && !backUri);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {/* T-35: the screen had no way out. The native header's Back is it. */}
      <NativeHeader title={t('verifyIdentity.title')} gestureEnabled={!busy} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[4],
          paddingBottom: insets.bottom + space[8],
          gap: space[8],
        }}
      >
        <Text variant="callout" tone="secondary">
          {t('verifyIdentity.sub')}
        </Text>

        {existing?.status === 'REJECTED' && existing.rejectionReason ? (
          // The reason carries real weight: the original document was
          // deleted at review, so re-submitting means a fresh capture.
          <ListGroup>
            <ListRow
              title={t('verifyIdentity.status.rejected')}
              subtitle={existing.rejectionReason}
              tone="danger"
            />
          </ListGroup>
        ) : null}

        <Stack gap={2}>
          <Text
            variant="footnote"
            tone="secondary"
            accessibilityRole="header"
            style={{ paddingHorizontal: space[4] }}
          >
            {t('verifyIdentity.kindLabel')}
          </Text>
          {VERIFICATION_TALENT_KINDS.map((k) => (
            <OptionRow
              key={k}
              title={t(`verifyIdentity.kinds.${k}.title`)}
              subtitle={t(`verifyIdentity.kinds.${k}.subtitle`)}
              selected={kind === k}
              onPress={() => {
                setKind(k);
                // The back side belongs to the previous document type; a
                // passport has no reverse, so keeping it would submit a
                // stray image.
                setBackUri(null);
              }}
            />
          ))}
        </Stack>

        <DocumentCapture
          label={t('verifyIdentity.front')}
          hint={t('verifyIdentity.frontHint')}
          uri={frontUri}
          onPicked={setFrontUri}
          disabled={busy}
        />

        {needsBack ? (
          <DocumentCapture
            label={t('verifyIdentity.back')}
            uri={backUri}
            onPicked={setBackUri}
            disabled={busy}
          />
        ) : null}

        <Stack gap={3}>
          <Button
            label={t('verifyIdentity.submit')}
            variant="primary"
            size="lg"
            fullWidth
            loading={busy}
            disabled={missingSide}
            onPress={() => void onSubmit()}
          />
          {/* A disabled button says why (QA 2026-11-02). */}
          {missingSide ? (
            <Text variant="footnote" tone="secondary" align="center">
              {!frontUri ? t('verifyIdentity.needFront') : t('verifyIdentity.needBack')}
            </Text>
          ) : null}
          {/* The retention promise the hourly sweep actually keeps, once,
              under the action it explains. */}
          <Text variant="footnote" tone="secondary">
            {t('verifyIdentity.privacyNote')}
          </Text>
        </Stack>
      </ScrollView>
    </View>
  );
}

export default withTalentRoute(VerifyIdentityScreen);
