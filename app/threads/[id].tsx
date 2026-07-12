import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import {
  Avatar,
  Button,
  DrillInIcon,
  GlassBackdrop,
  GlassSurface,
  Stack,
  Tag,
  Text,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import {
  getThread,
  listThreadMessages,
  markThreadRead,
  sendThreadMessage,
} from '@/src/lib/messaging-client';
import type {
  MessageView,
  SanitizationReport,
  ThreadView,
} from '@/src/shared/dto/messaging';

// =============================================================================
// Thread detail — Sprint 6 chat screen.
// -----------------------------------------------------------------------------
// FlatList with `inverted` for natural chat scrolling: newest message at
// the bottom, older messages above. Cursor-pagination for scroll-up
// loading. While the screen is open we poll every 8 sec for new
// messages. Mark-as-read fires on focus + when new messages land while
// the user is looking at them.
//
// Sender's bubbles: right-aligned, gold accent. Counterparty bubbles:
// left-aligned, neutral surface. SYSTEM messages: full-width centered
// pill with italic text.
//
// Sanitization footnote: when a sent message returns a sanitization
// report, render a one-line caption below that bubble explaining what
// was redacted. Only the sender sees the footnote.
// =============================================================================

const POLL_INTERVAL_MS = 8_000;
const MESSAGE_PAGE_SIZE = 50;

type ThreadLoad =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; thread: ThreadView };

interface MessageItem extends MessageView {
  // Local-only override for sanitization feedback. Server response
  // travels with the message via SendMessageResult and is held here
  // for the lifetime of the screen so the sender sees their footnote.
  _localSanitization?: SanitizationReport;
}

export default function ThreadDetailScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [threadLoad, setThreadLoad] = useState<ThreadLoad>({ status: 'loading' });
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [olderCursor, setOlderCursor] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const knownIds = useRef<Set<string>>(new Set());
  // Sticky-header fade trigger. Driven by the FlatList's scroll handler
  // and consumed by ThreadHeader to fade in a hairline + soft shadow
  // once the user has scrolled past the topmost (= newest) bubble.
  const scrollY = useSharedValue(0);
  const onScrollAnim = useAnimatedScrollHandler({
    onScroll: (event) => {
      'worklet';
      scrollY.value = event.contentOffset.y;
    },
  });
  // Sprint 6 polish: only animate bubbles that arrive AFTER first paint —
  // not the entire history when the screen mounts. We seed this set with
  // the initial fetch and check membership in the renderItem callback.
  const initialIdsRef = useRef<Set<string>>(new Set());

  // ---------------------------------------------------------------------------
  // Initial load + poll
  // ---------------------------------------------------------------------------

  const loadInitial = useCallback(async () => {
    if (!id) return;
    try {
      const [thread, msgs] = await Promise.all([
        getThread(id),
        listThreadMessages(id, { limit: MESSAGE_PAGE_SIZE }),
      ]);
      setThreadLoad({ status: 'ready', thread });
      setMessages(msgs.items);
      setOlderCursor(msgs.nextCursor);
      knownIds.current = new Set(msgs.items.map((m) => m.id));
      // Snapshot the ids that exist at first paint so they render
      // without arrival animation. Anything added later (poll +
      // own-send) animates in.
      initialIdsRef.current = new Set(msgs.items.map((m) => m.id));
      // Mark caller's side read on entry (best-effort; ignore errors)
      void markThreadRead(id).catch(() => undefined);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : t('messaging.errors.loadThread', {
              defaultValue: 'Could not load conversation.',
            });
      setThreadLoad({ status: 'error', message });
    }
  }, [id, t]);

  const pollNewMessages = useCallback(async () => {
    if (!id) return;
    try {
      const result = await listThreadMessages(id, { limit: 20 });
      // Merge any messages we don't already know about. listThreadMessages
      // returns newest-first, so we prepend new entries (FlatList is
      // inverted so prepend = visually-bottom new bubble).
      const fresh: MessageItem[] = [];
      for (const m of result.items) {
        if (!knownIds.current.has(m.id)) {
          fresh.push(m);
          knownIds.current.add(m.id);
        }
      }
      if (fresh.length > 0) {
        setMessages((prev) => [...fresh, ...prev]);
        // Also re-mark read since the user is actively viewing
        void markThreadRead(id).catch(() => undefined);
      }
    } catch {
      // Silent — polling failures are not user-facing
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void loadInitial();
    }, [loadInitial]),
  );

  useEffect(() => {
    if (threadLoad.status !== 'ready') return;
    const interval = setInterval(() => void pollNewMessages(), POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [threadLoad.status, pollNewMessages]);

  // ---------------------------------------------------------------------------
  // Older-message pagination — triggered when the user scrolls to the
  // top (visually = scrolling up in the inverted list, which onEndReached
  // handles naturally).
  // ---------------------------------------------------------------------------

  const loadOlder = useCallback(async () => {
    if (!id || !olderCursor || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const result = await listThreadMessages(id, {
        cursor: olderCursor,
        limit: MESSAGE_PAGE_SIZE,
      });
      const novel = result.items.filter((m) => !knownIds.current.has(m.id));
      novel.forEach((m) => knownIds.current.add(m.id));
      setMessages((prev) => [...prev, ...novel]);
      setOlderCursor(result.nextCursor);
    } catch {
      // Silent — user can pull to refresh / re-trigger
    } finally {
      setLoadingOlder(false);
    }
  }, [id, olderCursor, loadingOlder]);

  // ---------------------------------------------------------------------------
  // Send
  // ---------------------------------------------------------------------------

  const onSend = useCallback(async () => {
    if (!id || sending) return;
    const trimmed = body.trim();
    if (trimmed.length === 0) return;
    setSending(true);
    try {
      const result = await sendThreadMessage(id, { body: trimmed });
      const newMsg: MessageItem = {
        ...result.message,
        _localSanitization: result.sanitization ?? undefined,
      };
      setMessages((prev) => [newMsg, ...prev]);
      knownIds.current.add(newMsg.id);
      setBody('');
      if (result.sanitization && result.sanitization.detected.length > 0) {
        toast.showInfo(
          t('messaging.sanitizedToast', {
            defaultValue:
              'We removed contact details — share them after the booking is accepted.',
          }),
        );
      }
    } catch (err) {
      toast.showServerError(
        err instanceof ApiError
          ? err.message
          : t('messaging.errors.sendFailed', {
              defaultValue: 'Could not send message.',
            }),
      );
    } finally {
      setSending(false);
    }
  }, [body, id, sending, t, toast]);

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  if (threadLoad.status === 'loading') {
    return (
      <GlassBackdrop>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </GlassBackdrop>
    );
  }

  if (threadLoad.status === 'error') {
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
          <Stack gap={3} style={{ alignItems: 'center' }}>
            <Text variant="h3" tone="primary" align="center">
              {threadLoad.message}
            </Text>
            <Button
              label={t('common.back')}
              variant="secondary"
              size="md"
              onPress={() => router.back()}
            />
          </Stack>
        </View>
      </GlassBackdrop>
    );
  }

  const { thread } = threadLoad;
  // Resolve "is this MY message" — both sides need to right-align their
  // own bubbles. We do this by checking the message's fromId against
  // counterparty.role: if message.fromId is the counterparty's user,
  // the bubble is theirs. We don't have my own userId in this scope,
  // but the thread.counterparty.role tells us: if a USER message's
  // fromDisplayName matches counterparty.displayName → counterparty.
  //
  // Simpler approach: a message is "mine" when its fromId is NOT the
  // counterparty's user-shape. We don't carry counterparty.userId yet,
  // so use a heuristic: if message.fromDisplayName === counterparty
  // displayName, it's theirs. Edge cases (same name) are vanishingly
  // rare — fix in a future polish pass.
  const counterpartyName = thread.counterparty.displayName;

  return (
    <GlassBackdrop>
      <ThreadHeader
        thread={thread}
        lang={lang}
        onBack={() => router.back()}
        scrollY={scrollY}
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
        style={{ flex: 1 }}
      >
        <Animated.FlatList
          data={messages}
          inverted
          keyExtractor={(m: MessageItem) => m.id}
          renderItem={({ item }: { item: MessageItem }) => (
            <MessageBubble
              message={item}
              counterpartyName={counterpartyName}
              theme={theme}
              lang={lang}
              animateOnMount={!initialIdsRef.current.has(item.id)}
            />
          )}
          contentContainerStyle={{
            paddingHorizontal: space[5],
            paddingTop: space[3],
            paddingBottom: space[3],
          }}
          onScroll={onScrollAnim}
          scrollEventThrottle={16}
          onEndReached={loadOlder}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            loadingOlder ? (
              <View style={{ paddingVertical: space[3] }}>
                <ActivityIndicator color={theme.accent} />
              </View>
            ) : null
          }
        />

        <Composer
          value={body}
          onChange={setBody}
          onSend={onSend}
          sending={sending}
          disabled={thread.state === 'CLOSED'}
          placeholder={
            thread.state === 'CLOSED'
              ? t('messaging.closedComposerHint', {
                  defaultValue: 'This conversation is closed.',
                })
              : t('messaging.composerPlaceholder', {
                  defaultValue: 'Type a message…',
                })
          }
        />
      </KeyboardAvoidingView>
    </GlassBackdrop>
  );
}

// =============================================================================
// ThreadHeader — back button + counterparty + role/project context
// =============================================================================
function ThreadHeader({
  thread,
  lang: _lang,
  onBack,
  scrollY,
}: {
  thread: ThreadView;
  lang: 'en' | 'ar';
  onBack: () => void;
  scrollY: ReturnType<typeof useSharedValue<number>>;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  // Fade in a hairline border + soft shadow as the user scrolls past
  // the topmost (= newest) bubble. 0–24pt scroll range maps to 0–1
  // intensity. Inverted FlatList convention: positive contentOffset.y
  // means "scrolled up away from the newest bubble".
  // No-op style retained for shape consistency — the only visible
  // scroll affordance is now the absolute-positioned hairline below.
  // We dropped the header shadow because it was visually bound to the
  // solid background rectangle, which was removed.
  const fadeStyle = useAnimatedStyle(() => {
    'worklet';
    void scrollY.value;
    return {};
  });
  // Separate animated style for the fade-in hairline line. Keeps the
  // header itself static and gives us a clean opacity anim that works
  // identically on iOS + Android.
  const lineStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, 24], [0, 1], 'clamp'),
  }));

  return (
    <Animated.View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[3],
          paddingHorizontal: space[5],
          paddingTop: space[2],
          paddingBottom: space[3],
          // No solid background — the GlassBackdrop's ambient gold wash
          // shows through, keeping the header tonally aligned with the
          // rest of the screen instead of stamping a hard rectangle.
          // The fade-in hairline below is enough to separate it from
          // the chat list when scrolled.
        },
        fadeStyle,
      ]}
    >
      {/* Animated hairline that fades in as the user scrolls — sits
          flush at the bottom of the header so the chat list dives
          beneath it cleanly. */}
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: StyleSheet.hairlineWidth,
            backgroundColor: theme.glassBorder,
          },
          lineStyle,
        ]}
      />
      <Pressable
        onPress={onBack}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel={t('common.back')}
      >
        <DrillInIcon direction="back" size={22} tone="secondary" />
      </Pressable>
      <Avatar
        photoUrl={thread.counterparty.avatarUrl}
        name={thread.counterparty.displayName}
        size={40}
      />
      <View style={{ flex: 1 }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space[2],
          }}
        >
          <Text
            variant="label"
            tone="primary"
            weight="600"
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
      </View>
    </Animated.View>
  );
}

// =============================================================================
// MessageBubble — single bubble. Outgoing = solid gold + asymmetric corner
// (iMessage-style tail-corner clipped to radius.xs); incoming = solid surface
// + mirrored asymmetric corner; SYSTEM = quiet glass pill + slim gold
// underline.
//
// New bubbles slide in from below + fade up over 280ms via Reanimated.
// Initial-render bubbles skip the animation (tracked by `animateOnMount`).
// =============================================================================

// Punchier arrival — opacity tweens fast (180ms) so the bubble appears
// quickly, while a spring drives translateY + scale so it lands with a
// bit of bounce instead of a flat slide. Damping/stiffness picked for
// "snappy but not jiggly" — visible spring but settles in <300ms.
const BUBBLE_OPACITY_DURATION = 180;
const SPRING_CONFIG = {
  damping: 14,
  stiffness: 220,
  mass: 0.5,
  overshootClamping: false,
} as const;

function MessageBubble({
  message,
  counterpartyName,
  theme,
  lang,
  animateOnMount,
}: {
  message: MessageItem;
  counterpartyName: string;
  theme: ReturnType<typeof useTheme>;
  lang: 'en' | 'ar';
  animateOnMount: boolean;
}) {
  const { t } = useTranslation();
  // Reanimated arrival: only animate if this bubble was added after first
  // paint. Prevents the entire chat history from "raining in" on screen
  // mount, which would feel chaotic on long threads.
  const progress = useSharedValue(animateOnMount ? 0 : 1);
  const spring = useSharedValue(animateOnMount ? 0 : 1);
  useEffect(() => {
    if (animateOnMount) {
      progress.value = withTiming(1, {
        duration: BUBBLE_OPACITY_DURATION,
        easing: Easing.out(Easing.cubic),
      });
      spring.value = withSpring(1, SPRING_CONFIG);
    }
  }, [animateOnMount, progress, spring]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [
      // Slide up from below + scale from 0.92 → 1. Both driven by the
      // spring so they land together with the same bounce.
      { translateY: (1 - spring.value) * 14 },
      { scale: 0.92 + spring.value * 0.08 },
    ],
  }));

  if (message.kind === 'SYSTEM') {
    return (
      <Animated.View
        style={[
          {
            alignItems: 'center',
            marginVertical: space[3],
          },
          animatedStyle,
        ]}
      >
        <GlassSurface
          radiusKey="pill"
          intensity="sm"
          tintStrength="soft"
          bordered={false}
          sheen={false}
          padding={2}
          style={{ paddingHorizontal: space[4], maxWidth: '88%' }}
        >
          <Text
            variant="caption"
            tone="tertiary"
            weight="500"
            align="center"
            compact
          >
            {message.body}
          </Text>
        </GlassSurface>
        {/* Slim gold underline reinforces "platform event" without italic */}
        <View
          style={{
            width: 28,
            height: 1,
            backgroundColor: theme.accent,
            opacity: 0.4,
            marginTop: 6,
            borderRadius: 0.5,
          }}
        />
      </Animated.View>
    );
  }

  const isMine =
    message.fromDisplayName !== null &&
    message.fromDisplayName !== counterpartyName;

  // Asymmetric corners — the "tail" corner clips to radius.xs to give the
  // bubble personality and direction. RTL-aware: flip which corner is
  // tightened based on writing direction so the tail always sits on the
  // talker's side.
  const tightCornerStyle = isMine
    ? lang === 'ar'
      ? { borderBottomLeftRadius: radius.xs }
      : { borderBottomRightRadius: radius.xs }
    : lang === 'ar'
    ? { borderBottomRightRadius: radius.xs }
    : { borderBottomLeftRadius: radius.xs };

  return (
    <Animated.View
      style={[
        {
          alignItems: isMine ? 'flex-end' : 'flex-start',
          marginVertical: space[1],
        },
        animatedStyle,
      ]}
    >
      <View
        style={[
          {
            maxWidth: '76%',
            backgroundColor: isMine ? theme.accent : theme.surface,
            borderRadius: radius.lg,
            paddingHorizontal: space[4],
            paddingVertical: space[3],
            borderWidth: isMine ? 0 : StyleSheet.hairlineWidth,
            borderColor: theme.glassBorder,
            // Soft drop shadow on outgoing only — gives the gold weight
            ...(isMine
              ? {
                  shadowColor: '#000',
                  shadowOpacity: 0.18,
                  shadowRadius: 8,
                  shadowOffset: { width: 0, height: 2 },
                  elevation: 3,
                }
              : null),
          },
          tightCornerStyle,
        ]}
      >
        <Text
          variant="body"
          tone={isMine ? 'onAccent' : 'primary'}
          style={{ flexShrink: 1 }}
        >
          {message.body}
        </Text>
      </View>
      {message._localSanitization &&
      message._localSanitization.detected.length > 0 ? (
        <Text
          variant="caption"
          tone="tertiary"
          style={{
            marginTop: 4,
            paddingHorizontal: space[2],
            textAlign: lang === 'ar' ? 'left' : 'right',
          }}
        >
          {t('messaging.sanitizationFootnote', {
            defaultValue:
              'We removed {{kinds}} — share them off-platform once booked.',
            kinds: message._localSanitization.detected
              .map((k) =>
                t(`messaging.leakageKind.${k}`, {
                  defaultValue: k.toLowerCase(),
                }),
              )
              .join(', '),
          })}
        </Text>
      ) : null}
    </Animated.View>
  );
}

// =============================================================================
// Composer — Sprint 6 polish.
// -----------------------------------------------------------------------------
// Glass-backed pill floating above the message list. Transparent TextInput
// sits inside the glass surface — no inner border to compete with the
// blur. Send button is a 40pt circular gold pill with an SVG paper-plane
// glyph; states: disabled (50% opacity), ready (full gold + press scale),
// sending (greyed during the network call).
// =============================================================================

function Composer({
  value,
  onChange,
  onSend,
  sending,
  disabled,
  placeholder,
}: {
  value: string;
  onChange: (s: string) => void;
  onSend: () => void;
  sending: boolean;
  disabled: boolean;
  placeholder: string;
}) {
  const theme = useTheme();
  const canSend = !disabled && !sending && value.trim().length > 0;
  return (
    <View
      style={{
        paddingHorizontal: space[4],
        paddingTop: space[2],
        paddingBottom: space[3],
      }}
    >
      <GlassSurface
        radiusKey="xl"
        intensity="md"
        tintStrength="medium"
        bordered
        sheen={false}
      >
        {/* Row lives INSIDE GlassSurface as children — GlassSurface
            wraps children in its own padding View, so we can't put the
            row layout on the outer style. Center-align so the input and
            send button sit on the same baseline. */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space[2],
            paddingHorizontal: space[3],
            paddingVertical: space[2],
          }}
        >
          <TextInput
            value={value}
            onChangeText={onChange}
            placeholder={placeholder}
            placeholderTextColor={theme.text.tertiary}
            multiline
            editable={!disabled}
            style={{
              flex: 1,
              minHeight: 40,
              maxHeight: 120,
              paddingHorizontal: space[2],
              paddingVertical: space[2],
              backgroundColor: 'transparent',
              color: theme.text.primary,
              fontFamily: 'Cairo_400Regular',
              fontSize: 16,
              textAlignVertical: 'center',
            }}
          />
          <SendButton onPress={onSend} canSend={canSend} sending={sending} />
        </View>
      </GlassSurface>
    </View>
  );
}

// =============================================================================
// SendButton — 40pt circular gold pill with SVG paper-plane glyph.
// =============================================================================
function SendButton({
  onPress,
  canSend,
  sending,
}: {
  onPress: () => void;
  canSend: boolean;
  sending: boolean;
}) {
  const theme = useTheme();
  const { t } = useTranslation();
  const bgColor = canSend ? theme.accent : theme.surface;
  const iconColor = canSend ? theme.accentContrast : theme.text.tertiary;
  return (
    <Pressable
      onPress={onPress}
      disabled={!canSend}
      accessibilityRole="button"
      accessibilityLabel={t('messaging.sendCta', { defaultValue: 'Send' })}
      accessibilityState={{ disabled: !canSend }}
      style={({ pressed }) => ({
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: bgColor,
        justifyContent: 'center',
        alignItems: 'center',
        opacity: canSend ? 1 : 0.55,
        transform: [{ scale: pressed && canSend ? 0.94 : 1 }],
        ...(canSend
          ? {
              shadowColor: '#000',
              shadowOpacity: 0.2,
              shadowRadius: 6,
              shadowOffset: { width: 0, height: 2 },
              elevation: 4,
            }
          : null),
      })}
    >
      {sending ? (
        <ActivityIndicator color={iconColor} size="small" />
      ) : (
        // Stylized paper-plane glyph drawn as an SVG path. 18×18 fits the
        // 40pt button with breathing room and stays crisp at any DPR.
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
          <Path
            d="M3 11.5 L21 3 L14 21 L11 13 L3 11.5 Z"
            stroke={iconColor}
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill={canSend ? iconColor : 'none'}
            fillOpacity={canSend ? 0.18 : 0}
          />
        </Svg>
      )}
    </Pressable>
  );
}

// Suppress unused import warning when useMemo isn't currently called —
// it's reserved for upcoming sticky-header scroll fade work.
void useMemo;
