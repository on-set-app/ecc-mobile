import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ListGroup, ListRow, Stack, Text } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { space } from '@/src/design/tokens';
import { verificationStateMeta } from '@/src/design/verification-state';
import { formatDayYear } from '@/src/lib/date-format';
import {
  IDENTITY_REQUIREMENT_ID,
  type ChecklistItem,
  type ProducerChecklist as ProducerChecklistModel,
} from '@/src/lib/producer-verification';

import {
  VerificationCheckRow,
  verificationCheckFacts,
  verificationKindTitle,
} from './VerificationCheckRow';
import { VerificationStateIcon } from './VerificationStateIcon';

// =============================================================================
// Producer checklist — the body of /verify-producer on a server with the
// verification summary (round 4 set 2).
// -----------------------------------------------------------------------------
// The account's state in words with its icon (Approved carries its end
// date), one sentence on what that means, the renewal prompt in the last 30
// days, then the documents for this kind of account: required, optional, and
// each with its own state and its one action (Add / Resubmit / Renew). A row
// is tappable only when it has an action; the action is named in words at
// its trailing edge, and read out with the row.
//
// The model — which rows, which action — is src/lib/producer-verification.
// =============================================================================

interface Props {
  checklist: ProducerChecklistModel;
  lang: 'en' | 'ar';
  onAction: (item: ChecklistItem) => void;
  /**
   * The individual's ID goes through Didit: while it is in review the row
   * reopens that flow ("Continue check"), which asks the provider for the
   * verdict and resumes a capture that was never finished — as for a talent.
   */
  identityResumable: boolean;
}

export function ProducerChecklist({ checklist, lang, onAction, identityResumable }: Props) {
  const { t } = useTranslation();
  const { state, expiresAt, renewal } = checklist;
  const expiry = expiresAt ? formatDayYear(expiresAt, lang) : null;
  const headline =
    state === 'approved' && expiry
      ? t('verification.status.approvedUntil', { date: expiry })
      : t(verificationStateMeta(state).labelKey);
  const meaning =
    state === 'expired' && expiry
      ? t('verification.status.summary.expiredOn', { date: expiry })
      : t(`verification.status.summary.${state}`);

  // Expired: every approved document offers Renew, optional ones too. Say
  // that the required one is enough.
  const optionalNote =
    state === 'expired' && checklist.optional.some((item) => item.action?.type === 'renew')
      ? t('verification.status.optionalRenewNote')
      : undefined;

  const section = (key: string, items: ChecklistItem[], footer?: string) =>
    items.length > 0 ? (
      <ListGroup header={t(`verification.status.sections.${key}`)} footer={footer}>
        {items.map((item) => (
          <ItemRow
            key={item.id}
            item={item}
            lang={lang}
            onAction={onAction}
            resumable={identityResumable && item.id === IDENTITY_REQUIREMENT_ID && item.state === 'inReview'}
          />
        ))}
      </ListGroup>
    ) : null;

  return (
    <>
      <WithPageIllustration kind="production-papers">
        <Stack gap={2}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
            <VerificationStateIcon state={state} playOnSuccess />
            <Text variant="title3" accessibilityRole="header" style={{ flexShrink: 1 }}>
              {headline}
            </Text>
          </View>
          <Text variant="callout" tone="secondary">
            {meaning}
          </Text>
        </Stack>
      </WithPageIllustration>

      {renewal === 'due' && expiry ? (
        <Stack gap={1}>
          <Text variant="headline" accessibilityRole="header">
            {t('verification.status.renewal.title')}
          </Text>
          <Text variant="subhead" tone="secondary">
            {t('verification.status.renewal.body', { date: expiry })}
          </Text>
        </Stack>
      ) : null}
      {/* Renewals sent and waiting: nothing to prompt for. */}
      {renewal === 'inReview' ? (
        <Text variant="subhead" tone="secondary">
          {t('verification.status.inReviewNote')}
        </Text>
      ) : null}

      {section('required', checklist.required)}
      {section('optional', checklist.optional, optionalNote)}

      {checklist.updateNeeded ? (
        <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }}>
          {t('verification.status.updateNeeded')}
        </Text>
      ) : null}
      {/* The server still asks for something this account can't file, and nothing here can move it on. */}
      {checklist.contactSupport ? (
        <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }}>
          {t('verification.status.contactSupport')}
        </Text>
      ) : null}

      {checklist.earlier.length > 0 ? (
        <ListGroup header={t('verification.status.sections.earlier')}>
          {checklist.earlier.map((row) => (
            <VerificationCheckRow key={row.id} row={row} lang={lang} />
          ))}
        </ListGroup>
      ) : null}
    </>
  );
}

/** One document: its name, its state (or what it is, before it is sent), its action. */
function ItemRow({
  item,
  lang,
  onAction,
  resumable,
}: {
  item: ChecklistItem;
  lang: 'en' | 'ar';
  onAction: (item: ChecklistItem) => void;
  resumable: boolean;
}) {
  const { t } = useTranslation();
  const isIdentity = item.id === IDENTITY_REQUIREMENT_ID;
  // The individual's ID is named by what was sent once something was.
  const title =
    isIdentity && !item.row?.kind
      ? t('verifyProducer.requirements.IDENTITY.title')
      : verificationKindTitle(t, item.row?.kind ?? item.kinds[0]);
  const stateLabel = t(verificationStateMeta(item.state).labelKey);
  const facts = item.row
    ? // The row's own dates, under the state this page gives it (an approved
      // document of an expired account reads "Expired").
      [stateLabel, ...verificationCheckFacts(t, item.row, lang).slice(1)]
    : [stateLabel];
  const about = isIdentity
    ? t('verifyProducer.requirements.IDENTITY.subtitle')
    : t(`verifyProducer.kinds.${item.kinds[0]}.subtitle`, { defaultValue: '' });
  const lines = [
    facts.join(' · '),
    item.state === 'notSubmitted' && about ? about : null,
    item.row?.rejectionReason ? t('verification.status.reason', { reason: item.row.rejectionReason }) : null,
    item.hint === 'nationalIdOnRenewal' ? t('verifyProducer.requirements.IDENTITY.passportRenewHint') : null,
  ].filter((line): line is string => line !== null);
  const actionLabel = item.action
    ? t(`verification.status.actions.${item.action.type}`)
    : resumable
      ? t('verification.status.actions.continue')
      : undefined;

  return (
    <ListRow
      title={title}
      subtitle={lines.join('\n')}
      leading={<VerificationStateIcon state={item.state} playOnSuccess />}
      value={actionLabel}
      onPress={item.action || resumable ? () => onAction(item) : undefined}
      accessibilityLabel={[title, ...lines, actionLabel].filter(Boolean).join(', ')}
    />
  );
}
