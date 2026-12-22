import { useFocusEffect, useRouter } from 'expo-router';
import { type ReactNode, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  type Insets,
  RefreshControl,
  ScrollView,
  type StyleProp,
  View,
  type ViewStyle,
} from 'react-native';

import { Button } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { listOwnApplications } from '@/src/lib/application-client';
import { isolate } from '@/src/lib/bidi';
import { useBookingDataChanged } from '@/src/lib/booking-data-events';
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
// newest applications), narrowed by the search text, under the tab's
// header in one scroll view with pull to refresh. The whole lists are
// Invitations and My applications, linked above the segments.
// =============================================================================

/** One page: the segment is a glance; the full list is one tap away. */
const PAGE_SIZE = 50;

export type RolesSegmentKind = 'invited' | 'applied';

type Load<T> =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: T[] };

interface ListProps {
  query: string;
  lang: 'en' | 'ar';
  /** The tab's header, scrolled with the list. */
  header: ReactNode;
  contentContainerStyle: StyleProp<ViewStyle>;
  scrollIndicatorInsets?: Insets;
  /** How many pending invitations the Invited read found, after each read. */
  onInvitationCount?: (count: number) => void;
}

export function RolesSegmentList({
  kind,
  onInvitationCount,
  ...props
}: ListProps & { kind: RolesSegmentKind }) {
  return kind === 'invited' ? (
    <InvitedList {...props} onInvitationCount={onInvitationCount} />
  ) : (
    <AppliedList {...props} />
  );
}

/** The segment's read: on focus, on pull, and when booking data changes. */
function useSegmentLoad<T>(read: () => Promise<T[]>, onLoaded?: (items: T[]) => void) {
  const { t } = useTranslation();
  const [load, setLoad] = useState<Load<T>>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const refresh = useCallback(async () => {
    try {
      const items = await read();
      setLoad({ status: 'ready', items });
      onLoaded?.(items);
    } catch (err) {
      setLoad((prev) =>
        prev.status === 'ready'
          ? prev
          : { status: 'error', message: apiErrorCopy(err, t, { fallbackKey: 'applications.errors.load' }) },
      );
    }
  }, [read, t, onLoaded]);
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );
  // A block elsewhere cancels bookings and answers invitations: re-read now.
  useBookingDataChanged(() => void refresh());
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  }, [refresh]);
  return { load, setLoad, refresh, refreshing, onRefresh };
}

/** The scroll view both segments share: the header, then the list. */
function SegmentScroll({
  header,
  contentContainerStyle,
  scrollIndicatorInsets,
  refreshing,
  onRefresh,
  children,
}: Omit<ListProps, 'query' | 'lang'> & { refreshing: boolean; onRefresh: () => void; children: ReactNode }) {
  const theme = useTheme();
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      scrollIndicatorInsets={scrollIndicatorInsets}
      contentContainerStyle={contentContainerStyle}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.text.secondary} />
      }
    >
      {header}
      {children}
    </ScrollView>
  );
}

/** Nothing to list: the segment's own empty line, or the search's. */
function NoRows({ query, title, body }: { query: string; title: string; body: string }) {
  const { t } = useTranslation();
  const searched = query.trim();
  return searched ? (
    <EmptyMessage title={t('search.emptyQuery', { query: isolate(searched) })} body={t('search.emptyQueryHint')} />
  ) : (
    <EmptyMessage illustrated title={title} body={body} />
  );
}

function readInvitations(): Promise<InvitationView[]> {
  return listMyInvitations({ limit: PAGE_SIZE }).then((r) =>
    r.items.filter((invite) => invite.status === InvitationStatuses.Pending),
  );
}

function readApplications(): Promise<ApplicationView[]> {
  return listOwnApplications({ limit: PAGE_SIZE }).then((r) => r.items);
}

function InvitedList({ query, lang, onInvitationCount, ...scroll }: ListProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const reportCount = useCallback(
    (items: InvitationView[]) => onInvitationCount?.(items.length),
    [onInvitationCount],
  );
  const { load, setLoad, refresh, refreshing, onRefresh } = useSegmentLoad(readInvitations, reportCount);
  const onDecline = useDeclineInvitation(
    useCallback(
      (invite: InvitationView) => {
        setLoad((prev) =>
          prev.status === 'ready'
            ? { status: 'ready', items: prev.items.filter((row) => row.id !== invite.id) }
            : prev,
        );
        if (load.status === 'ready') {
          onInvitationCount?.(load.items.filter((row) => row.id !== invite.id).length);
        }
      },
      [load, onInvitationCount, setLoad],
    ),
  );
  const items =
    load.status === 'ready'
      ? load.items.filter((invite) =>
          matchesQuery(query, [invite.role?.title, invite.role?.projectTitle, invite.producer?.companyName]),
        )
      : [];
  return (
    <SegmentScroll {...scroll} refreshing={refreshing} onRefresh={() => void onRefresh()}>
      {load.status !== 'ready' ? (
        <Pending load={load} onRetry={() => void refresh()} />
      ) : items.length === 0 ? (
        <NoRows
          query={query}
          title={t('applications.invitationsEmpty')}
          body={t('applications.invitationsEmptyHint')}
        />
      ) : (
        <View style={{ gap: space[3] }}>
          {items.map((invite) => (
            <InvitationCard
              key={invite.id}
              invite={invite}
              lang={lang}
              onViewRole={(roleId) => router.push({ pathname: '/roles/[id]', params: { id: roleId } } as never)}
              onDecline={onDecline}
            />
          ))}
        </View>
      )}
    </SegmentScroll>
  );
}

function AppliedList({ query, lang, ...scroll }: ListProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const { load, refresh, refreshing, onRefresh } = useSegmentLoad(readApplications);
  const items =
    load.status === 'ready'
      ? load.items.filter((app) => matchesQuery(query, [app.role?.title, app.role?.projectTitle]))
      : [];
  return (
    <SegmentScroll {...scroll} refreshing={refreshing} onRefresh={() => void onRefresh()}>
      {load.status !== 'ready' ? (
        <Pending load={load} onRetry={() => void refresh()} />
      ) : items.length === 0 ? (
        <NoRows query={query} title={t('applications.myEmpty')} body={t('applications.myEmptyHint')} />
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
    </SegmentScroll>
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
