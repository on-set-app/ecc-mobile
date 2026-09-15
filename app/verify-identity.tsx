import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  DrillInIcon,
  OptionRow,
  Stack,
  Surface,
  Tag,
  Text,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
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
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <Stack gap={4} style={{ padding: space[5] }}>
          <Text variant="display">{t('verifyIdentity.title')}</Text>
          <Surface style={{ padding: space[4], gap: space[2] }}>
            <Tag label={t('verifyIdentity.status.pending')} tone="neutral" />
            <Text variant="body" tone="secondary">
              {t('verifyIdentity.pendingBody')}
            </Text>
          </Surface>
          <Button
            label={t('common.back')}
            variant="secondary"
            onPress={() => safeBack(router, '/(tabs)')}
          />
        </Stack>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
      {/* T-35: the screen had no way out at all. Every pressable on it was
          part of the form — including a box labelled "Back" that is the
          ID's reverse side, not navigation — so anyone who opened it from
          the onboarding checklist was stuck with the browser's back button.
          Same chevron + "Back" control as the rest of the app. */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: space[5],
          paddingTop: space[2],
          paddingBottom: space[1],
        }}
      >
        <Pressable
          onPress={() => safeBack(router, '/(tabs)')}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}
        >
          <DrillInIcon direction="back" size={20} tone="secondary" />
          <Text variant="label" tone="secondary">
            {t('common.back')}
          </Text>
        </Pressable>
      </View>
      <ScrollView
        contentContainerStyle={{ padding: space[5], gap: space[5], paddingBottom: space[6] }}
      >
        <Stack gap={2}>
          <Text variant="display">{t('verifyIdentity.title')}</Text>
          <Text variant="body" tone="secondary">
            {t('verifyIdentity.sub')}
          </Text>
        </Stack>

        {existing?.status === 'REJECTED' && existing.rejectionReason ? (
          <Surface style={{ padding: space[4], gap: space[2] }}>
            <Tag label={t('verifyIdentity.status.rejected')} tone="danger" />
            {/* The reason carries real weight: the original document was
                deleted at review, so re-submitting means a fresh capture. */}
            <Text variant="bodySm" tone="secondary">
              {existing.rejectionReason}
            </Text>
          </Surface>
        ) : null}

        <Stack gap={2}>
          <Text variant="label" tone="secondary">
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

        <View
          style={{
            borderRadius: radius.sm,
            backgroundColor: theme.chip,
            padding: space[4],
          }}
        >
          {/* Not marketing copy — this is the retention promise the platform
              actually keeps, implemented by the hourly sweep. */}
          <Text variant="caption" tone="secondary">
            {t('verifyIdentity.privacyNote')}
          </Text>
        </View>

        <Button
          label={t('verifyIdentity.submit')}
          variant="primary"
          size="lg"
          fullWidth
          loading={busy}
          disabled={!frontUri || (needsBack && !backUri)}
          onPress={() => void onSubmit()}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

export default withTalentRoute(VerifyIdentityScreen);
