import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { Button, Chip, Stack, Surface, Text } from '@/src/design/components';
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
  const theme = useTheme(lang);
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
    return <View style={{ flex: 1, backgroundColor: theme.bg }} />;
  }

  const isProducer = session.pair.user.role === Roles.PRODUCER;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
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
        <Text variant="label" tone="secondary">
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
    </SafeAreaView>
  );
}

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
      const message =
        err instanceof ApiError ? err.message : t('profile.errors.load');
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

  if (load.status === 'loading') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={theme.accent} />
      </View>
    );
  }
  if (load.status === 'error') {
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
            {load.message}
          </Text>
          <Button
            label={t('profile.errors.retry')}
            variant="primary"
            size="md"
            onPress={() => {
              setLoad({ status: 'loading' });
              void load_();
            }}
          />
        </Stack>
      </View>
    );
  }
  return (
    <ScrollView
      contentContainerStyle={{
        paddingHorizontal: space[5],
        paddingBottom: space[16],
      }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />
      }
    >
      <TalentBody
        profile={load.profile}
        lang={lang}
        onEdit={() => router.push('/profile-edit' as never)}
      />
      <View style={{ height: space[8] }} />
      <Button
        label={t('common.signOut')}
        variant="secondary"
        size="md"
        fullWidth
        onPress={onSignOut}
      />
    </ScrollView>
  );
}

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

  if (load.status === 'loading') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={theme.accent} />
      </View>
    );
  }
  if (load.status === 'error') {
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
            {load.message}
          </Text>
          <Button
            label={t('profile.errors.retry')}
            variant="primary"
            size="md"
            onPress={() => {
              setLoad({ status: 'loading' });
              void load_();
            }}
          />
        </Stack>
      </View>
    );
  }
  return (
    <ScrollView
      contentContainerStyle={{
        paddingHorizontal: space[5],
        paddingBottom: space[16],
      }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />
      }
    >
      <ProducerBody
        profile={load.profile}
        onEdit={() => router.push('/producer-profile-edit' as never)}
      />
      <View style={{ height: space[8] }} />
      <Button
        label={t('common.signOut')}
        variant="secondary"
        size="md"
        fullWidth
        onPress={onSignOut}
      />
    </ScrollView>
  );
}

function TalentBody({
  profile,
  lang,
  onEdit,
}: {
  profile: TalentPublicView;
  lang: 'en' | 'ar';
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme(lang);

  const locationLabel = profile.city
    ? `${profile.city}, ${profile.governorate}`
    : profile.governorate;

  return (
    <Stack gap={5}>
      <View style={{ alignItems: 'center', paddingVertical: space[6] }}>
        <Avatar name={profile.displayName} />
        <View style={{ height: space[4] }} />
        <Text variant="h1" tone="primary" align="center">
          {profile.displayName}
        </Text>
        <View style={{ height: space[1] }} />
        <Text variant="body" tone="secondary" align="center">
          {locationLabel}
          {profile.age !== null ? ` · ${profile.age}` : ''}
        </Text>
        {profile.verified ? (
          <View style={{ marginTop: space[2] }}>
            <Chip label={t('profile.verified')} selected size="sm" disabled />
          </View>
        ) : null}
      </View>

      <Surface padding={5} radiusKey="lg">
        <Stack gap={3}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Text variant="label" tone="secondary" style={{ textTransform: 'uppercase', letterSpacing: 1.2 }}>
              {t('profile.completeness')}
            </Text>
            <Text variant="h3" tone="accent">
              {profile.completeness}%
            </Text>
          </View>
          <View
            style={{
              height: 6,
              borderRadius: radius.pill,
              backgroundColor: theme.border,
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                width: `${profile.completeness}%`,
                height: '100%',
                backgroundColor: theme.accent,
              }}
            />
          </View>
        </Stack>
      </Surface>

      {profile.bio ? (
        <Section title={t('profile.sections.about')}>
          <Text variant="body" tone="primary">
            {profile.bio}
          </Text>
        </Section>
      ) : null}

      <Section title={t('profile.sections.categories')}>
        <View style={styles.chipWrap}>
          {profile.categories.map((c) => (
            <Chip key={c} label={t(`wizard.categories.options.${c}`)} selected size="sm" disabled />
          ))}
        </View>
      </Section>

      {profile.skills.length > 0 ? (
        <Section title={t('profile.sections.skills')}>
          <View style={styles.chipWrap}>
            {profile.skills.map((s) => (
              <Chip key={s} label={s} size="sm" disabled />
            ))}
          </View>
        </Section>
      ) : null}

      {profile.languages.length > 0 ? (
        <Section title={t('profile.sections.languages')}>
          <View style={styles.chipWrap}>
            {profile.languages.map((l) => (
              <Chip key={l} label={l} size="sm" disabled />
            ))}
          </View>
        </Section>
      ) : null}

      {profile.dialects.length > 0 ? (
        <Section title={t('profile.sections.dialects')}>
          <View style={styles.chipWrap}>
            {profile.dialects.map((d) => (
              <Chip key={d} label={t(`wizard.skills.dialects.${d}`)} size="sm" disabled />
            ))}
          </View>
        </Section>
      ) : null}

      {profile.heightCm !== null ? (
        <Section title={t('profile.sections.height')}>
          <Text variant="body" tone="primary">
            {profile.heightCm} cm
          </Text>
        </Section>
      ) : null}

      <Button label={t('profile.edit')} variant="primary" size="md" fullWidth onPress={onEdit} />
    </Stack>
  );
}

function ProducerBody({
  profile,
  onEdit,
}: {
  profile: ProducerPublicView;
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  const locationLabel = profile.city
    ? `${profile.city}, ${profile.governorate}`
    : profile.governorate;

  return (
    <Stack gap={5}>
      <View style={{ alignItems: 'center', paddingVertical: space[6] }}>
        <Avatar name={profile.companyName} />
        <View style={{ height: space[4] }} />
        <Text variant="h1" tone="primary" align="center">
          {profile.companyName}
        </Text>
        <View style={{ height: space[1] }} />
        <Text variant="body" tone="secondary" align="center">
          {t(`producerWizard.role.options.${profile.companyType}.title`)}
        </Text>
        <View style={{ height: space[1] }} />
        <Text variant="body" tone="secondary" align="center">
          {locationLabel}
        </Text>
        {profile.verified ? (
          <View style={{ marginTop: space[2] }}>
            <Chip label={t('profile.verified')} selected size="sm" disabled />
          </View>
        ) : null}
      </View>

      {profile.website ? (
        <Section title={t('profile.producer.website')}>
          <Text variant="body" tone="primary">
            {profile.website}
          </Text>
        </Section>
      ) : null}

      <Section title={t('profile.producer.status')}>
        <Text variant="body" tone="secondary">
          {profile.verified
            ? t('profile.producer.verifiedBody')
            : t('profile.producer.pendingBody')}
        </Text>
      </Section>

      <Button label={t('profile.edit')} variant="primary" size="md" fullWidth onPress={onEdit} />
    </Stack>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Stack gap={3}>
      <Text variant="label" tone="secondary" style={{ textTransform: 'uppercase', letterSpacing: 1.2 }}>
        {title}
      </Text>
      {children}
    </Stack>
  );
}

function Avatar({ name }: { name: string }) {
  const theme = useTheme();
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
  const size = 96;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: theme.accentSoft,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: theme.border,
      }}
    >
      <Text variant="h1" tone="accent" weight="700">
        {initials || '·'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});
