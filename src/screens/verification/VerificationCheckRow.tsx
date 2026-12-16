import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { ListRow } from '@/src/design/components';
import { verificationStateMeta } from '@/src/design/verification-state';
import { formatDayYear } from '@/src/lib/date-format';
import type { VerificationCheckRow as CheckRowModel } from '@/src/lib/verification-checks';
import { isVerificationTalentKind, type VerificationKind } from '@/src/shared/enums';

import { VerificationStateIcon } from './VerificationStateIcon';

/** A kind's name. Identity kinds are named once, under `verifyIdentity`. */
export function verificationKindTitle(t: TFunction, kind: VerificationKind | null): string {
  if (kind === null) return t('verification.status.kindGeneric');
  return t(`${isVerificationTalentKind(kind) ? 'verifyIdentity' : 'verifyProducer'}.kinds.${kind}.title`);
}

/** State in words, then the dates the check was sent and decided. */
export function verificationCheckFacts(t: TFunction, row: CheckRowModel, lang: 'en' | 'ar'): string[] {
  return [
    t(verificationStateMeta(row.state).labelKey),
    row.submittedAt
      ? t('verification.status.submittedOn', { date: formatDayYear(row.submittedAt, lang) })
      : null,
    row.decidedAt ? t('verification.status.reviewedOn', { date: formatDayYear(row.decidedAt, lang) }) : null,
  ].filter((fact): fact is string => fact !== null);
}

/** One check: icon + kind, then state in words, dates and the rejection reason. */
export function VerificationCheckRow({ row, lang }: { row: CheckRowModel; lang: 'en' | 'ar' }) {
  const { t } = useTranslation();
  const title = verificationKindTitle(t, row.kind);
  const facts = verificationCheckFacts(t, row, lang);
  const lines = [
    facts.join(' · '),
    row.rejectionReason ? t('verification.status.reason', { reason: row.rejectionReason }) : null,
  ].filter((line): line is string => line !== null);

  return (
    <ListRow
      title={title}
      subtitle={lines.join('\n')}
      leading={<VerificationStateIcon state={row.state} playOnSuccess />}
      accessibilityLabel={[title, ...facts, ...lines.slice(1)].join(', ')}
    />
  );
}
