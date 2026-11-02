import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Button, Stack, Tag, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { clearFunnel } from '@/src/store/funnel';

// =============================================================================
// Wizard step 3 — "Get verified" checklist.
// -----------------------------------------------------------------------------
// Email is already done: the sign-in code proved it. The phone typed in
// onboarding is NOT verified, so no row may claim it is. National ID went live in ON-SET Phase 6 and
// links straight into the capture flow. Face match is still "soon" — it
// needs an OCR/face-match vendor and is a fast-follow, so the row says so
// rather than pretending to be actionable.
//
// Every row is optional. The finish CTA is the wizard's terminal action:
// clear the pre-auth funnel and land on tabs.
// =============================================================================

const CIRCLE_SIZE = 28;

export function VerifyChecklistStep({ onDone }: { onDone: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const [finishing, setFinishing] = useState(false);

  const finish = async () => {
    if (finishing) return;
    setFinishing(true);
    try {
      // Profile + consent + media are all persisted by now — the funnel
      // store has served its purpose.
      await clearFunnel();
      // T-05: the wizard is finished — drop the saved progress so
      // `app/index.tsx` stops offering to resume it.
      onDone();
      // Talent-only wizard, so this exits to Home rather than to Me.
      router.replace('/(tabs)/hub');
    } finally {
      setFinishing(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: space[5],
          paddingTop: space[5],
          paddingBottom: space[6],
          gap: space[5],
        }}
      >
        <Stack gap={2}>
          <Text variant="display" tone="primary">
            {t('wizard.verifyChecklist.title')}
          </Text>
          <Text variant="body" tone="secondary">
            {t('wizard.verifyChecklist.sub')}
          </Text>
        </Stack>

        <View
          style={{
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: theme.border,
            backgroundColor: theme.surface,
            padding: space[4],
            gap: space[4],
          }}
        >
          {/* Row 1 — email confirmed (done at sign-in code verify). */}
          <ChecklistRow
            circle={
              <View
                style={[
                  circleStyle(theme.successSoft),
                  { alignItems: 'center', justifyContent: 'center' },
                ]}
              >
                <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
                  <Path
                    d="M4 12.5 L9.5 18 L20 6.5"
                    stroke={theme.successInk}
                    strokeWidth={3}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
              </View>
            }
            title={t('wizard.verifyChecklist.email')}
            done
          />

          {/* Row 2 — National ID. Live since ON-SET Phase 6. Optional: the
              wizard's finish CTA does not depend on it, because gating
              signup on an ID would empty the talent pool on day one. */}
          <ChecklistRow
            circle={<NumberCircle n={2} />}
            title={t('wizard.verifyChecklist.id')}
            subtitle={t('wizard.verifyChecklist.idSub')}
            trailing={
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/verify-identity')}
                hitSlop={8}
              >
                <Text variant="label" tone="accent">
                  {t('wizard.verifyChecklist.start')}
                </Text>
              </Pressable>
            }
          />

          {/* Row 3 — face match (Phase 6, disabled). */}
          <ChecklistRow
            circle={<NumberCircle n={3} />}
            title={t('wizard.verifyChecklist.face')}
            trailing={<Tag label={t('wizard.verifyChecklist.soon')} tone="neutral" />}
          />
        </View>

        <View
          style={{
            borderRadius: radius.sm,
            backgroundColor: theme.chip,
            paddingVertical: space[3],
            paddingHorizontal: space[4],
          }}
        >
          <Text variant="caption" tone="secondary">
            {t('wizard.verifyChecklist.whyId')}
          </Text>
        </View>
      </ScrollView>

      <View style={{ paddingHorizontal: space[5], paddingBottom: space[6], paddingTop: space[3] }}>
        <Button
          label={t('wizard.finishCta')}
          variant="primary"
          size="lg"
          fullWidth
          loading={finishing}
          onPress={() => void finish()}
        />
      </View>
    </View>
  );
}

function circleStyle(backgroundColor: string) {
  return {
    width: CIRCLE_SIZE,
    height: CIRCLE_SIZE,
    borderRadius: CIRCLE_SIZE / 2,
    backgroundColor,
  } as const;
}

function NumberCircle({ n }: { n: number }) {
  const theme = useTheme();
  return (
    <View
      style={[circleStyle(theme.chip), { alignItems: 'center', justifyContent: 'center' }]}
    >
      <Text variant="label" tone="tertiary" weight="700" compact>
        {n}
      </Text>
    </View>
  );
}

function ChecklistRow({
  circle,
  title,
  subtitle,
  trailing,
  done = false,
}: {
  circle: React.ReactNode;
  title: string;
  subtitle?: string;
  trailing?: React.ReactNode;
  done?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
      {circle}
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="h3" tone={done ? 'primary' : 'secondary'}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" tone="tertiary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing ?? null}
    </View>
  );
}
