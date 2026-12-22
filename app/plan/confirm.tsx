import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import {
  FloatingActionBar,
  ListGroup,
  ListRow,
  ScreenHeader,
  ScreenShell,
  useFloatingActionBarInset,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { CONSENT_TICKS_FOR } from '@/src/lib/consent-ticks';
import { planCopyKeys, planOf, planParam } from '@/src/lib/plan';
import { setMyPlan } from '@/src/lib/account-client';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { ConsentTicks, useConsentTicks } from '@/src/screens/consents/ConsentTicks';
import { setSessionPlan, useSession } from '@/src/store/session';

// =============================================================================
// Confirm plan (contract B4) — the one step that changes the plan.
// -----------------------------------------------------------------------------
// The plan chosen and what it costs (nothing) as two fact rows, the
// PLAN_CONFIRMATION tick, and the switch in the floating dock, which waits
// for the tick. PUT /v1/me/plan with the tick; the answer goes into the
// session and the step is replaced by Plan updated. A refusal (suspended
// account, an old tick wording) is said in a toast and the step stays.
// Opened for the plan the account already has, it goes back to Plan.
// =============================================================================

function ConfirmPlanScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const toast = useToast();
  const session = useSession();
  const params = useLocalSearchParams<{ plan?: string }>();
  const plan = planParam(params.plan);
  const ticks = useConsentTicks(CONSENT_TICKS_FOR.plan);
  const [saving, setSaving] = useState(false);
  const barInset = useFloatingActionBarInset();
  const userId = session.status === 'signed-in' ? session.pair.user.id : null;
  const current = planOf(session.status === 'signed-in' ? session.pair.user : null);
  // Nothing to confirm: a link with no plan, one this build does not know,
  // or the plan the account is already on. Once a change is sent, the
  // session already holding the new plan is no reason to leave.
  const nothingToConfirm = !plan || (plan === current && !saving);

  useEffect(() => {
    if (nothingToConfirm) safeBack(router, '/plan');
  }, [nothingToConfirm, router]);

  if (!plan || nothingToConfirm || !userId) return <ScreenShell />;

  const name = t(planCopyKeys(plan).name);

  const onConfirm = async () => {
    if (saving || !ticks.complete) return;
    setSaving(true);
    try {
      const view = await setMyPlan({ plan, consents: ticks.consents() });
      await setSessionPlan(userId, view);
      router.replace({ pathname: '/plan/updated', params: { plan: view.plan } } as never);
    } catch (err) {
      toast.showError(apiErrorCopy(err, t, { fallbackKey: 'plan.errors.save' }));
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScreenShell>
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          scrollIndicatorInsets={barInset.scrollIndicatorInsets}
          contentContainerStyle={{
            paddingHorizontal: space[4],
            paddingTop: space[2],
            paddingBottom: barInset.contentPadding || space[8],
            gap: space[6],
          }}
        >
          <ScreenHeader title={t('plan.confirm.title')} onBack={() => safeBack(router, '/plan')} />
          <ListGroup footer={t('plan.confirm.footer')}>
            <ListRow kind="fact" title={t('plan.confirm.planLabel')} value={name} />
            <ListRow kind="fact" title={t('plan.confirm.chargeLabel')} value={t('plan.confirm.chargeValue')} />
          </ListGroup>
          <ConsentTicks ticks={ticks} disabled={saving} />
        </ScrollView>
      </ScreenShell>
      <FloatingActionBar
        primary={{
          label: t('plan.choose', { plan: name }),
          onPress: () => void onConfirm(),
          loading: saving,
          disabled: saving || !ticks.complete,
          accessibilityHint: ticks.complete ? undefined : t('consents.tickToContinue'),
        }}
      />
    </View>
  );
}

export default withAuthRoute(ConfirmPlanScreen);
