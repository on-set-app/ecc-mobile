import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';

import {
  Avatar,
  DrillInIcon,
  GlassBackdrop,
  Stack,
  Surface,
  Tag,
  Text,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { listThreads } from '@/src/lib/messaging-client';
import type { ThreadView } from '@/src/shared/dto/messaging';

// =============================================================================
// Messages inbox tab — Sprint 6.
// -----------------------------------------------------------------------------
// Same screen serves talent + producer. Each row is a single thread:
//   - Counterparty avatar (talent's photo or producer's company initial)
//   - Counterparty display name
//   - Role · Project context line
//   - Last message excerpt (with "system" tone for system messages)
//   - Unread dot when caller has unseen messages
//
// No segments / folders for v1 — simple newest-first list. Closed
// threads are filtered server-side (state='open' default); a future
// "archive" screen can show state='all'.
// =============================================================================

type Load =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: ThreadView[]; totalUnreadCount: number };

export default function MessagesTab() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const [load, setLoad] = useState<Load>({ status: 'idle' });
  const [refreshing, setRefreshing] = useState(false);
  const hasLoadedRef = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const result = await listThreads({ limit: 50 });
      setLoad({
        status: 'ready',
        items: result.items,
        totalUnreadCount: result.totalUnreadCount,
      });
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        const message =
          err instanceof ApiError
            ? err.message
            : t('messaging.errors.loadInbox', {
                defaultValue: 'Could not load messages.',
              });
        setLoad({ status: 'error', message });
      }
    }
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      if (load.status === 'idle') setLoad({ status: 'loading' });
      void refresh();
    }, [load.status, refresh]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  if (load.status === 'loading' || load.status === 'idle') {
    return (
      <GlassBackdrop>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </GlassBackdrop>
    );
  }

  if (load.status === 'error') {
    return (
      <GlassBackdrop>
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: space[5],
          }}
        >
          <Text variant="body" tone="secondary" align="center">
            {load.message}
          </Text>
        </View>
      </GlassBackdrop>
    );
  }

  return (
    <GlassBackdrop>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: space[5],
          paddingTop: space[5],
          paddingBottom: space[16],
          flexGrow: 1,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.accent}
          />
        }
      >
        <Stack gap={5}>
          <Stack gap={2}>
            <Text variant="display" tone="primary">
              {t('messaging.title', { defaultValue: 'Messages' })}
            </Text>
            {load.totalUnreadCount > 0 ? (
              <Text variant="body" tone="secondary">
                {t('messaging.unreadSubtitle', {
                  defaultValue: '{{count}} unread',
                  count: load.totalUnreadCount,
                })}
              </Text>
            ) : null}
          </Stack>

          {load.items.length === 0 ? (
            <Surface padding={5} radiusKey="lg" variant="solid">
              <Stack gap={2} style={{ alignItems: 'center' }}>
                <Text variant="h3" tone="primary" align="center">
                  {t('messaging.empty', {
                    defaultValue: 'No conversations yet',
                  })}
                </Text>
                <Text variant="body" tone="secondary" align="center">
                  {t('messaging.emptyHint', {
                    defaultValue:
                      'When a producer shortlists you, the conversation lands here.',
                  })}
                </Text>
              </Stack>
            </Surface>
          ) : (
            <Stack gap={2}>
              {load.items.map((thread) => (
                <ThreadRow
                  key={thread.id}
                  thread={thread}
                  lang={lang}
                  onPress={() =>
                    router.push({
                      pathname: '/threads/[id]',
                      params: { id: thread.id },
                    } as never)
                  }
                />
              ))}
            </Stack>
          )}
        </Stack>
      </ScrollView>
    </GlassBackdrop>
  );
}

// =============================================================================
// ThreadRow — single inbox card.
// =============================================================================
function ThreadRow({
  thread,
  lang,
  onPress,
}: {
  thread: ThreadView;
  lang: 'en' | 'ar';
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme(lang);
  const isUnread = thread.unreadCount > 0;
  const lastMessage = thread.lastMessageBody ?? '';
  const isSystem = thread.lastMessageKind === 'SYSTEM';

  return (
    <Pressable onPress={onPress} hitSlop={4}>
      <Surface padding={4} radiusKey="lg" variant="solid">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <View>
            <Avatar
              photoUrl={thread.counterparty.avatarUrl}
              name={thread.counterparty.displayName}
              size={56}
            />
            {isUnread ? (
              <View
                style={{
                  position: 'absolute',
                  right: 0,
                  top: 0,
                  width: 14,
                  height: 14,
                  borderRadius: 7,
                  backgroundColor: theme.accent,
                  borderWidth: 2,
                  borderColor: theme.surface,
                }}
              />
            ) : null}
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: space[2],
              }}
            >
              <Text
                variant="h3"
                tone="primary"
                weight={isUnread ? '600' : '400'}
                numberOfLines={1}
                style={{ flex: 1 }}
              >
                {thread.counterparty.displayName}
              </Text>
              {thread.counterparty.verified ? (
                <Tag
                  label={t('explore.verified', { defaultValue: 'Verified' })}
                  tone="success"
                  size="sm"
                />
              ) : null}
            </View>
            <Text
              variant="caption"
              tone="tertiary"
              weight="600"
              numberOfLines={1}
              style={{ letterSpacing: 0.6 }}
            >
              {thread.context.roleTitle.toUpperCase()} · {thread.context.projectTitle}
            </Text>
            {lastMessage ? (
              <Text
                variant="body"
                tone={isSystem ? 'tertiary' : 'secondary'}
                numberOfLines={2}
                style={{
                  marginTop: 2,
                  fontStyle: isSystem ? 'italic' : 'normal',
                }}
              >
                {lastMessage}
              </Text>
            ) : null}
          </View>
          <DrillInIcon direction="forward" size={24} />
        </View>
      </Surface>
    </Pressable>
  );
}
