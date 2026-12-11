import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Button, ListGroup, ListRow, Stack, Text } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { identityVerificationStatusKey, watchIdentityVerification } from '@/src/lib/verification-status';
import { loadLatestIdentityVerification } from '@/src/lib/verification-client';
import { VERIFY_IDENTITY_START_ROUTE } from '@/src/lib/verification-routes';
import type { VerificationView } from '@/src/shared/dto/verification';
import { clearFunnel } from '@/src/store/funnel';

// =============================================================================
// Wizard step 3 — "Get verified" checklist (pilot A-12, the trust ladder).
// -----------------------------------------------------------------------------
// Email is confirmed at sign-in. Didit handles the ID and selfie together;
// the ID mark comes from the backend verdict and refreshes on every return.
// Sandbox approval is explicitly labelled as a test, never a real badge.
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
  const theme = useTheme();
  const [identity, setIdentity] = useState<VerificationView | null>(null);
  const [checking, setChecking] = useState(true);
  const [checkFailed, setCheckFailed] = useState(false);
  useFocusEffect(useCallback(() => {
    setChecking(true);
    setCheckFailed(false);
    return watchIdentityVerification(loadLatestIdentityVerification, (row) => {
      setIdentity(row);
      setChecking(false);
    }, () => {
      setCheckFailed(true);
      setChecking(false);
    });
  }, []));
  const idApproved = !checking && !checkFailed && identity?.status === 'APPROVED';
  const idSubtitle = checking ? t('common.loading')
    : checkFailed ? t('wizard.verifyChecklist.statusUnavailable')
    : identity ? t(`verifyIdentity.camera.${identityVerificationStatusKey(identity)}`)
    : t('wizard.verifyChecklist.idSub');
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
        <WithPageIllustration kind="crew-pass">
          <Stack gap={1}>
            <Text variant="title1" accessibilityRole="header">
              {t('wizard.verifyChecklist.title')}
            </Text>
            <Text variant="callout" tone="secondary">
              {t('wizard.verifyChecklist.sub')}
            </Text>
          </Stack>
        </WithPageIllustration>

        <ListGroup footer={t('wizard.verifyChecklist.whyId')}>
          {/* Email — done at sign-in code verify. */}
          <ListRow leading={<StatusMark done />} title={t('wizard.verifyChecklist.email')} />
          {/* National ID — live since ON-SET Phase 6. Optional: the finish
              CTA does not depend on it, because gating signup on an ID would
              empty the talent pool on day one. */}
          <ListRow
            leading={checking ? <ActivityIndicator color={theme.text.secondary} /> : <StatusMark done={idApproved} />}
            title={t('wizard.verifyChecklist.id')}
            subtitle={idSubtitle}
            onPress={() => router.push(VERIFY_IDENTITY_START_ROUTE as never)}
            accessibilityHint={idApproved ? undefined : t('wizard.verifyChecklist.start')}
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
