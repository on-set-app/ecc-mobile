import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { Button, Chip, Input, OptionRow, Stack, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { getOwnProducerProfile, updateProducerProfile } from '@/src/lib/producer-client';
import type { ProducerPublicView } from '@/src/shared/dto/producer';
import { UpdateProducerProfileInput } from '@/src/shared/dto/producer';
import {
  ProducerCompanyTypeValues,
  ProducerCompanyTypes,
  type ProducerCompanyType,
} from '@/src/shared/enums';
import {
  EgyptGovernorates,
  MajorCities,
  type EgyptGovernorate,
} from '@/src/shared/taxonomy/egypt';
import { clearSession } from '@/src/store/session';

interface FormState {
  companyName: string;
  companyType: ProducerCompanyType;
  governorate: EgyptGovernorate;
  city: string;
  website: string;
}

function fromProfile(p: ProducerPublicView): FormState {
  return {
    companyName: p.companyName,
    companyType: p.companyType,
    governorate: p.governorate as EgyptGovernorate,
    city: p.city ?? '',
    website: p.website ?? '',
  };
}

export default function ProducerProfileEditScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState | null>(null);

  const load = useCallback(async () => {
    try {
      const profile = await getOwnProducerProfile();
      setForm(fromProfile(profile));
      setLoadError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await clearSession();
        router.replace('/auth/phone');
        return;
      }
      setLoadError(err instanceof ApiError ? err.message : t('profile.errors.load'));
    } finally {
      setLoading(false);
    }
  }, [router, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const patch = useMemo(() => {
    if (!form) return null;
    const website = form.website.trim();
    const raw = {
      companyName: form.companyName.trim(),
      companyType: form.companyType,
      governorate: form.governorate,
      city: form.city.trim(),
      website: website.length > 0 ? website : undefined,
    };
    return UpdateProducerProfileInput.safeParse(raw);
  }, [form]);

  const onSave = async () => {
    if (!patch) return;
    if (!patch.success) {
      setSaveError(t('profile.errors.validation'));
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await updateProducerProfile(patch.data);
      router.back();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await clearSession();
        router.replace('/auth/phone');
        return;
      }
      setSaveError(err instanceof ApiError ? err.message : t('profile.errors.save'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={theme.accent} />
      </SafeAreaView>
    );
  }

  if (loadError || !form) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[5] }}>
          <Stack gap={4} style={{ alignItems: 'center' }}>
            <Text variant="h3" tone="primary" align="center">
              {t('profile.errors.title')}
            </Text>
            <Text variant="body" tone="secondary" align="center">
              {loadError}
            </Text>
            <Button label={t('common.back')} variant="secondary" size="md" onPress={() => router.back()} />
          </Stack>
        </View>
      </SafeAreaView>
    );
  }

  const canSave =
    patch?.success === true && form.companyName.trim().length >= 2 && form.city.trim().length >= 1 && !saving;

  const isFreelance = form.companyType === ProducerCompanyTypes.FREELANCE;
  const nameLabel = isFreelance
    ? t('producerWizard.identity.freelanceName')
    : t('producerWizard.identity.companyName');
  const cities = MajorCities[form.governorate];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: space[5],
          paddingTop: space[2],
          paddingBottom: space[3],
        }}
      >
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Text variant="label" tone="secondary">
            {t('common.cancel')}
          </Text>
        </Pressable>
        <Text variant="label" tone="primary" weight="600">
          {t('profile.editTitle')}
        </Text>
        <View style={{ width: 48 }} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}
      >
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: space[5],
            paddingBottom: space[16],
          }}
          keyboardShouldPersistTaps="handled"
        >
          <Stack gap={6}>
            <Stack gap={3}>
              <Text variant="label" tone="secondary">
                {t('producerWizard.role.title')}
              </Text>
              {ProducerCompanyTypeValues.map((ct) => (
                <OptionRow
                  key={ct}
                  title={t(`producerWizard.role.options.${ct}.title`)}
                  subtitle={t(`producerWizard.role.options.${ct}.subtitle`)}
                  selected={form.companyType === ct}
                  onPress={() => setForm((p) => (p ? { ...p, companyType: ct } : p))}
                />
              ))}
            </Stack>

            <Input
              label={nameLabel}
              value={form.companyName}
              onChangeText={(v) => setForm((p) => (p ? { ...p, companyName: v } : p))}
              maxLength={120}
              autoCapitalize="words"
            />

            <Stack gap={3}>
              <Text variant="label" tone="secondary">
                {t('wizard.location.governorate')}
              </Text>
              <View style={styles.chipWrap}>
                {EgyptGovernorates.map((g) => (
                  <Chip
                    key={g}
                    label={g}
                    selected={form.governorate === g}
                    size="sm"
                    onPress={() => setForm((p) => (p ? { ...p, governorate: g, city: '' } : p))}
                  />
                ))}
              </View>
            </Stack>

            <Stack gap={3}>
              <Text variant="label" tone="secondary">
                {t('wizard.location.city')}
              </Text>
              <View style={styles.chipWrap}>
                {cities.map((c) => (
                  <Chip
                    key={c}
                    label={c}
                    selected={form.city === c}
                    size="sm"
                    onPress={() => setForm((p) => (p ? { ...p, city: c } : p))}
                  />
                ))}
              </View>
            </Stack>

            <Input
              label={t('producerWizard.presence.website')}
              value={form.website}
              onChangeText={(v) => setForm((p) => (p ? { ...p, website: v } : p))}
              placeholder={t('producerWizard.presence.websitePlaceholder')}
              autoCapitalize="none"
              keyboardType="url"
            />

            {saveError ? (
              <Text variant="caption" tone="danger" align="center">
                {saveError}
              </Text>
            ) : null}

            <Button
              label={t('profile.save')}
              variant="primary"
              size="lg"
              fullWidth
              loading={saving}
              disabled={!canSave}
              onPress={onSave}
            />
          </Stack>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});
