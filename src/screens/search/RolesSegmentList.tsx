import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import { Button } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { listOwnApplications } from '@/src/lib/application-client';
import { listMyInvitations } from '@/src/lib/invitation-client';
import { matchesQuery } from '@/src/lib/role-tile';
import { rememberApplications } from '@/src/screens/my-application/application-cache';
import {
  ApplicationRows,
  EmptyMessage,
  InvitationCard,
  useDeclineInvitation,
} from '@/src/screens/my-application/rows';
import type { ApplicationView } from '@/src/shared/dto/application';
import type { InvitationView } from '@/src/shared/dto/invitation';
import { InvitationStatuses } from '@/src/shared/enums';

// =============================================================================
// The Roles tab's Invited and Applied segments: the roles a producer invited
// the talent to (pending invitations) and the roles they applied to (their
// newest applications), narrowed by the search text. The whole lists are
// Invitations and My applications, linked above the segments.
// =============================================================================

/** One page: the segment is a glance; the full list is one tap away. */
const PAGE_SIZE = 50;

export type RolesSegmentKind = 'invited' | 'applied';

type Load<T> =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: T[] };

export function RolesSegmentList({
  kind,
  query,
  lang,
}: {
  kind: RolesSegmentKind;
  query: string;
  lang: 'en' | 'ar';
}) {
  return kind === 'invited' ? (
    <InvitedList query={query} lang={lang} />
  ) : (
    <AppliedList query={query} lang={lang} />
  );
}

function useSegmentLoad<T>(read: () => Promise<T[]>) {
  const { t } = useTranslation();
  const [load, setLoad] = useState<Load<T>>({ status: 'loading' });
  const refresh = useCallback(async () => {
    try {
      setLoad({ status: 'ready', items: await read() });
    } catch (err) {
      setLoad((prev) =>
        prev.status === 'ready'
          ? prev
          : { status: 'error', message: apiErrorCopy(err, t, { fallbackKey: 'applications.errors.load' }) },
      );
    }
  }, [read, t]);
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );
  return { load, setLoad, refresh };
}

function readInvitations(): Promise<InvitationView[]> {
  return listMyInvitations({ limit: PAGE_SIZE }).then((r) =>
    r.items.filter((invite) => invite.status === InvitationStatuses.Pending),
  );
}

function readApplications(): Promise<ApplicationView[]> {
  return listOwnApplications({ limit: PAGE_SIZE }).then((r) => r.items);
}

function InvitedList({ query, lang }: { query: string; lang: 'en' | 'ar' }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { load, setLoad, refresh } = useSegmentLoad(readInvitations);
  const onDecline = useDeclineInvitation(
    useCallback(
      (invite: InvitationView) =>
        setLoad((prev) =>
          prev.status === 'ready'
            ? { status: 'ready', items: prev.items.filter((row) => row.id !== invite.id) }
            : prev,
        ),
      [setLoad],
    ),
  );
  if (load.status !== 'ready') return <Pending load={load} onRetry={() => void refresh()} />;
  const items = load.items.filter((invite) =>
    matchesQuery(query, [invite.role?.title, invite.role?.projectTitle, invite.producer?.companyName]),
  );
  return (
    <View style={{ gap: space[3] }}>
      {items.length === 0 ? (
        <EmptyMessage
          illustrated={query.length === 0}
          title={t('applications.invitationsEmpty')}
          body={t('applications.invitationsEmptyHint')}
        />
      ) : (
        items.map((invite) => (
          <InvitationCard
            key={invite.id}
            invite={invite}
            lang={lang}
            onViewRole={(roleId) => router.push({ pathname: '/roles/[id]', params: { id: roleId } } as never)}
            onDecline={onDecline}
          />
        ))
      )}
    </View>
  );
}

function AppliedList({ query, lang }: { query: string; lang: 'en' | 'ar' }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { load, refresh } = useSegmentLoad(readApplications);
  if (load.status !== 'ready') return <Pending load={load} onRetry={() => void refresh()} />;
  const items = load.items.filter((app) => matchesQuery(query, [app.role?.title, app.role?.projectTitle]));
  return (
    <View style={{ gap: space[3] }}>
      {items.length === 0 ? (
        <EmptyMessage
          illustrated={query.length === 0}
          title={t('applications.myEmpty')}
          body={t('applications.myEmptyHint')}
        />
      ) : (
        <ApplicationRows
          apps={items}
          lang={lang}
          onOpen={(app) => {
            rememberApplications([app]);
            router.push({ pathname: '/my-applications/[id]', params: { id: app.id } });
          }}
        />
      )}
    </View>
  );
}

function Pending({
  load,
  onRetry,
}: {
  load: { status: 'loading' } | { status: 'error'; message: string };
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  if (load.status === 'loading') {
    return (
      <View style={{ paddingVertical: space[8], alignItems: 'center' }}>
        <ActivityIndicator color={theme.text.secondary} accessibilityLabel={t('common.loading')} />
      </View>
    );
  }
  return (
    <EmptyMessage title={t('applications.errors.load')} body={load.message}>
      <Button label={t('common.retry')} variant="secondary" size="md" onPress={onRetry} />
    </EmptyMessage>
  );
}
