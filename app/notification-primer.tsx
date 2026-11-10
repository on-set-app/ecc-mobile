import { Stack as RouterStack, useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { Button, HeaderTextButton, Text, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, space } from '@/src/design/tokens';
import {
  ensurePushRegistration,
  getPushPermission,
  notePrimerDismissed,
} from '@/src/lib/push-registration';
import { homeHrefForRole } from '@/src/lib/route-access';
import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';

// =============================================================================
// Notification primer (A-16) — the explanation BEFORE the system prompt.
// -----------------------------------------------------------------------------
// Opened by app/_layout.tsx on first arrival at a home tab, only while the OS
// permission is undetermined (see src/lib/notification-primer.ts). HIG
// Privacy: the pre-prompt never names the system action, so the button is
// "Continue"; "Not now" leads, as on a sheet. One illustration (the bell),
// a headline, three concrete examples for the user's role, a footnote.
//
//   Continue → OS prompt → register (existing ensurePushRegistration) → back
//   Not now  → re-stamp the snooze window → back
//
// Either way the user lands on the screen they were on; dismissing never
// blocks anything underneath (A-16 AC).
// =============================================================================

const BELL_TILE = 72;
const GLYPH_TILE = 40;

type Glyph = 'star' | 'video' | 'message' | 'person' | 'doc';

export default function NotificationPrimerScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();
  const toast = useToast();
  const session = useSession();
  const role = session.status === 'signed-in' ? session.pair.user.role : null;
  const producer = role === Roles.PRODUCER;
  const [busy, setBusy] = useState(false);

  const lines: { glyph: Glyph; text: string }[] = producer
    ? [
        { glyph: 'person', text: t('notifPrimer.producer.applicants') },
        { glyph: 'video', text: t('notifPrimer.producer.tapes') },
        { glyph: 'doc', text: t('notifPrimer.producer.offers') },
      ]
    : [
        { glyph: 'star', text: t('notifPrimer.talent.shortlist') },
        { glyph: 'video', text: t('notifPrimer.talent.tape') },
        { glyph: 'message', text: t('notifPrimer.talent.messages') },
      ];

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace(homeHrefForRole(role) as never);
  };

  const onNotNow = async () => {
    if (busy) return;
    await notePrimerDismissed();
    close();
  };

  const onContinue = async () => {
    if (busy) return;
    setBusy(true);
    try {
      // Asks the OS (only now), then registers the token when granted.
      await ensurePushRegistration();
      const permission = await getPushPermission();
      if (permission?.status === 'granted') toast.showSuccess(t('notifPrimer.turnedOn'));
    } finally {
      setBusy(false);
      close();
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <RouterStack.Screen options={{ headerShown: false, gestureEnabled: true }} />
      <SafeAreaView style={{ flex: 1 }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            minHeight: MIN_TOUCH_TARGET,
            paddingHorizontal: space[4],
          }}
        >
          <HeaderTextButton label={t('notifPrimer.notNow')} onPress={() => void onNotNow()} disabled={busy} />
        </View>

        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: 'center',
            paddingHorizontal: space[6],
            paddingVertical: space[6],
            gap: space[8],
          }}
        >
          <View style={{ alignItems: 'center', gap: space[5] }}>
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{
                width: BELL_TILE,
                height: BELL_TILE,
                borderRadius: BELL_TILE / 2,
                backgroundColor: theme.accentSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <BellGlyph color={theme.accentText} />
            </View>
            <Text variant="title2" align="center" accessibilityRole="header">
              {producer ? t('notifPrimer.titleProducer') : t('notifPrimer.titleTalent')}
            </Text>
          </View>

          <View style={{ gap: space[4] }}>
            {lines.map((line) => (
              <View key={line.glyph} style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={{
                    width: GLYPH_TILE,
                    height: GLYPH_TILE,
                    borderRadius: GLYPH_TILE / 2,
                    backgroundColor: theme.chip,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <LineGlyph kind={line.glyph} color={theme.text.primary} />
                </View>
                <Text variant="callout" style={{ flex: 1 }}>
                  {line.text}
                </Text>
              </View>
            ))}
          </View>
        </ScrollView>

        <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[4], gap: space[3] }}>
          <Button
            label={t('notifPrimer.continue')}
            variant="primary"
            size="lg"
            fullWidth
            loading={busy}
            onPress={() => void onContinue()}
          />
          <Text variant="footnote" tone="secondary" align="center">
            {t('notifPrimer.footnote')}
          </Text>
        </View>
      </SafeAreaView>
    </View>
  );
}

function BellGlyph({ color }: { color: string }) {
  return (
    <Svg width={32} height={32} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16zM10 20a2 2 0 0 0 4 0"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function LineGlyph({ kind, color }: { kind: Glyph; color: string }) {
  const stroke = { stroke: color, strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  const shapes: Record<Glyph, ReactNode> = {
    star: <Path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" {...stroke} />,
    video: (
      <>
        <Rect x={3} y={6.5} width={12.5} height={11} rx={2} {...stroke} />
        <Path d="M15.5 10.5l5-3v9l-5-3" {...stroke} />
      </>
    ),
    message: <Path d="M4 5.5h16v10H9l-5 4v-14z" {...stroke} />,
    person: (
      <>
        <Circle cx={12} cy={8} r={4} {...stroke} />
        <Path d="M4.5 20c.8-3.6 3.8-6 7.5-6s6.7 2.4 7.5 6" {...stroke} />
      </>
    ),
    doc: <Path d="M7 3.5h7l4 4V20.5H7zM14 3.5v4h4M10 12h5M10 15.5h5" {...stroke} />,
  };
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      {shapes[kind]}
    </Svg>
  );
}
