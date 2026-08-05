import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import FunnelHeader from '@/src/components/FunnelHeader';
import { Button, Stack, Tag, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { safeBack } from '@/src/lib/safe-back';
import { SkillsAccordion } from '@/src/screens/funnel/SkillsAccordion';
import type { SkillPick } from '@/src/shared/dto/talent';
import { getFunnel, patchFunnel } from '@/src/store/funnel';
import { useSession } from '@/src/store/session';

// =============================================================================
// Funnel step 3/4 — "Your skills" accordion (adult mode only in Phase 3;
// the accordion itself is kid-capable but the kid path is unreachable).
// Continue and Skip both persist the current picks to the funnel store and
// move on to signup — skills are optional, the screen is not.
//
// Signed-in escape hatch: an authed profile-less user can land back here
// (the wizard bounces to cats when the funnel has no categories — fresh
// device, cleared storage). They already own a session, so Continue/Skip
// returns them to the wizard instead of demanding a second OTP round.
// =============================================================================

export default function FunnelSkillsScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();

  const session = useSession();

  const [skills, setSkills] = useState<SkillPick[]>([]);
  const [saving, setSaving] = useState(false);

  // Rehydrate from the funnel store — survives the RTL language-flip reload.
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
      if (session.status === 'signed-in') {
        router.replace('/talent-onboarding');
      } else {
        router.push('/auth/signup');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        <FunnelHeader step={3} onBack={() => safeBack(router, '/funnel/cats')} />

        <View style={{ paddingHorizontal: space[5], paddingTop: space[4], paddingBottom: space[4] }}>
          <Stack gap={2}>
            <Stack direction="row" gap={3} align="center">
              <Text variant="display" tone="primary">
                {t('funnel.skills.title')}
              </Text>
              <Tag label={t('funnel.skills.tagAdult')} tone="neutral" />
            </Stack>
            <Text variant="body" tone="secondary">
              {t('funnel.skills.sub')}
            </Text>
          </Stack>
        </View>

        <SkillsAccordion
          mode="adult"
          value={skills}
          onChange={(next) => {
            setSkills(next);
            // Persist every pick — the language pill reloads the bundle
            // and unsaved picks would be lost (review finding).
            void patchFunnel({ skills: next });
          }}
        />

        <View
          style={{
            paddingHorizontal: space[5],
            paddingTop: space[3],
            paddingBottom: space[6],
            gap: space[2],
          }}
        >
          <Button
            label={t('common.continue')}
            variant="primary"
            size="lg"
            fullWidth
            loading={saving}
            onPress={() => void persistAndContinue()}
          />
          <Button
            label={t('common.skip')}
            variant="ghost"
            size="md"
            fullWidth
            disabled={saving}
            onPress={() => void persistAndContinue()}
          />
        </View>
      </SafeAreaView>
    </View>
  );
}
