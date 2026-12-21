import type { TFunction } from 'i18next';
import { useCallback, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import {
  Button,
  ListGroup,
  ListRow,
  Stack,
  Surface,
  Tag,
  Text,
  useConfirmSheet,
  useToast,
  VerifiedMark,
} from '@/src/design/components';
import { StateIllustration } from '@/src/design/illustrations/StateIllustration';
import { applicationStatusTone } from '@/src/design/status-tones';
import { space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { isolate } from '@/src/lib/bidi';
import { conflictDisplay } from '@/src/lib/conflict';
import { formatDayYear } from '@/src/lib/date-format';
import { declineInvitation } from '@/src/lib/invitation-client';
import { ConflictChip } from '@/src/screens/schedule/ConflictChip';
import type { ApplicationView } from '@/src/shared/dto/application';
import type { InvitationView } from '@/src/shared/dto/invitation';

// =============================================================================
// The talent's application and invitation rows, shared by My applications,
// Invitations and the Roles tab's Invited / Applied segments.
//   ApplicationRows — one card of rows: role, "project · when", the status
//                     as one Tag trailing.
//   InvitationCard  — an invite to apply: role, project, who and when, the
//                     producer's note, View role and Decline.
// =============================================================================

const MS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const DAYS_PER_WEEK = 7;
const VERIFIED_MARK_SIZE = 14;

/**
 * Compact relative timestamp, matching the notifications feed treatment.
 * Copy comes from the time.* namespace (CLDR plural forms per locale).
 */
export function formatRelative(iso: string, lang: 'en' | 'ar', t: TFunction): string {
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / MS_PER_MINUTE);
  if (min < 1) return t('time.justNow', { defaultValue: 'Just now' });
  if (min < MINUTES_PER_HOUR) return t('time.minutesAgo', { defaultValue: '{{count}}m ago', count: min });
  const hr = Math.floor(min / MINUTES_PER_HOUR);
  if (hr < HOURS_PER_DAY) return t('time.hoursAgo', { defaultValue: '{{count}}h ago', count: hr });
  const day = Math.floor(hr / HOURS_PER_DAY);
  if (day < DAYS_PER_WEEK) return t('time.daysAgo', { defaultValue: '{{count}}d ago', count: day });
  return formatDayYear(iso, lang);
}

export function ApplicationRows({
  apps,
  lang,
  onOpen,
  header,
}: {
  /** The group's title (In progress, Closed). */
  header?: string;
  apps: readonly ApplicationView[];
  lang: 'en' | 'ar';
  onOpen: (app: ApplicationView) => void;
}) {
  const { t } = useTranslation();
  const rows = apps.filter((app) => app.role !== null);
  if (rows.length === 0) return null;
  return (
    <ListGroup header={header}>
      {rows.map((app) => {
        const role = app.role;
        if (!role) return null;
        const statusLabel = t(`applications.status.${app.status}`, { defaultValue: app.status });
        const subtitle = `${isolate(role.projectTitle)} · ${formatRelative(app.updatedAt, lang, t)}`;
        return (
          <ListRow
            key={app.id}
            title={role.title}
            subtitle={subtitle}
            trailing={<Tag label={statusLabel} tone={applicationStatusTone(app.status)} />}
            chevron
            accessibilityLabel={`${role.title}, ${subtitle}, ${statusLabel}`}
            onPress={() => onOpen(app)}
          />
        );
      })}
    </ListGroup>
  );
}

/** Decline with a confirm sheet; `onDeclined` drops the row on success. */
export function useDeclineInvitation(onDeclined: (invite: InvitationView) => void) {
  const { t } = useTranslation();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  return useCallback(
    (invite: InvitationView) => {
      confirmSheet.show({
        title: t('invitations.declineConfirmTitle'),
        message: t('invitations.declineConfirmBody'),
        cancelLabel: t('common.cancel'),
        actions: [
          {
            label: t('invitations.declineCta'),
            variant: 'destructive',
            onPress: () => {
              void (async () => {
                try {
                  await declineInvitation(invite.id);
                  onDeclined(invite);
                  toast.showSuccess(t('invitations.declineSuccess'));
                } catch (err) {
                  toast.showServerError(
                    apiErrorCopy(err, t, { fallbackKey: 'invitations.errors.declineFailed' }),
                  );
                }
              })();
            },
          },
        ],
      });
    },
    [confirmSheet, onDeclined, t, toast],
  );
}

/**
 * An invite to apply. Accepting is implicit: View role opens the role, where
 * applying resolves the invite on the server; only Decline is asked here.
 */
export function InvitationCard({
  invite,
  lang,
  onViewRole,
  onDecline,
}: {
  invite: InvitationView;
  lang: 'en' | 'ar';
  onViewRole: (roleId: string) => void;
  onDecline: (invite: InvitationView) => void;
}) {
  const { t } = useTranslation();
  const role = invite.role;
  const producer = invite.producer;
  if (!role) return null;

  return (
    <Surface padding={4}>
      <Stack gap={3}>
        <View style={{ gap: 2 }}>
          <Text variant="headline" numberOfLines={2} uiDirection>
            {role.title}
          </Text>
          <Text variant="subhead" tone="secondary" numberOfLines={1} uiDirection>
            {role.projectTitle}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
            <Text variant="footnote" tone="secondary" numberOfLines={1} style={{ flexShrink: 1 }}>
              {producer?.companyName ?? t('invitations.unknownProducer')}
            </Text>
            {/* Verification is a check next to the name, not a tag. */}
            {producer?.verified ? (
              <VerifiedMark label={t('profile.verified')} size={VERIFIED_MARK_SIZE} />
            ) : null}
            <Text variant="footnote" tone="secondary" numberOfLines={1}>
              {`· ${formatRelative(invite.createdAt, lang, t)}`}
            </Text>
          </View>
        </View>

        {invite.note ? (
          <Text variant="callout" tone="secondary" numberOfLines={3}>
            {t('invitations.noteQuote', { note: invite.note })}
          </Text>
        ) : null}

        {/* Whether this collides with something the talent already holds.
            The server sends null since the Calendar went (round 4 set 2):
            the chip then draws nothing. */}
        {conflictDisplay(invite.conflict, { showClear: false }) === 'nothing' ? null : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[1] }}>
            <ConflictChip conflict={invite.conflict} />
          </View>
        )}

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
          <Button
            label={t('invitations.viewRoleCta')}
            variant="tinted"
            size="sm"
            onPress={() => onViewRole(role.id)}
            accessibilityLabel={t('invitations.viewRoleA11y')}
          />
          <Button
            label={t('invitations.declineCta')}
            variant="ghost"
            size="sm"
            onPress={() => onDecline(invite)}
            accessibilityLabel={t('invitations.declineA11y')}
          />
        </View>
      </Stack>
    </Surface>
  );
}

/** A quiet empty or error state: art, a title, a line and one action. No box. */
export function EmptyMessage({
  title,
  body,
  children,
  illustrated = false,
}: {
  title: string;
  body: string;
  children?: ReactNode;
  illustrated?: boolean;
}) {
  return (
    <Stack
      gap={3}
      accessibilityLiveRegion="polite"
      style={{ alignItems: 'center', paddingTop: space[8], paddingHorizontal: space[4] }}
    >
      {illustrated ? <StateIllustration kind="next-scene" /> : null}
      <Text variant="title3" align="center">
        {title}
      </Text>
      <Text variant="callout" tone="secondary" align="center">
        {body}
      </Text>
      {children}
    </Stack>
  );
}
