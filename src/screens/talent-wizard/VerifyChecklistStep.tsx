import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Button, ListGroup, ListRow, Stack, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { clearFunnel } from '@/src/store/funnel';

// =============================================================================
// Wizard step 3 — "Get verified" checklist (pilot A-12, the trust ladder).
// -----------------------------------------------------------------------------
// Email is already done: the sign-in code proved it. The phone typed in
// onboarding is NOT verified, so no row may claim it is. National ID went
// live in ON-SET Phase 6 and links straight into the capture flow. Face
// match is still "soon" — it needs an OCR/face-match vendor and is a
// fast-follow, so the row says so rather than pretending to be actionable.
//
// ON-SET 2: the checks are one inset group — a green check for done, an
// empty ring for not yet, the ID row drills in. "Why" is the group's
// footnote, not a separate box.
//
// Every row is optional. The finish CTA is the wizard's terminal action:
// clear the pre-auth funnel and land on tabs.
// =============================================================================

const MARK_SIZE = 24;

export function VerifyChecklistStep({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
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
          paddingHorizontal: space[4],
          paddingTop: space[5],
          paddingBottom: space[6],
          gap: space[6],
        }}
      >
        <Stack gap={1}>
          <Text variant="title1" accessibilityRole="header">
            {t('wizard.verifyChecklist.title')}
          </Text>
          <Text variant="callout" tone="secondary">
            {t('wizard.verifyChecklist.sub')}
          </Text>
        </Stack>

        <ListGroup footer={t('wizard.verifyChecklist.whyId')}>
          {/* Email — done at sign-in code verify. */}
          <ListRow leading={<StatusMark done />} title={t('wizard.verifyChecklist.email')} />
          {/* National ID — live since ON-SET Phase 6. Optional: the finish
              CTA does not depend on it, because gating signup on an ID would
              empty the talent pool on day one. */}
          <ListRow
            leading={<StatusMark done={false} />}
            title={t('wizard.verifyChecklist.id')}
            subtitle={t('wizard.verifyChecklist.idSub')}
            onPress={() => router.push('/verify-identity')}
            accessibilityHint={t('wizard.verifyChecklist.start')}
          />
          {/* Face match — not live yet; says so as plain trailing text. */}
          <ListRow
            leading={<StatusMark done={false} />}
            title={t('wizard.verifyChecklist.face')}
            value={t('wizard.verifyChecklist.soon')}
            disabled
          />
        </ListGroup>
      </ScrollView>

      <View style={{ paddingHorizontal: space[4], paddingBottom: space[4], paddingTop: space[3] }}>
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

/** Green filled check when done (verified = green), an empty ring when not. */
function StatusMark({ done }: { done: boolean }) {
  const theme = useTheme();
  if (!done) {
    return (
      <View
        style={{
          width: MARK_SIZE,
          height: MARK_SIZE,
          borderRadius: MARK_SIZE / 2,
          borderWidth: 1.5,
          borderColor: theme.borderControl,
        }}
      />
    );
  }
  return (
    <View
      style={{
        width: MARK_SIZE,
        height: MARK_SIZE,
        borderRadius: MARK_SIZE / 2,
        backgroundColor: theme.success,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg width={13} height={13} viewBox="0 0 24 24" fill="none">
        <Path
          d="M4 12.5 L9.5 18 L20 6.5"
          stroke={theme.surface}
          strokeWidth={3.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}
