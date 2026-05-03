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

import Svg, { Circle } from 'react-native-svg';

import { Button, Chip, GlassBackdrop, Stack, Surface, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { applyRtlForLocale, type AppLocale } from '@/src/i18n';
import { ApiError } from '@/src/lib/api';
import { getOwnProducerProfile } from '@/src/lib/producer-client';
import { getOwnTalentProfile } from '@/src/lib/talent-client';
import type { ProducerPublicView } from '@/src/shared/dto/producer';
import type { TalentPublicView } from '@/src/shared/dto/talent';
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

  const toggleLanguage = () => {
    const next: AppLocale = i18n.language === 'en' ? 'ar' : 'en';
    i18n.changeLanguage(next);
    applyRtlForLocale(next);
  };

  const onSignOut = async () => {
    await clearSession();
    router.replace('/auth/phone');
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
        <Pressable onPress={toggleLanguage} hitSlop={12}>
          <Text variant="label" tone="secondary">
            {t('locale.toggle')}
          </Text>
        </Pressable>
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
        router.replace('/auth/phone');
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
        meta={metaParts.join(' · ')}
        verified={profile.verified}
        verifiedLabel={t('profile.verified')}
        completeness={profile.completeness}
      />

      <CompletenessHint profile={profile} onPress={onUpload} />

      {profile.bio ? (
        <Surface padding={5} radiusKey="lg">
          <Text variant="body" tone="primary">
            {profile.bio}
          </Text>
        </Surface>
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
        <Surface padding={5} radiusKey="lg">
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
  const hasLoadedRef = useRef(false);

  const load_ = useCallback(async () => {
    try {
      const profile = await getOwnProducerProfile();
      setLoad({ status: 'ready', profile });
      hasLoadedRef.current = true;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await clearSession();
        router.replace('/auth/phone');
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
        onEdit={() => router.push('/producer-profile-edit' as never)}
        onSignOut={onSignOut}
      />
    </ScrollView>
  );
}

function ProducerBody({
  profile,
  onEdit,
  onSignOut,
}: {
  profile: ProducerPublicView;
  onEdit: () => void;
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
        <Surface padding={5} radiusKey="lg">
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
  meta,
  verified,
  verifiedLabel,
  completeness,
}: {
  name: string;
  meta: string;
  verified: boolean;
  verifiedLabel: string;
  completeness?: number;
}) {
  return (
    <View style={{ alignItems: 'center', paddingTop: space[6], paddingBottom: space[2] }}>
      {completeness !== undefined ? (
        <CompletenessAvatar name={name} completeness={completeness} />
      ) : (
        <Avatar name={name} />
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

const AVATAR_SIZE = 128;
const RING_PADDING = 8; // gap between avatar edge and ring stroke
const RING_STROKE = 4;
const RING_OUTER = AVATAR_SIZE + (RING_PADDING + RING_STROKE) * 2;

function Avatar({ name }: { name: string }) {
  const theme = useTheme();
  const initials = pickInitials(name);
  return (
    <View
      style={{
        width: AVATAR_SIZE,
        height: AVATAR_SIZE,
        borderRadius: AVATAR_SIZE / 2,
        backgroundColor: theme.accent,
        alignItems: 'center',
        justifyContent: 'center',
        // Subtle warm-ink ring — gives the gold disc a frame against the bg
        // without competing with the deep-ink initials inside.
        borderWidth: 1,
        borderColor: theme.glassBorder,
      }}
    >
      <Text variant="display" tone="onAccent" weight="700">
        {initials}
      </Text>
    </View>
  );
}

// Avatar wrapped in an arc that fills clockwise as the talent's profile
// completeness grows. Track sits in accentSoft (so it's visible but quiet);
// the progress arc uses the full brand accent. Starts at 12 o'clock.
function CompletenessAvatar({ name, completeness }: { name: string; completeness: number }) {
  const theme = useTheme();
  const initials = pickInitials(name);
  const cx = RING_OUTER / 2;
  const cy = RING_OUTER / 2;
  const r = (RING_OUTER - RING_STROKE) / 2;
  const circumference = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, completeness));
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <View
      style={{
        width: RING_OUTER,
        height: RING_OUTER,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg width={RING_OUTER} height={RING_OUTER} style={StyleSheet.absoluteFillObject}>
        <Circle cx={cx} cy={cy} r={r} stroke={theme.accentSoft} strokeWidth={RING_STROKE} fill="none" />
        <Circle
          cx={cx}
          cy={cy}
          r={r}
          stroke={theme.accent}
          strokeWidth={RING_STROKE}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${cx} ${cy})`}
        />
      </Svg>
      <View
        style={{
          width: AVATAR_SIZE,
          height: AVATAR_SIZE,
          borderRadius: AVATAR_SIZE / 2,
          backgroundColor: theme.accent,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: 1,
          borderColor: theme.glassBorder,
        }}
      >
        <Text variant="display" tone="onAccent" weight="700">
          {initials}
        </Text>
      </View>
    </View>
  );
}

function pickInitials(name: string): string {
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
  return initials || '·';
}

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
  const { t } = useTranslation();
  const theme = useTheme();
  if (profile.completeness >= 100) return null;
  const next = pickNextStep(profile);
  if (!next) return null;

  return (
    <Pressable onPress={onPress}>
      <Surface padding={4} radiusKey="md">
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
          <Text variant="h2" tone="accent" weight="700" style={{ color: theme.accent }}>
            →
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
