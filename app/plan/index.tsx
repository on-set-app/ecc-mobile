import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import {
  Button,
  ScreenHeader,
  ScreenShell,
  Section,
  Stack,
  Surface,
  Tag,
  Text,
} from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { PLAN_OPTIONS, planCopyKeys } from '@/src/lib/plan';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { useAccountPlan } from '@/src/screens/plan/use-account-plan';
import type { AccountPlan } from '@/src/shared/dto/plan';

// =============================================================================
// Plan (contract B4) — FREE or PRO, for talent and producers alike.
// -----------------------------------------------------------------------------
// Reached from Settings. The answer first: which plan the account is on and
// that plans cost nothing (no payment, price, receipt or trial). Then one
// card per plan with what it says; the current one carries a gold tag, the
// other one the way to switch, which leads to the confirmation step
// (plan/confirm). The plan comes from the session and is checked against
// GET /v1/me/plan on focus. In this step a plan changes nothing else in the
// app, and nothing here suggests it does.
// =============================================================================

function PlanScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const current = useAccountPlan();
  const currentName = t(planCopyKeys(current).name);

  return (
    <ScreenShell>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingHorizontal: space[4], paddingTop: space[2], paddingBottom: space[16] }}
      >
        <ScreenHeader title={t('plan.title')} onBack={() => safeBack(router, '/settings')} />
        <Text variant="callout" tone="secondary" style={{ marginTop: space[2] }}>
          {t('plan.lead', { plan: currentName })}
        </Text>
        <Section title={t('plan.chooseTitle')} style={{ marginTop: space[6] }}>
          {PLAN_OPTIONS.map((plan) => (
            <PlanCard
              key={plan}
              plan={plan}
              current={plan === current}
              onChoose={() => router.push({ pathname: '/plan/confirm', params: { plan } } as never)}
            />
          ))}
        </Section>
      </ScrollView>
    </ScreenShell>
  );
}

function PlanCard({ plan, current, onChoose }: { plan: AccountPlan; current: boolean; onChoose: () => void }) {
  const { t } = useTranslation();
  const copy = planCopyKeys(plan);
  const name = t(copy.name);
  return (
    <Surface>
      <Stack gap={3}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <Text variant="title3" accessibilityRole="header" style={{ flex: 1 }}>
            {name}
          </Text>
          {current ? <Tag label={t('plan.current')} tone="accent" /> : null}
        </View>
        <Text variant="callout" tone="secondary">
          {t(copy.body)}
        </Text>
        {current ? null : (
          <Button label={t('plan.choose', { plan: name })} variant="primary" size="md" fullWidth onPress={onChoose} />
        )}
      </Stack>
    </Surface>
  );
}

export default withAuthRoute(PlanScreen);
