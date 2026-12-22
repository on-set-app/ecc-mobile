import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import FunnelHeader, { useSignupSteps } from '@/src/components/FunnelHeader';
import { Button, KeyboardAvoider, Stack, Text } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import {
  SIGNED_OUT_ENTRY_ROUTE,
  TALENT_FUNNEL_ROUTES,
  TALENT_ONBOARDING_ROUTE,
} from '@/src/lib/auth-routes';
import { safeBack } from '@/src/lib/safe-back';
import { SkillsAccordion } from '@/src/screens/funnel/SkillsAccordion';
import type { SkillPick } from '@/src/shared/dto/talent';
import { getFunnel, patchFunnel } from '@/src/store/funnel';
import { useSession } from '@/src/store/session';

// =============================================================================
// Your skills (A-04) — step 3 of the talent sign-up bar (adult mode only; the
// accordion itself is kid-capable but the kid path is unreachable).
// -----------------------------------------------------------------------------
// ON-SET 2 (pilot A-04): Back leading, "Skip" as plain text trailing in the
// bar, title + sub scrolling with the list, and a footer with the running
// count leading and one Continue trailing. Continue and Skip both persist
// the current picks to the funnel store and move on to the profile wizard —
// skills are optional, the screen is not.
//
// Round 4 set 2: the account exists by now (email → code → account type →
// name → categories → here), so Continue/Skip opens the profile wizard. A
// signed-out visitor (an old link) has no account to attach the picks to:
// the signed-out entry.
// =============================================================================

export default function FunnelSkillsScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const steps = useSignupSteps('skills');

  const session = useSession();

  const [skills, setSkills] = useState<SkillPick[]>([]);
  const [saving, setSaving] = useState(false);

  // Rehydrate from the funnel store (picks survive leaving and coming back).
  useEffect(() => {
    let cancelled = false;
    void getFunnel().then((funnel) => {
      if (!cancelled && funnel.skills.length > 0) setSkills(funnel.skills);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const persistAndContinue = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await patchFunnel({ skills });
      router.replace(TALENT_ONBOARDING_ROUTE);
    } finally {
      setSaving(false);
    }
  };

  if (session.status === 'signed-out') return <Redirect href={SIGNED_OUT_ENTRY_ROUTE as never} />;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        <FunnelHeader
          onBack={() => safeBack(router, TALENT_FUNNEL_ROUTES.Cats)}
          trailing={{
            label: t('common.skip'),
            onPress: () => void persistAndContinue(),
            disabled: saving,
          }}
          steps={steps}
        />

        {/* The keyboard rule: the list shrinks above the keyboard and the
            footer rides on it (DESIGN.md, Keyboard). */}
        <KeyboardAvoider>
        <SkillsAccordion
          mode="adult"
          value={skills}
          showSummary={false}
          header={
            <View style={{ paddingTop: space[5] }}>
              <WithPageIllustration kind="prop-trunk">
                <Stack gap={1}>
                  <Text variant="title1" accessibilityRole="header">
                    {t('funnel.skills.title')}
                  </Text>
                  <Text variant="callout" tone="secondary">
                    {t('funnel.skills.sub')}
                  </Text>
                </Stack>
              </WithPageIllustration>
            </View>
          }
          onChange={(next) => {
            setSkills(next);
            // Persist every pick so leaving the funnel (or the app) keeps
            // them (review finding).
            void patchFunnel({ skills: next });
          }}
        />

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: space[3],
            paddingHorizontal: space[4],
            paddingTop: space[3],
            paddingBottom: space[4],
          }}
        >
          <Text
            variant="footnote"
            tone="secondary"
            tabular
            style={{ flex: 1 }}
            accessibilityLiveRegion="polite"
          >
            {t('funnel.skills.count', { count: skills.length })}
          </Text>
          <Button
            label={t('common.continue')}
            variant="primary"
            size="lg"
            loading={saving}
            onPress={() => void persistAndContinue()}
          />
        </View>
        </KeyboardAvoider>
      </SafeAreaView>
    </View>
  );
}
