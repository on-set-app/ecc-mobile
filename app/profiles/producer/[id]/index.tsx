import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image } from 'expo-image';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';

import {
  EmptyState,
  ListGroup,
  ListRow,
  RoundButton,
  ScreenHeader,
  ScreenShell,
  Section,
  Surface,
  Text,
  VerifiedMark,
  pickInitials,
  useConfirmSheet,
} from '@/src/design/components';
import { MoreIcon } from '@/src/design/icons/MoreIcon';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { cityLabel } from '@/src/lib/location-labels';
import { accountTypeLabel } from '@/src/lib/producer-account-types';
import { getProducerPublicProfile } from '@/src/lib/profile-client';
import { isRetryableProfileLoad } from '@/src/lib/profile-load-error';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { ProducerPresenceFacts } from '@/src/screens/producer/ProducerPresenceFields';
import { ProducerTrustCard } from '@/src/screens/producer/ProducerTrustCard';
import { ProductionsPanel } from '@/src/screens/ProductionsPanel';
import { ReportSheet } from '@/src/screens/ReportSheet';
import { SocialLinksRow } from '@/src/screens/talent-profile/SocialLinksRow';
import { BlockProducerSheet } from '@/src/screens/block/BlockProducerSheet';
import { useProducerBlock } from '@/src/screens/block/useProducerBlock';
import type { ProducerPublicProfile } from '@/src/shared/dto/credits';
import { Roles } from '@/src/shared/enums';
import { useProducerAccountTypes } from '@/src/store/producer-account-types';
import { useSession } from '@/src/store/session';

// =============================================================================
// Public producer profile screen (T-09) — "is this producer legitimate?"
// -----------------------------------------------------------------------------
// No design of its own; built from the design's parts: Back and the compact
// title with the round "…" (Report, Block) trailing; the design's account
// card (the logo box, company name with the verified check, one lead line,
// the reputation as one sentence); what ON-SET checked as an inset list
// with "paid on time" as a sentence under it (never a hero metric); About;
// the links; then Productions (verified work history).
// =============================================================================

/** The design's account-card logo box. */
const LOGO_SIZE = 56;

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string; retryable: boolean }
  | { status: 'ready'; data: ProducerPublicProfile };

function ProducerPublicProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const hasLoadedRef = useRef(false);
  const confirmSheet = useConfirmSheet();
  const session = useSession();
  const isTalent = session.status === 'signed-in' && session.pair.user.role === Roles.TALENT;
  const block = useProducerBlock(id, isTalent);

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      const data = await getProducerPublicProfile(id);
      setLoad({ status: 'ready', data });
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        const message =
          apiErrorCopy(err, t, { fallbackKey: 'profile.errors.load' });
        // No reply or a 5xx: offer Try again. A 4xx answer is final.
        setLoad({ status: 'error', message, retryable: isRetryableProfileLoad(err) });
      }
    }
  }, [id, t]);

  const onRetry = () => {
    setLoad({ status: 'loading' });
    void refresh();
  };

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  // Overflow menu: Report for everyone; Block/Unblock for a talent, the
  // only side the block applies to.
  const companyName = load.status === 'ready' ? load.data.companyName : undefined;
  const openMenu = () => {
    confirmSheet.show({
      presentation: 'menu',
      title: t('block.menuTitle'),
      cancelLabel: t('common.cancel'),
      actions: [
        {
          label: t('report.openA11y'),
          variant: 'secondary',
          onPress: () => setReportOpen(true),
        },
        ...(isTalent
          ? [
              {
                label: block.blocked ? t('block.unblockCta') : t('block.blockCta'),
                variant: 'destructive' as const,
                onPress: () => block.requestToggle(companyName),
              },
            ]
          : []),
      ],
    });
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  const goBack = () => safeBack(router, '/(tabs)/explore');

  return (
    <ScreenShell>
      {id ? (
        <ReportSheet
          visible={reportOpen}
          subjectType="PRODUCER_PROFILE"
          subjectId={id}
          subjectLabel={load.status === 'ready' ? load.data.companyName : undefined}
          onClose={() => setReportOpen(false)}
        />
      ) : null}

      {isTalent ? <BlockProducerSheet {...block.sheetProps} /> : null}

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[16],
          gap: space[6],
        }}
        refreshControl={
          load.status === 'ready' ? (
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.text.secondary} />
          ) : undefined
        }
      >
        {/* Back and the title; Report and Block behind the round "…". */}
        <ScreenHeader
          title={t('profile.producer.publicTitle')}
          onBack={goBack}
          actions={
            id ? (
              <RoundButton accessibilityLabel={t('block.moreA11y')} onPress={openMenu}>
                {({ color }) => <MoreIcon size={22} color={color} />}
              </RoundButton>
            ) : undefined
          }
        />

        {load.status === 'loading' ? (
          <View style={{ paddingVertical: space[8], alignItems: 'center' }}>
            <ActivityIndicator color={theme.text.secondary} accessibilityLabel={t('common.loading')} />
          </View>
        ) : load.status === 'error' ? (
          // No reply or a 5xx: Try again. A 4xx answer is final: Back.
          <EmptyState
            message={load.message}
            action={
              load.retryable
                ? { label: t('common.retry'), onPress: onRetry }
                : { label: t('common.back'), onPress: goBack }
            }
          />
        ) : (
          <ProfileBody profile={load.data} lang={lang} />
        )}
      </ScrollView>
    </ScreenShell>
  );
}

// =============================================================================

function ProfileBody({
  profile,
  lang,
}: {
  profile: ProducerPublicProfile;
  lang: 'en' | 'ar';
}) {
  const { t } = useTranslation();
  const theme = useTheme(lang);
  const { taxonomy } = useProducerAccountTypes();

  // Round 4 set 3: the account type from the cached list; an unknown key
  // falls back to the set-2 group line.
  const lead = [
    accountTypeLabel(taxonomy, profile.accountTypeKey, lang) ??
      t(`profile.companyTypes.${profile.companyType}`, { defaultValue: profile.companyType }),
    cityLabel(profile.city, lang),
    t('profile.memberSince', { year: formatYear(profile.memberSince) }),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      {/* The design's account card: the logo box, the name with its check,
          one lead line, and the reputation once the first rating lands. */}
      <Surface padding={4} style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
        <View
          style={{
            width: LOGO_SIZE,
            height: LOGO_SIZE,
            borderRadius: radius.icon,
            overflow: 'hidden',
            backgroundColor: theme.text.primary,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {profile.logoUrl ? (
            <Image
              source={{ uri: profile.logoUrl }}
              style={{ width: '100%', height: '100%' }}
              contentFit="cover"
              cachePolicy="memory-disk"
              accessibilityLabel={profile.companyName}
            />
          ) : (
            <Text variant="headline" style={{ color: theme.bg }}>
              {pickInitials(profile.companyName)}
            </Text>
          )}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
            <Text variant="title2" accessibilityRole="header" uiDirection style={{ flexShrink: 1 }}>
              {profile.companyName}
            </Text>
            {profile.verified ? <VerifiedMark /> : null}
          </View>
          <Text variant="footnote" tone="secondary">
            {lead}
          </Text>
          {profile.ratingCount > 0 && profile.ratingAvg !== null ? (
            <Text variant="footnote" tone="secondary">
              {t('profile.ratedBy', {
                avg: profile.ratingAvg.toFixed(1),
                count: profile.ratingCount,
              })}
            </Text>
          ) : null}
        </View>
      </Surface>

      {/* What the platform checked (ON-SET Phase 6), paid on time as the
          sentence under it. */}
      <ProducerTrustCard profile={profile} lang={lang} audience="viewer" />

      {profile.about ? (
        <Section title={t('producerWizard.about.label')}>
          <Surface padding={4}>
            <Text variant="body" uiDirection>
              {profile.about}
            </Text>
          </Surface>
        </Section>
      ) : null}

      {profile.website ? (
        <ListGroup>
          <ListRow kind="fact" title={t('profile.producer.website')} value={profile.website} />
        </ListGroup>
      ) : null}

      {/* UX phase B3b: country and portfolio links, where the server sends them. */}
      <ProducerPresenceFacts country={profile.country} portfolioLinks={profile.portfolioLinks} />

      <SocialLinksRow links={profile.socialLinks ?? []} />

      {/* Productions — verified work history */}
      <ProductionsPanel productions={profile.productions} total={profile.productionsTotal} />
    </>
  );
}

// =============================================================================

/** The year alone ("Member since 2024"); digits stay Western in both locales. */
function formatYear(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : String(date.getFullYear());
}

export default withAuthRoute(ProducerPublicProfileScreen);
