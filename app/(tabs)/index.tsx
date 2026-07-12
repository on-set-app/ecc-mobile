import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import {
  Avatar,
  Button,
  Chip,
  CompletenessAvatar,
  GlassBackdrop,
  Stack,
  Surface,
  Text,
  VoiceSamplePlayer,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { applyRtlAndMaybeReload, type AppLocale } from '@/src/i18n';
import { forwardArrow } from '@/src/i18n/glyphs';
import { ApiError } from '@/src/lib/api';
import { getOwnProducerProfile } from '@/src/lib/producer-client';
import { getOwnTalentProfile } from '@/src/lib/talent-client';
import { listOwnVerifications } from '@/src/lib/verification-client';
import type { ProducerPublicView } from '@/src/shared/dto/producer';
import type { TalentPublicView, VoiceSample } from '@/src/shared/dto/talent';
import type { VerificationView } from '@/src/shared/dto/verification';
import { Roles } from '@/src/shared/enums';
import { clearSession, useSession } from '@/src/store/session';

type TalentLoad =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; profile: TalentPublicView };

type ProducerLoad =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; profile: ProducerPublicView };

export default function ProfileScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const session = useSession();
  const router = useRouter();

  const toggleLanguage = async () => {
    const next: AppLocale = i18n.language === 'en' ? 'ar' : 'en';
    await i18n.changeLanguage(next);
    // Bridge-level RTL flip + JS reload (when direction changed) — without
    // the reload, Yoga keeps the previous layout direction even though the
    // text content updates. The helper handles both Expo Go (DevSettings)
    // and production (expo-updates) environments.
    await applyRtlAndMaybeReload(next);
  };

  const onSignOut = async () => {
    await clearSession();
    router.replace('/role-splash');
  };

  if (session.status !== 'signed-in') {
    return <GlassBackdrop intensity="none" />;
  }

  const isProducer = session.pair.user.role === Roles.PRODUCER;

  return (
    <GlassBackdrop>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingHorizontal: space[5],
          paddingTop: space[2],
          paddingBottom: space[3],
        }}
      >
        <Text variant="label" tone="tertiary">
          {t('profile.header')}
        </Text>
        {/* Language toggle hidden for now — surfaces in Settings later
            once we have a stable settings screen. The handler is kept
            so future re-enabling is one line. */}
        {/* <Pressable onPress={toggleLanguage} hitSlop={12}>
          <Text variant="label" tone="secondary">
            {t('locale.toggle')}
          </Text>
        </Pressable> */}
      </View>

      {isProducer ? (
        <ProducerPane lang={lang} onSignOut={onSignOut} />
      ) : (
        <TalentPane lang={lang} onSignOut={onSignOut} />
      )}
    </GlassBackdrop>
  );
}

// =============================================================================
// Talent
// =============================================================================
function TalentPane({ lang, onSignOut }: { lang: 'en' | 'ar'; onSignOut: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme(lang);
  const router = useRouter();
  const [load, setLoad] = useState<TalentLoad>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  // Tracks whether we've ever rendered fresh data. Subsequent fetches that
  // fail leave the existing data on screen instead of flipping to an error
  // state — typical pattern: stale-while-revalidate.
  const hasLoadedRef = useRef(false);

  const load_ = useCallback(async () => {
    try {
      const profile = await getOwnTalentProfile();
      setLoad({ status: 'ready', profile });
      hasLoadedRef.current = true;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await clearSession();
        router.replace('/role-splash');
        return;
      }
      if (!hasLoadedRef.current) {
        const message = err instanceof ApiError ? err.message : t('profile.errors.load');
        setLoad({ status: 'error', message });
      }
      // else: silently keep the previously-rendered profile.
    }
  }, [router, t]);

  // Fire on mount AND every time the screen regains focus (e.g. returning
  // from /profile-edit). Keeps the home in sync with backend updates.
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

  if (load.status === 'loading') return <CenteredLoader theme={theme} />;
  if (load.status === 'error')
    return (
      <CenteredError
        message={load.message}
        onRetry={() => {
          setLoad({ status: 'loading' });
          void load_();
        }}
      />
    );

  return (
    <ScrollView
      contentContainerStyle={{ paddingHorizontal: space[5], paddingBottom: space[16] }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />
      }
    >
      <TalentBody
        profile={load.profile}
        lang={lang}
        onEdit={() => router.push('/profile-edit' as never)}
        onUpload={() => router.push('/profile-edit' as never)}
        onSignOut={onSignOut}
      />
    </ScrollView>
  );
}

function TalentBody({
  profile,
  lang,
  onEdit,
  onUpload,
  onSignOut,
}: {
  profile: TalentPublicView;
  lang: 'en' | 'ar';
  onEdit: () => void;
  onUpload: () => void;
  onSignOut: () => void;
}) {
  const { t } = useTranslation();
  const [showDetails, setShowDetails] = useState(false);

  const locationLabel = profile.city
    ? `${profile.city}, ${profile.governorate}`
    : profile.governorate;

  // Quiet meta row — completeness moved to the ring around the avatar so
  // it stops competing with location/age for attention.
  const metaParts: string[] = [];
  metaParts.push(locationLabel);
  if (profile.age !== null) metaParts.push(String(profile.age));

  return (
    <Stack gap={6}>
      <HeroBlock
        name={profile.displayName}
        photoUrl={profile.primaryPhotoUrl}
        meta={metaParts.join(' · ')}
        verified={profile.verified}
        verifiedLabel={t('profile.verified')}
        completeness={profile.completeness}
      />

      <CompletenessHint profile={profile} onPress={onUpload} />

      {profile.bio ? (
        <Surface padding={5} radiusKey="lg" variant="solid">
          <Text variant="body" tone="primary">
            {profile.bio}
          </Text>
        </Surface>
      ) : null}

      {profile.voiceSamples.length > 0 ? (
        <VoiceSampleStrip samples={profile.voiceSamples} />
      ) : null}

      <Pressable onPress={() => setShowDetails((s) => !s)} hitSlop={4}>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingVertical: space[2],
          }}
        >
          <Text variant="label" tone="secondary" weight="600">
            {showDetails ? t('profile.hideDetails') : t('profile.showDetails')}
          </Text>
          <Text variant="label" tone="accent" weight="600">
            {showDetails ? '−' : '+'}
          </Text>
        </View>
      </Pressable>

      {showDetails ? (
        <Surface padding={5} radiusKey="lg" variant="solid">
          <Stack gap={4}>
            <DetailGroup
              label={t('profile.sections.categories')}
              values={profile.categories.map((c) => t(`wizard.categories.options.${c}`))}
            />
            {profile.skills.length > 0 ? (
              <DetailGroup
                label={t('profile.sections.skills')}
                values={profile.skills.map((s) => s.replace(/_/g, ' '))}
              />
            ) : null}
            {profile.languages.length > 0 || profile.dialects.length > 0 ? (
              <DetailGroup
                label={t('profile.sections.languages')}
                values={[
                  ...profile.languages,
                  ...profile.dialects.map((d) => t(`wizard.skills.dialects.${d}`)),
                ]}
              />
            ) : null}
            {profile.heightCm !== null ? (
              <DetailRow
                label={t('profile.sections.height')}
                value={t('profile.heightCm', { value: profile.heightCm })}
              />
            ) : null}
          </Stack>
        </Surface>
      ) : null}

      <Button
        label={t('profile.edit')}
        variant="primary"
        size="lg"
        fullWidth
        onPress={onEdit}
      />

      <Pressable onPress={onSignOut} hitSlop={12} style={{ alignItems: 'center', paddingTop: space[3] }}>
        <Text variant="label" tone="tertiary">
          {t('common.signOut')}
        </Text>
      </Pressable>
    </Stack>
  );
}

// =============================================================================
// Producer
// =============================================================================
function ProducerPane({ lang, onSignOut }: { lang: 'en' | 'ar'; onSignOut: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme(lang);
  const router = useRouter();
  const [load, setLoad] = useState<ProducerLoad>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  // Latest verification state — independent fetch so a verification API
  // hiccup never blocks rendering the profile.
  const [latestVerification, setLatestVerification] = useState<VerificationView | null>(null);
  const hasLoadedRef = useRef(false);

  const load_ = useCallback(async () => {
    try {
      const [profile, verifications] = await Promise.all([
        getOwnProducerProfile(),
        listOwnVerifications().catch(() => [] as VerificationView[]),
      ]);
      setLoad({ status: 'ready', profile });
      setLatestVerification(verifications[0] ?? null);
      hasLoadedRef.current = true;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await clearSession();
        router.replace('/role-splash');
        return;
      }
      if (!hasLoadedRef.current) {
        const message = err instanceof ApiError ? err.message : t('profile.errors.load');
        setLoad({ status: 'error', message });
      }
      // else: silently keep the previously-rendered profile.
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

  if (load.status === 'loading') return <CenteredLoader theme={theme} />;
  if (load.status === 'error')
    return (
      <CenteredError
        message={load.message}
        onRetry={() => {
          setLoad({ status: 'loading' });
          void load_();
        }}
      />
    );

  return (
    <ScrollView
      contentContainerStyle={{ paddingHorizontal: space[5], paddingBottom: space[16] }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />
      }
    >
      <ProducerBody
        profile={load.profile}
        latestVerification={latestVerification}
        onEdit={() => router.push('/producer-profile-edit' as never)}
        onVerify={() => router.push('/verify-producer' as never)}
        onSignOut={onSignOut}
      />
    </ScrollView>
  );
}

function ProducerBody({
  profile,
  latestVerification,
  onEdit,
  onVerify,
  onSignOut,
}: {
  profile: ProducerPublicView;
  latestVerification: VerificationView | null;
  onEdit: () => void;
  onVerify: () => void;
  onSignOut: () => void;
}) {
  const { t } = useTranslation();
  const [showDetails, setShowDetails] = useState(false);

  const locationLabel = profile.city
    ? `${profile.city}, ${profile.governorate}`
    : profile.governorate;

  const meta = [
    t(`producerWizard.role.options.${profile.companyType}.title`),
    locationLabel,
  ].join(' · ');

  return (
    <Stack gap={6}>
      <HeroBlock
        name={profile.companyName}
        meta={meta}
        verified={profile.verified}
        verifiedLabel={t('profile.verified')}
      />

      <VerificationCard
        verified={profile.verified}
        latest={latestVerification}
        onPress={onVerify}
      />

      <Pressable onPress={() => setShowDetails((s) => !s)} hitSlop={4}>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingVertical: space[2],
          }}
        >
          <Text variant="label" tone="secondary" weight="600">
            {showDetails ? t('profile.hideDetails') : t('profile.showDetails')}
          </Text>
          <Text variant="label" tone="accent" weight="600">
            {showDetails ? '−' : '+'}
          </Text>
        </View>
      </Pressable>

      {showDetails ? (
        <Surface padding={5} radiusKey="lg" variant="solid">
          <Stack gap={4}>
            {profile.website ? (
              <DetailRow label={t('profile.producer.website')} value={profile.website} />
            ) : null}
            <DetailRow
              label={t('profile.producer.status')}
              value={
                profile.verified
                  ? t('profile.producer.verifiedBody')
                  : t('profile.producer.pendingBody')
              }
            />
          </Stack>
        </Surface>
      ) : null}

      <Button
        label={t('profile.edit')}
        variant="primary"
        size="lg"
        fullWidth
        onPress={onEdit}
      />

      <Pressable onPress={onSignOut} hitSlop={12} style={{ alignItems: 'center', paddingTop: space[3] }}>
        <Text variant="label" tone="tertiary">
          {t('common.signOut')}
        </Text>
      </Pressable>
    </Stack>
  );
}

// =============================================================================
// Hero block — shared by talent + producer.
// One big avatar in saturated brass, display-type name, single meta line.
// Verified tick inline (not a separate chip), so the hero stays uncluttered.
// When `completeness` is provided (talent), the avatar is wrapped in a
// progress ring — single iconic visual that makes "complete your profile"
// a built-in part of identity rather than a separate dashboard card.
// =============================================================================
function HeroBlock({
  name,
  photoUrl,
  meta,
  verified,
  verifiedLabel,
  completeness,
}: {
  name: string;
  /** Headshot URL — replaces the brass-initials disc when present. */
  photoUrl?: string | null;
  meta: string;
  verified: boolean;
  verifiedLabel: string;
  completeness?: number;
}) {
  return (
    <View style={{ alignItems: 'center', paddingTop: space[6], paddingBottom: space[2] }}>
      {completeness !== undefined ? (
        <CompletenessAvatar name={name} photoUrl={photoUrl} completeness={completeness} />
      ) : (
        <Avatar name={name} photoUrl={photoUrl} />
      )}
      <View style={{ height: space[5] }} />
      <Text variant="display" tone="primary" align="center">
        {name}
      </Text>
      <View style={{ height: space[2] }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
        <Text variant="body" tone="secondary" align="center">
          {meta}
        </Text>
        {verified ? <VerifiedDot label={verifiedLabel} /> : null}
      </View>
    </View>
  );
}

// Avatar + CompletenessAvatar live in src/design/components/Avatar.tsx now
// so profile-edit (and future cards) can reuse the same look. They accept
// an optional photoUrl and render the headshot when present, falling back
// to deep-ink initials over saturated brass when not.

// Small inline gold-emerald dot signaling verified status — fits next to
// the meta line without adding a chip. Becomes high-leverage once producer
// verification ships (see Sprint 2C).
function VerifiedDot({ label }: { label: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <View
        style={{
          width: 8,
          height: 8,
          borderRadius: 4,
          backgroundColor: theme.verified,
        }}
      />
      <Text variant="caption" tone="secondary" weight="600">
        {label}
      </Text>
    </View>
  );
}

// =============================================================================
// VoiceSampleStrip — talent home surface for tap-to-play voice samples.
// Renders a horizontal-wrapping row of compact dialect chips, each one a
// VoiceSamplePlayer. The dialect-aware moat from the strategy doc made
// visible: producers casting for a Khaleeji role can hear the talent's
// Khaleeji sample with one tap.
// =============================================================================
function VoiceSampleStrip({ samples }: { samples: readonly VoiceSample[] }) {
  const { t } = useTranslation();
  return (
    <Surface padding={4} radiusKey="lg" variant="solid">
      <Stack gap={3}>
        <Text variant="caption" tone="tertiary" weight="600" style={{ letterSpacing: 0.6 }}>
          {t('voice.sectionLabel').toUpperCase()}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {samples.map((s) => (
            <VoiceSamplePlayer
              key={s.dialect}
              url={s.url}
              label={t(`wizard.skills.dialects.${s.dialect}`)}
              durationMs={s.durationMs}
            />
          ))}
        </View>
      </Stack>
    </Surface>
  );
}

// =============================================================================
// VerificationCard — producer-only trust state surface.
// -----------------------------------------------------------------------------
// Renders one of four states based on the latest verification + the
// profile.verified flag:
//   - profile.verified true       → null (the verified dot already shows in HeroBlock)
//   - latest === null             → "Verify your account →" CTA
//   - latest.status === 'PENDING' → "Pending review · {age}"
//   - latest.status === 'REJECTED'→ "Try again" + reason
// Tap routes to /verify-producer.
// =============================================================================
function VerificationCard({
  verified,
  latest,
  onPress,
}: {
  verified: boolean;
  latest: VerificationView | null;
  onPress: () => void;
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  // RTL-aware "go to" affordance — forwardArrow returns '→' in EN, '←' in AR.
  const arrow = forwardArrow(i18n.language === 'en' ? 'en' : 'ar');

  if (verified) return null;

  // Pending: show status, not actionable (admin must act).
  if (latest?.status === 'PENDING') {
    return (
      <Surface padding={4} radiusKey="md" variant="solid">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <View style={{ flex: 1 }}>
            <Text variant="caption" tone="accent" weight="600" style={{ letterSpacing: 0.6 }}>
              {t('verification.statusPendingLabel').toUpperCase()}
            </Text>
            <View style={{ height: 4 }} />
            <Text variant="body" tone="primary" weight="600">
              {t('verification.pending')}
            </Text>
          </View>
        </View>
      </Surface>
    );
  }

  // Rejected: show reason + retry CTA.
  if (latest?.status === 'REJECTED') {
    return (
      <Pressable onPress={onPress}>
        <Surface padding={4} radiusKey="md" variant="solid">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
            <View style={{ flex: 1 }}>
              <Text variant="caption" tone="danger" weight="600" style={{ letterSpacing: 0.6 }}>
                {t('verification.statusRejectedLabel').toUpperCase()}
              </Text>
              <View style={{ height: 4 }} />
              <Text variant="body" tone="primary" weight="600">
                {t('verification.tryAgain')}
              </Text>
              {latest.rejectionReason ? (
                <Text variant="caption" tone="secondary" style={{ marginTop: space[1] }}>
                  {latest.rejectionReason}
                </Text>
              ) : null}
            </View>
            <Text
              variant="h2"
              tone="accent"
              weight="700"
              // Override lineHeight to match the sibling body (24) so the
              // arrow glyph sits on the same baseline as the label column.
              // Without this, h2's default lh of 30 floats the arrow up.
              style={{ color: theme.accent, lineHeight: 24 }}
            >
              {arrow}
            </Text>
          </View>
        </Surface>
      </Pressable>
    );
  }

  // Default (no submission yet): primary CTA to verify.
  return (
    <Pressable onPress={onPress}>
      <Surface padding={4} radiusKey="md" variant="solid">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <View style={{ flex: 1 }}>
            <Text variant="caption" tone="accent" weight="600" style={{ letterSpacing: 0.6 }}>
              {t('verification.statusUnverifiedLabel').toUpperCase()}
            </Text>
            <View style={{ height: 4 }} />
            <Text variant="body" tone="primary" weight="600">
              {t('verification.verifyCta')}
            </Text>
            <Text variant="caption" tone="secondary" style={{ marginTop: space[1] }}>
              {t('verification.verifyHint')}
            </Text>
          </View>
          <Text
            variant="h2"
            tone="accent"
            weight="700"
            style={{ color: theme.accent, lineHeight: 24 }}
          >
            {arrow}
          </Text>
        </View>
      </Surface>
    </Pressable>
  );
}

// =============================================================================
// Completeness hint — single tappable card shown only when the profile is
// not yet 100% complete. Picks the highest-leverage missing field and
// suggests it. Tap routes to profile-edit. Disappears at 100%.
// -----------------------------------------------------------------------------
// Field priority is aligned with the backend's completeness weights
// (see ecc-backend/src/modules/talent/helpers/completeness.ts):
//   primary photo (20pts) > bio (10) > skills (10) > height (5)
// =============================================================================
type NextStep = 'photo' | 'bio' | 'skills' | 'height';

function pickNextStep(profile: TalentPublicView): NextStep | null {
  if (!profile.primaryPhotoUrl) return 'photo';
  if (!profile.bio) return 'bio';
  if (profile.skills.length < 3) return 'skills';
  if (profile.heightCm === null) return 'height';
  return null;
}

function CompletenessHint({
  profile,
  onPress,
}: {
  profile: TalentPublicView;
  onPress: () => void;
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  // RTL-aware "go to" arrow.
  const arrow = forwardArrow(i18n.language === 'en' ? 'en' : 'ar');
  if (profile.completeness >= 100) return null;
  const next = pickNextStep(profile);
  if (!next) return null;

  return (
    <Pressable onPress={onPress}>
      <Surface padding={4} radiusKey="md" variant="solid">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <View style={{ flex: 1 }}>
            <Text variant="caption" tone="accent" weight="600" style={{ letterSpacing: 0.6 }}>
              {t('profile.completenessHint.label', { value: profile.completeness }).toUpperCase()}
            </Text>
            <View style={{ height: 4 }} />
            <Text variant="body" tone="primary" weight="600">
              {t(`profile.completenessHint.${next}`)}
            </Text>
          </View>
          <Text
            variant="h2"
            tone="accent"
            weight="700"
            style={{ color: theme.accent, lineHeight: 24 }}
          >
            {arrow}
          </Text>
        </View>
      </Surface>
    </Pressable>
  );
}

// =============================================================================
// Detail rows
// =============================================================================
function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <Stack gap={1}>
      <Text variant="caption" tone="tertiary" weight="500" style={{ letterSpacing: 0.6 }}>
        {label.toUpperCase()}
      </Text>
      <Text variant="body" tone="primary">
        {value}
      </Text>
    </Stack>
  );
}

function DetailGroup({ label, values }: { label: string; values: string[] }) {
  return (
    <Stack gap={2}>
      <Text variant="caption" tone="tertiary" weight="500" style={{ letterSpacing: 0.6 }}>
        {label.toUpperCase()}
      </Text>
      <View style={styles.chipWrap}>
        {values.map((v) => (
          <Chip key={v} label={v} size="sm" disabled />
        ))}
      </View>
    </Stack>
  );
}

// =============================================================================
// Loaders / errors
// =============================================================================
function CenteredLoader({ theme }: { theme: { accent: string } }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator color={theme.accent} />
    </View>
  );
}

function CenteredError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: space[5],
      }}
    >
      <Stack gap={4} style={{ width: '100%', alignItems: 'center' }}>
        <Text variant="h3" tone="primary" align="center">
          {t('profile.errors.title')}
        </Text>
        <Text variant="body" tone="secondary" align="center">
          {message}
        </Text>
        <Button label={t('profile.errors.retry')} variant="primary" size="md" onPress={onRetry} />
      </Stack>
    </View>
  );
}

const styles = StyleSheet.create({
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});
