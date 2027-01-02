import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  ListGroup,
  ListRow,
  NativeHeader,
  ScreenShell,
  Section,
  Stack,
  Text,
  VerifiedMark,
  pickInitials,
  useShellEdges,
} from '@/src/design/components';
import { SettingsGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { useTabBarInset } from '@/src/design/use-tab-bar-inset';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { isolate } from '@/src/lib/bidi';
import { governorateLabel, locationLabel } from '@/src/lib/location-labels';
import { accountTypeLabel } from '@/src/lib/producer-account-types';
import {
  getOwnProducerProfile,
  getProducerLifetimeStats,
} from '@/src/lib/producer-client';
import {
  producerVerificationRow,
  type ProducerVerificationSummary,
} from '@/src/lib/producer-verification';
import { getTalentPublicProfile } from '@/src/lib/profile-client';
import { getOwnTalentProfile } from '@/src/lib/talent-client';
import {
  parseVerificationChecks,
  verificationSummary,
  type VerificationCheckRow,
} from '@/src/lib/verification-checks';
import {
  listOwnVerifications,
  loadProducerVerificationSummaryQuietly,
} from '@/src/lib/verification-client';
import { VERIFY_PRODUCER_ROUTE } from '@/src/lib/verification-routes';
import { signOutToWelcome } from '@/src/lib/sign-out';
import { ProducerLifetimeTiles } from '@/src/screens/producer/ProducerLifetimeTiles';
import { ProducerTrustCard } from '@/src/screens/producer/ProducerTrustCard';
import { ProducerVerificationRow } from '@/src/screens/verification/ProducerVerificationRow';
import {
  PREVIEW_ON,
  PREVIEW_PARAM,
  PROFILE_EDIT_ROUTE,
  profileEditHandler,
  TALENT_PROFILE_ROUTE,
} from '@/src/screens/talent-profile/profile-routes';
import { TalentProfileView } from '@/src/screens/talent-profile/TalentProfileView';
import type { CreditView } from '@/src/shared/dto/credits';
import type {
  ProducerLifetimeStats,
  ProducerOwnView,
} from '@/src/shared/dto/producer';
import type { TalentPublicView } from '@/src/shared/dto/talent';
import { Roles } from '@/src/shared/enums';
import { useProducerAccountTypes } from '@/src/store/producer-account-types';
import { useSession } from '@/src/store/session';

// =============================================================================
// Profile tab (talent) and Account tab (producer, R-25).
// -----------------------------------------------------------------------------
// The talent's tab is the shared TalentProfileView in owner mode ("My
// profile" with the Settings bar item); while loading or failed it keeps
// the same bar. Edit profile opens from the button beside Producer preview (and from Settings). The producer's Account tab (UI/UX step 4b) has the
// large title "Account" and the Settings bar item. The company leads,
// then verification, then Your account (Company profile, View as talent,
// Saved talent, Settings), what talent see, the private facts, the work so
// far as facts (no hero metrics). Sign out lives in Settings.
// =============================================================================

type TalentLoad =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; profile: TalentPublicView };

type ProducerLoad =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; profile: ProducerOwnView };

const LOGO_SIZE = 72;
const SETTINGS_GLYPH = 22;
const TOP_EDGE = ['top'] as const;

export default function ProfileScreen() {
  const { i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const session = useSession();

  if (session.status !== 'signed-in') {
    return <ScreenShell />;
  }

  return session.pair.user.role === Roles.PRODUCER ? (
    <ProducerPane lang={lang} />
  ) : (
    <TalentPane lang={lang} />
  );
}

// =============================================================================
// Screen chrome
// =============================================================================

/**
 * The tab's bar: the large title and the Settings item. "My profile" for the
 * talent while the profile loads (TalentProfileView sets the same once it
 * shows), "Account" for the producer. Editing the company lives in Your
 * account.
 */
function AccountBar({ title }: { title: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <NativeHeader
      title={title}
      items={[
        {
          type: 'button',
          label: t('settings.title'),
          sf: 'gearshape',
          glyph: (color) => <SettingsGlyph size={SETTINGS_GLYPH} color={color} />,
          onPress: () => router.push('/settings' as never),
        },
      ]}
    />
  );
}

// =============================================================================
// Talent — My profile (talent profile phase, M2)
// =============================================================================
type OwnCredits = { items: CreditView[]; total: number };

function TalentPane({ lang }: { lang: 'en' | 'ar' }) {
  const { t } = useTranslation();
  const theme = useTheme(lang);
  const tabBar = useTabBarInset();
  const router = useRouter();
  const [load, setLoad] = useState<TalentLoad>({ status: 'loading' });
  const [credits, setCredits] = useState<OwnCredits | undefined>(undefined);
  const [refreshing, setRefreshing] = useState(false);
  // Stale-while-revalidate: once fresh data rendered, a failed refetch keeps
  // it on screen instead of flipping to an error state.
  const hasLoadedRef = useRef(false);
  // Only the newest credits request may write (a slow older reply is dropped).
  const creditsSeqRef = useRef(0);

  const load_ = useCallback(async () => {
    try {
      const profile = await getOwnTalentProfile();
      setLoad({ status: 'ready', profile });
      hasLoadedRef.current = true;
      // The ON-SET credits come with the public read of the same profile.
      // Every talent shows them: on the Acting tab, or on Overview when the
      // talent has no Acting tab (and the Reviews & credits count). Quiet:
      // until they arrive the credits section waits instead of saying
      // "nothing yet"; a failure keeps what is shown (or settles on none).
      const seq = ++creditsSeqRef.current;
      void getTalentPublicProfile(profile.id)
        .then((data) => {
          if (seq === creditsSeqRef.current) setCredits({ items: data.credits, total: data.creditsTotal });
        })
        .catch(() => {
          // Keep what is on screen; on a first load, settle on "none".
          if (seq === creditsSeqRef.current) setCredits((prev) => prev ?? { items: [], total: 0 });
        });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await signOutToWelcome(router);
        return;
      }
      if (!hasLoadedRef.current) {
        const message = apiErrorCopy(err, t, { fallbackKey: 'profile.errors.load' });
        setLoad({ status: 'error', message });
      }
    }
  }, [router, t]);

  // Fire on mount AND every time the screen regains focus (e.g. returning
  // from /profile-edit).
  useFocusEffect(
    useCallback(() => {
      void load_();
    }, [load_]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load_();
    setRefreshing(false);
  }, [load_]);

  const onEdit = useMemo(() => profileEditHandler((route) => router.push(route as never)), [router]);

  if (load.status !== 'ready') {
    return (
      <TabStateShell header={<AccountBar title={t('profile.myProfile')} />}>
        {load.status === 'loading' ? (
          <CenteredLoader color={theme.text.secondary} />
        ) : (
          <CenteredError
            message={load.message}
            onRetry={() => {
              setLoad({ status: 'loading' });
              void load_();
            }}
          />
        )}
      </TabStateShell>
    );
  }

  const profile = load.profile;

  return (
    <TalentProfileView
      profile={profile}
      mode="owner"
      credits={credits}
      // Room for the tab bar (0: the list insets itself on iOS, Android insets the tab).
      bottomInset={tabBar.overlap}
      scrollIndicatorInsets={tabBar.scrollIndicatorInsets}
      onEdit={onEdit}
      onEditProfile={() => router.push(PROFILE_EDIT_ROUTE as never)}
      // "Producer preview": the producer layout of this same profile, with no actions.
      onPreview={() =>
        router.push({
          pathname: TALENT_PROFILE_ROUTE,
          params: { id: profile.id, [PREVIEW_PARAM]: PREVIEW_ON },
        } as never)
      }
      refreshing={refreshing}
      onRefresh={() => void onRefresh()}
    />
  );
}

// =============================================================================
// Producer — R-25 Account
// =============================================================================
function ProducerPane({ lang }: { lang: 'en' | 'ar' }) {
  const { t } = useTranslation();
  const theme = useTheme(lang);
  const tabBar = useTabBarInset();
  const router = useRouter();
  const [load, setLoad] = useState<ProducerLoad>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  // Independent fetches that fall back to null: a verification or stats
  // hiccup never blocks rendering the account.
  const [checks, setChecks] = useState<VerificationCheckRow[]>([]);
  const [summary, setSummary] = useState<ProducerVerificationSummary | null>(null);
  const [stats, setStats] = useState<ProducerLifetimeStats | null>(null);
  const hasLoadedRef = useRef(false);

  const load_ = useCallback(async () => {
    try {
      const [profile, verifications, verificationSummary_, lifetime] = await Promise.all([
        getOwnProducerProfile(),
        listOwnVerifications().catch(() => []),
        // Null on a server without the summary: the row reads the checks.
        loadProducerVerificationSummaryQuietly(),
        getProducerLifetimeStats().catch(() => null),
      ]);
      setLoad({ status: 'ready', profile });
      setChecks(parseVerificationChecks(verifications));
      setSummary(verificationSummary_);
      setStats(lifetime);
      hasLoadedRef.current = true;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await signOutToWelcome(router);
        return;
      }
      if (!hasLoadedRef.current) {
        const message = apiErrorCopy(err, t, { fallbackKey: 'profile.errors.load' });
        setLoad({ status: 'error', message });
      }
    }
  }, [router, t]);

  // Re-fetch on every focus so changes saved in /producer-profile-edit
  // appear immediately when the modal closes.
  useFocusEffect(
    useCallback(() => {
      void load_();
    }, [load_]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load_();
    setRefreshing(false);
  }, [load_]);

  const onEdit = () => router.push('/producer-profile-edit' as never);
  const header = <AccountBar title={t('profile.accountTitle')} />;
  const edges = useShellEdges(TOP_EDGE);

  if (load.status !== 'ready') {
    return (
      <TabStateShell header={header}>
        {load.status === 'loading' ? (
          <CenteredLoader color={theme.text.secondary} />
        ) : (
          <CenteredError
            message={load.message}
            onRetry={() => {
              setLoad({ status: 'loading' });
              void load_();
            }}
          />
        )}
      </TabStateShell>
    );
  }

  const profile = load.profile;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {header}
      <SafeAreaView style={{ flex: 1 }} edges={edges}>
        <ScrollView
          // The large title collapses into the bar as the list scrolls.
          contentInsetAdjustmentBehavior="automatic"
          scrollIndicatorInsets={tabBar.scrollIndicatorInsets}
          contentContainerStyle={{
            paddingHorizontal: space[4],
            paddingTop: space[2],
            paddingBottom: space[16] + tabBar.overlap,
            gap: space[8],
          }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.text.secondary} />
          }
        >
          <CompanyHeader profile={profile} lang={lang} />

          <ProducerVerificationRow
            row={producerVerificationRow(
              summary,
              verificationSummary(checks, { verified: profile.verified }),
              new Date(),
              checks,
            )}
            lang={lang}
            onPress={() => router.push(VERIFY_PRODUCER_ROUTE as never)}
          />

          {/* How talent see you, then the work that happened. */}
          <ProducerTrustCard profile={profile} lang={lang} />

          {/* Where the account's parts live: the company page to edit,
              how talent see it, the bookmarked talent, the settings. */}
          <Section title={t('profile.producer.yourAccount')}>
            <ListGroup>
              <ListRow
                title={t('profile.producer.companyProfile')}
                subtitle={t('profile.producer.companyProfileSub')}
                onPress={onEdit}
              />
              <ListRow
                title={t('profile.producer.viewAsTalent')}
                subtitle={t('profile.producer.viewAsTalentSub')}
                onPress={() =>
                  router.push({
                    pathname: '/profiles/producer/[id]',
                    params: { id: profile.id },
                  } as never)
                }
              />
              <ListRow
                title={t('talentSaved.list.title')}
                onPress={() => router.push('/saved-talent' as never)}
              />
              <ListRow title={t('settings.title')} onPress={() => router.push('/settings' as never)} />
            </ListGroup>
          </Section>

          {/* The company's own facts, private ones included. The country
              and portfolio links read on View as talent, the read-only
              phone on Company profile. */}
          {profile.website || profile.contactName ? (
            <ListGroup>
              {profile.website ? (
                <ListRow kind="fact" title={t('profile.producer.website')} value={profile.website} />
              ) : null}
              {/* Round 4 set 3: the contact person — the producer's eyes only
                  (and ON-SET's), never on the public page. */}
              {profile.contactName ? (
                <ListRow
                  kind="fact"
                  title={t('profile.producer.contactPerson')}
                  value={[profile.contactName, profile.jobTitle]
                    .filter((part): part is string => Boolean(part))
                    .map(isolate)
                    .join(' · ')}
                />
              ) : null}
            </ListGroup>
          ) : null}

          <ProducerLifetimeTiles stats={stats} />
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

/** Logo, company name with the verified check, one lead line. */
function CompanyHeader({ profile, lang }: { profile: ProducerOwnView; lang: 'en' | 'ar' }) {
  const { t } = useTranslation();
  const theme = useTheme(lang);
  const { taxonomy } = useProducerAccountTypes();

  const locationText = profile.city
    ? locationLabel(profile.city, profile.governorate, lang)
    : governorateLabel(profile.governorate, lang);
  // Round 4 set 3: the account type when the list knows it, else the group.
  const typeLabel = accountTypeLabel(taxonomy, profile.accountTypeKey, lang);
  const lead = [
    typeLabel ?? t(`producerWizard.role.options.${profile.companyType}.title`),
    locationText,
    // Absent when the producer never said — "since —" reads worse than nothing.
    profile.foundedYear !== null ? t('profile.producer.foundedSince', { year: profile.foundedYear }) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={t('profile.producer.logo.empty')}
        style={{
          width: LOGO_SIZE,
          height: LOGO_SIZE,
          borderRadius: radius.md,
          overflow: 'hidden',
          backgroundColor: theme.chip,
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
          />
        ) : (
          <Text variant="title3" tone="secondary">
            {pickInitials(profile.companyName)}
          </Text>
        )}
      </View>
      <View style={{ flex: 1, gap: space[1] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
          <Text variant="title2" style={{ flexShrink: 1 }}>
            {profile.companyName}
          </Text>
          {profile.verified ? <VerifiedMark /> : null}
        </View>
        <Text variant="subhead" tone="secondary">
          {lead}
        </Text>
      </View>
    </View>
  );
}

// =============================================================================
// Loading / error states keep the tab root's bar; they sit centred.
// =============================================================================
function TabStateShell({ header, children }: { header: React.ReactNode; children: React.ReactNode }) {
  const theme = useTheme();
  const edges = useShellEdges(TOP_EDGE);
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {header}
      <SafeAreaView style={{ flex: 1 }} edges={edges}>
        {children}
      </SafeAreaView>
    </View>
  );
}

function CenteredLoader({ color }: { color: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator color={color} />
    </View>
  );
}

function CenteredError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[4] }}>
      <Stack gap={4} style={{ width: '100%', alignItems: 'center' }}>
        <Text variant="headline" align="center">
          {t('profile.errors.title')}
        </Text>
        <Text variant="callout" tone="secondary" align="center">
          {message}
        </Text>
        <Button label={t('profile.errors.retry')} variant="secondary" size="md" onPress={onRetry} />
      </Stack>
    </View>
  );
}
