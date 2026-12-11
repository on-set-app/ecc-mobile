import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, ListGroup, ListRow, NativeHeader, Stack, Text } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { verificationStateMeta } from '@/src/design/verification-state';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { formatDayYear } from '@/src/lib/date-format';
import { getOwnProducerProfile } from '@/src/lib/producer-client';
import {
  parseVerificationChecks,
  verificationPage,
  type VerificationAudience,
  type VerificationCheckRow,
  type VerificationPageAction,
} from '@/src/lib/verification-checks';
import { listOwnVerifications } from '@/src/lib/verification-client';
import {
  VERIFY_IDENTITY_START_ROUTE,
  VERIFY_PRODUCER_SUBMIT_ROUTE,
  VERIFY_SUBMIT_KIND_PARAM,
} from '@/src/lib/verification-routes';
import { isVerificationTalentKind } from '@/src/shared/enums';

import { VerificationStateIcon } from './VerificationStateIcon';

// =============================================================================
// Verification status page — /verify-producer and /verify-identity (A3).
// -----------------------------------------------------------------------------
// Status first: the user's checks from GET /v1/verifications/me, newest on
// top, each with its kind, its state in words + an icon, the date it was
// sent, the date it was decided and — when rejected — the reviewer's reason.
// One action under the list (Start / Resubmit / …) opens the form, which
// lives one route down. Approved and rejected notices (push tap and bell row)
// land here, so the answer is on screen before any form is.
//
// The model — which rows, which action — is src/lib/verification-checks.
// =============================================================================

const ARTWORK = { producer: 'production-papers', talent: 'crew-pass' } as const;

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; rows: VerificationCheckRow[]; verified: boolean };

/**
 * The producer profile's own `verified` flag — what the Me row reads, so the
 * two agree when a verified account has no check on record. Best-effort: a
 * failed read falls back to what the checks say.
 */
async function readVerifiedFlag(audience: VerificationAudience): Promise<boolean> {
  if (audience !== 'producer') return false;
  try {
    return (await getOwnProducerProfile()).verified;
  } catch {
    return false;
  }
}

export function VerificationStatusScreen({ audience }: { audience: VerificationAudience }) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const hasLoadedRef = useRef(false);

  const reload = useCallback(async () => {
    try {
      const [checks, verified] = await Promise.all([
        listOwnVerifications(),
        readVerifiedFlag(audience),
      ]);
      hasLoadedRef.current = true;
      setLoad({ status: 'ready', rows: parseVerificationChecks(checks), verified });
    } catch (err) {
      // A failed refresh keeps the list that is already on screen.
      if (!hasLoadedRef.current) {
        setLoad({
          status: 'error',
          message: apiErrorCopy(err, t, { fallbackKey: 'verification.status.loadError' }),
        });
      }
    }
  }, [audience, t]);

  // Refetch on every focus: coming back from the form shows the new check.
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  };

  const onAction = (action: VerificationPageAction) => {
    if (audience === 'talent') {
      router.push(VERIFY_IDENTITY_START_ROUTE as never);
      return;
    }
    // Resubmitting a known producer kind opens the form on that kind.
    const kind = action.type === 'resubmit' ? action.kind : null;
    router.push(
      (kind && !isVerificationTalentKind(kind)
        ? { pathname: VERIFY_PRODUCER_SUBMIT_ROUTE, params: { [VERIFY_SUBMIT_KIND_PARAM]: kind } }
        : VERIFY_PRODUCER_SUBMIT_ROUTE) as never,
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <NativeHeader title={t('verification.status.title')} />
      {load.status === 'loading' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      ) : load.status === 'error' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[4] }}>
          <Stack gap={4} style={{ alignItems: 'center' }}>
            <Text variant="callout" tone="secondary" align="center">
              {load.message}
            </Text>
            <Button
              label={t('common.retry')}
              variant="secondary"
              size="md"
              onPress={() => {
                setLoad({ status: 'loading' });
                void reload();
              }}
            />
          </Stack>
        </View>
      ) : (
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{
            paddingHorizontal: space[4],
            paddingTop: space[4],
            paddingBottom: insets.bottom + space[8],
            gap: space[6],
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void onRefresh()}
              tintColor={theme.text.secondary}
              colors={[theme.text.secondary]}
            />
          }
        >
          <StatusBody
            audience={audience}
            rows={load.rows}
            verified={load.verified}
            lang={lang}
            onAction={onAction}
          />
        </ScrollView>
      )}
    </View>
  );
}

function StatusBody({
  audience,
  rows,
  verified,
  lang,
  onAction,
}: {
  audience: VerificationAudience;
  rows: VerificationCheckRow[];
  verified: boolean;
  lang: 'en' | 'ar';
  onAction: (action: VerificationPageAction) => void;
}) {
  const { t } = useTranslation();
  const page = verificationPage(rows, audience, { verified });
  const action = page.action;
  const actionButton = action ? (
    <Button
      label={t(`verification.status.actions.${action.type}`)}
      variant="primary"
      size="lg"
      fullWidth
      onPress={() => onAction(action)}
    />
  ) : null;

  if (page.empty) {
    return (
      <>
        <WithPageIllustration kind={ARTWORK[audience]}>
          <Stack gap={2}>
            <Text variant="title3" accessibilityRole="header">
              {t('verification.status.empty.title')}
            </Text>
            <Text variant="callout" tone="secondary">
              {t(`verification.status.empty.${audience}`)}
            </Text>
          </Stack>
        </WithPageIllustration>
        {actionButton}
      </>
    );
  }

  // Verified with no check on record: the approval itself is the one row.
  if (page.approvedWithoutChecks) {
    const approved = t(verificationStateMeta('approved').labelKey);
    return (
      <>
        <WithPageIllustration kind={ARTWORK[audience]}>
          <Text variant="title3" accessibilityRole="header">
            {approved}
          </Text>
        </WithPageIllustration>
        <ListGroup>
          <ListRow
            title={t('verification.status.title')}
            subtitle={approved}
            leading={<VerificationStateIcon state="approved" />}
          />
        </ListGroup>
        {actionButton}
      </>
    );
  }

  const inReview = page.rows.some((row) => row.state === 'inReview');
  return (
    <>
      <WithPageIllustration kind={ARTWORK[audience]}>
        <Text variant="callout" tone="secondary">
          {t('verification.status.intro')}
        </Text>
      </WithPageIllustration>
      <ListGroup footer={inReview ? t('verification.status.inReviewNote') : undefined}>
        {page.rows.map((row) => (
          <CheckRow key={row.id} row={row} lang={lang} />
        ))}
      </ListGroup>
      {actionButton}
    </>
  );
}

/** One check: icon + kind, then state in words, dates and the rejection reason. */
function CheckRow({ row, lang }: { row: VerificationCheckRow; lang: 'en' | 'ar' }) {
  const { t } = useTranslation();
  const title =
    row.kind === null
      ? t('verification.status.kindGeneric')
      : t(`${isVerificationTalentKind(row.kind) ? 'verifyIdentity' : 'verifyProducer'}.kinds.${row.kind}.title`);
  const facts = [
    t(verificationStateMeta(row.state).labelKey),
    row.submittedAt
      ? t('verification.status.submittedOn', { date: formatDayYear(row.submittedAt, lang) })
      : null,
    row.decidedAt ? t('verification.status.reviewedOn', { date: formatDayYear(row.decidedAt, lang) }) : null,
  ].filter((fact): fact is string => fact !== null);
  const lines = [
    facts.join(' · '),
    row.rejectionReason ? t('verification.status.reason', { reason: row.rejectionReason }) : null,
  ].filter((line): line is string => line !== null);

  return (
    <ListRow
      title={title}
      subtitle={lines.join('\n')}
      leading={<VerificationStateIcon state={row.state} />}
      accessibilityLabel={[title, ...facts, ...lines.slice(1)].join(', ')}
    />
  );
}
