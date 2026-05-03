import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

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

  const load_ = useCallback(async () => {
    try {
      const profile = await getOwnTalentProfile();
      setLoad({ status: 'ready', profile });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await clearSession();
        router.replace('/auth/phone');
        return;
      }
      const message = err instanceof ApiError ? err.message : t('profile.errors.load');
      setLoad({ status: 'error', message });
    }
  }, [router, t]);

  useEffect(() => {
    void load_();
  }, [load_]);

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
        onSignOut={onSignOut}
      />
    </ScrollView>
  );
}

function TalentBody({
  profile,
  lang,
  onEdit,
  onSignOut,
}: {
  profile: TalentPublicView;
  lang: 'en' | 'ar';
  onEdit: () => void;
  onSignOut: () => void;
}) {
  const { t } = useTranslation();
  const [showDetails, setShowDetails] = useState(false);

  const locationLabel = profile.city
    ? `${profile.city}, ${profile.governorate}`
    : profile.governorate;

  // Single quiet meta row replaces the previous stacked location/age/verified.
  const metaParts: string[] = [];
  metaParts.push(locationLabel);
  if (profile.age !== null) metaParts.push(String(profile.age));
  metaParts.push(t('profile.completenessShort', { value: profile.completeness }));

  return (
    <Stack gap={6}>
      <HeroBlock
        name={profile.displayName}
        meta={metaParts.join(' · ')}
        verified={profile.verified}
        verifiedLabel={t('profile.verified')}
      />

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

  const load_ = useCallback(async () => {
    try {
      const profile = await getOwnProducerProfile();
      setLoad({ status: 'ready', profile });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await clearSession();
        router.replace('/auth/phone');
        return;
      }
      const message = err instanceof ApiError ? err.message : t('profile.errors.load');
      setLoad({ status: 'error', message });
    }
  }, [router, t]);

  useEffect(() => {
    void load_();
  }, [load_]);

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
// =============================================================================
function HeroBlock({
  name,
  meta,
  verified,
  verifiedLabel,
}: {
  name: string;
  meta: string;
  verified: boolean;
  verifiedLabel: string;
}) {
  return (
    <View style={{ alignItems: 'center', paddingTop: space[6], paddingBottom: space[2] }}>
      <Avatar name={name} />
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

function Avatar({ name }: { name: string }) {
  const theme = useTheme();
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
  const size = 128;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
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
        {initials || '·'}
      </Text>
    </View>
  );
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
