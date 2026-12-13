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
import { isNativeVerificationAvailable } from '@/src/lib/identity-verification';
import { getOwnProducerProfile } from '@/src/lib/producer-client';
import {
  IDENTITY_REQUIREMENT_ID,
  producerChecklist,
  producerEntityType,
  producerIdMethodOf,
  type ChecklistItem,
  type ProducerChecklist as ProducerChecklistModel,
} from '@/src/lib/producer-verification';
import { submitKindsParam } from '@/src/lib/producer-verification-submit';
import {
  parseVerificationChecks,
  verificationPage,
  type VerificationAudience,
  type VerificationCheckRow as CheckRowModel,
  type VerificationPageAction,
} from '@/src/lib/verification-checks';
import {
  getIdentityVerificationConfig,
  listOwnVerifications,
  loadProducerVerificationSummary,
} from '@/src/lib/verification-client';
import {
  VERIFY_IDENTITY_ACTION_PARAM,
  VERIFY_IDENTITY_START_ROUTE,
  VERIFY_PRODUCER_IDENTITY_ROUTE,
  VERIFY_PRODUCER_SUBMIT_ROUTE,
  VERIFY_SUBMIT_KIND_PARAM,
  VERIFY_SUBMIT_LEGACY_PARAM,
  VERIFY_SUBMIT_LEGACY_VALUE,
} from '@/src/lib/verification-routes';
import { ProducerIdMethods, isVerificationTalentKind, type ProducerIdMethod } from '@/src/shared/enums';

import { ProducerChecklist } from './ProducerChecklist';
import { VerificationCheckRow } from './VerificationCheckRow';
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
//
// Round 4 set 2: a producer on a server with the verification summary gets
// the CHECKLIST instead (./ProducerChecklist): the account's state, and the
// documents its entity type is verified with, each with its own action. A
// server without the summary route (404) keeps the list above, unchanged.
// =============================================================================

const ARTWORK = { producer: 'production-papers', talent: 'crew-pass' } as const;

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      rows: CheckRowModel[];
      verified: boolean;
      /** Producer on a server with the summary; null = the set-1 list. */
      checklist: ProducerChecklistModel | null;
      idMethod: ProducerIdMethod;
    };

type Ready = Extract<Load, { status: 'ready' }>;

/** The talent page, and the producer page on a server without the summary. */
async function loadChecks(audience: VerificationAudience): Promise<Ready> {
  if (audience !== 'producer') {
    const rows = parseVerificationChecks(await listOwnVerifications());
    return { status: 'ready', rows, verified: false, checklist: null, idMethod: ProducerIdMethods.UPLOAD };
  }
  // The profile's `verified` flag is what the Me row reads, so the two agree
  // when a verified account has no check on record. Best-effort on a server
  // without the summary; with it, the profile also names the entity type the
  // checklist is built for, so a failed read is a failed page.
  const [checks, summary, profile, config] = await Promise.all([
    listOwnVerifications(),
    loadProducerVerificationSummary(),
    getOwnProducerProfile().catch(() => null),
    // Only decides Didit or upload for an individual's ID: absent = upload.
    getIdentityVerificationConfig().catch(() => null),
  ]);
  const rows = parseVerificationChecks(checks);
  if (summary && !profile) throw new Error('producer profile unavailable');
  return {
    status: 'ready',
    rows,
    verified: profile?.verified === true,
    checklist:
      summary && profile
        ? producerChecklist({ entityType: producerEntityType(profile), summary, rows, now: new Date() })
        : null,
    idMethod: producerIdMethodOf(config, { nativeAvailable: isNativeVerificationAvailable() }),
  };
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
      const ready = await loadChecks(audience);
      hasLoadedRef.current = true;
      setLoad(ready);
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
    // The set-1 form: its own picker, with the rejected kind preselected.
    const kind = action.type === 'resubmit' ? action.kind : null;
    router.push({
      pathname: VERIFY_PRODUCER_SUBMIT_ROUTE,
      params: {
        [VERIFY_SUBMIT_LEGACY_PARAM]: VERIFY_SUBMIT_LEGACY_VALUE,
        ...(kind && !isVerificationTalentKind(kind) ? { [VERIFY_SUBMIT_KIND_PARAM]: kind } : {}),
      },
    } as never);
  };

  /** Checklist: open the form on that document, or Didit for an individual's ID. */
  const onItemAction = (item: ChecklistItem, idMethod: ProducerIdMethod) => {
    // Didit owns the individual's ID, whether it is to start or to resume.
    // The action goes with it: a renewal may start over an approved identity.
    if (item.id === IDENTITY_REQUIREMENT_ID && idMethod === ProducerIdMethods.DIDIT) {
      router.push(
        (item.action
          ? {
              pathname: VERIFY_PRODUCER_IDENTITY_ROUTE,
              params: { [VERIFY_IDENTITY_ACTION_PARAM]: item.action.type },
            }
          : VERIFY_PRODUCER_IDENTITY_ROUTE) as never,
      );
      return;
    }
    if (!item.action) return;
    router.push({
      pathname: VERIFY_PRODUCER_SUBMIT_ROUTE,
      params: { [VERIFY_SUBMIT_KIND_PARAM]: submitKindsParam(item.action.kinds) },
    } as never);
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
          {load.checklist ? (
            <ProducerChecklist
              checklist={load.checklist}
              lang={lang}
              onAction={(item) => onItemAction(item, load.idMethod)}
              identityResumable={load.idMethod === ProducerIdMethods.DIDIT}
            />
          ) : (
            <StatusBody
              audience={audience}
              rows={load.rows}
              verified={load.verified}
              lang={lang}
              onAction={onAction}
            />
          )}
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
  rows: CheckRowModel[];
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
          <VerificationCheckRow key={row.id} row={row} lang={lang} />
        ))}
      </ListGroup>
      {actionButton}
    </>
  );
}
