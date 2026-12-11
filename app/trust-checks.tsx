import { Stack as RouterStack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, View } from 'react-native';

import {
  ListGroup,
  ListRow,
  SheetHeader,
  Text,
} from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { formatDayYear } from '@/src/lib/date-format';
import { getTalentPublicProfile } from '@/src/lib/profile-client';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { getOwnTalentProfile } from '@/src/lib/talent-client';
import { VERIFY_IDENTITY_ROUTE } from '@/src/lib/verification-routes';
import {
  TRUST_COMPLETENESS_MIN,
  trustChecks,
  trustChecksDone,
  type TrustCheck,
} from '@/src/lib/trust-checks';
import { TRUST_LADDER_MAX } from '@/src/shared/constants/trust';
import type { TalentPublicView } from '@/src/shared/dto/talent';

// =============================================================================
// P-12 Trust checks — what "3 of 4 checks done" means.
// -----------------------------------------------------------------------------
// A read-only sheet (modal grammar: Done only, no Cancel). Opened from the
// count under a talent's name: the owner's Profile (no `id`) and a
// producer's view of a talent (`?id=`). The text is identical wherever it
// opens; the count equals the server's verifiedCount (src/lib/trust-checks).
//
// Each check is a row with its state in words ("Done 12 Oct", "Not yet").
// For the OWNER an open check drills into the action that closes it (ID →
// /verify-identity, profile → /profile-complete); viewers get no action
// (story AC). One footnote says what each check means to producers. No
// percentage, no score, and the phone is not presented as a check because
// it is never SMS-verified.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; profile: TalentPublicView };

function TrustChecksScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const isOwner = !id;
  const [load, setLoad] = useState<Load>({ status: 'loading' });

  // State is set only in the request's callbacks; a stale reply after
  // unmount is dropped.
  useEffect(() => {
    let active = true;
    (id ? getTalentPublicProfile(id) : getOwnTalentProfile())
      .then((profile) => {
        if (active) setLoad({ status: 'ready', profile });
      })
      .catch((err: unknown) => {
        if (active) {
          setLoad({ status: 'error', message: apiErrorCopy(err, t, { fallbackKey: 'profile.errors.load' }) });
        }
      });
    return () => {
      active = false;
    };
  }, [id, t]);

  const close = () => safeBack(router, '/(tabs)/me');

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {/* Present as a sheet even when the root stack has no entry for it. */}
      <RouterStack.Screen options={{ presentation: 'modal' }} />
      <SheetHeader
        title={t('profile.trustChecks.title')}
        rightAction={{ label: t('common.done'), emphasized: true, onPress: close }}
      />
      {load.status === 'loading' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      ) : load.status === 'error' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[4] }}>
          <Text variant="callout" tone="secondary" align="center">
            {load.message}
          </Text>
        </View>
      ) : (
        <TrustChecksBody profile={load.profile} isOwner={isOwner} lang={lang} />
      )}
    </View>
  );
}

function TrustChecksBody({
  profile,
  isOwner,
  lang,
}: {
  profile: TalentPublicView;
  isOwner: boolean;
  lang: 'en' | 'ar';
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const checks = trustChecks(profile);

  // Only the owner can act, and only on a check they can close themselves.
  const actionFor = (check: TrustCheck): (() => void) | undefined => {
    if (!isOwner || check.done) return undefined;
    if (check.key === 'id') return () => router.push(VERIFY_IDENTITY_ROUTE as never);
    if (check.key === 'profile') return () => router.push('/profile-complete' as never);
    return undefined;
  };

  const stateFor = (check: TrustCheck): string =>
    !check.done
      ? t('profile.trustChecks.notYet')
      : check.doneAt
        ? t('profile.trustChecks.doneOn', { date: formatDayYear(check.doneAt, lang) })
        : t('profile.trustChecks.done');

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{
        paddingHorizontal: space[4],
        paddingTop: space[4],
        paddingBottom: space[16],
        gap: space[6],
      }}
    >
      {/* The answer first, as a sentence. */}
      <WithPageIllustration kind="production-papers">
        <Text variant="title3" accessibilityRole="header">
          {t('profile.checksDone', { n: trustChecksDone(checks), max: TRUST_LADDER_MAX })}
        </Text>
      </WithPageIllustration>

      <ListGroup footer={t('profile.trustChecks.footer', { min: TRUST_COMPLETENESS_MIN })}>
        {checks.map((check) => {
          const onPress = actionFor(check);
          return (
            <ListRow
              key={check.key}
              title={t(`profile.trustChecks.${check.key}`)}
              value={stateFor(check)}
              onPress={onPress}
            />
          );
        })}
      </ListGroup>
    </ScrollView>
  );
}

export default withAuthRoute(TrustChecksScreen);
