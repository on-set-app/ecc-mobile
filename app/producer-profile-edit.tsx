import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  Chip,
  Input,
  OptionRow,
  Stack,
  Surface,
  Text,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { cityLabel, governorateLabel, locationLabel } from '@/src/lib/location-labels';
import { getOwnProducerProfile, updateProducerProfile } from '@/src/lib/producer-client';
import { safeBack } from '@/src/lib/safe-back';
import { formatZodIssues } from '@/src/lib/zod-i18n';
import type { ProducerOwnView } from '@/src/shared/dto/producer';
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

const POPULAR_GOVERNORATES: readonly EgyptGovernorate[] = [
  'Cairo',
  'Giza',
  'Alexandria',
  'Qalyubia',
];

interface FormState {
  companyName: string;
  companyType: ProducerCompanyType;
  governorate: EgyptGovernorate;
  city: string;
  website: string;
  /** Empty string = "did not say", which is not the same as a year. */
  foundedYear: string;
}

function fromProfile(p: ProducerOwnView): FormState {
  return {
    companyName: p.companyName,
    companyType: p.companyType,
    governorate: p.governorate as EgyptGovernorate,
    city: p.city,
    website: p.website ?? '',
    foundedYear: p.foundedYear !== null ? String(p.foundedYear) : '',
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
  const [form, setForm] = useState<FormState | null>(null);
  const toast = useToast();

  // The fetch lives in the effect and only sets state once it settles, so
  // the effect never sets state synchronously; a stale reply after unmount
  // (or a language switch) is dropped.
  useEffect(() => {
    let active = true;
    getOwnProducerProfile()
      .then((profile) => {
        if (!active) return;
        setForm(fromProfile(profile));
        setLoadError(null);
        setLoading(false);
      })
      .catch(async (err: unknown) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          await clearSession();
          router.replace('/welcome');
          return;
        }
        setLoadError(apiErrorCopy(err, t, { fallbackKey: 'profile.errors.load' }));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router, t]);

  const patch = useMemo(() => {
    if (!form) return null;
    const website = form.website.trim();
    const founded = form.foundedYear.trim();
    const raw = {
      companyName: form.companyName.trim(),
      companyType: form.companyType,
      governorate: form.governorate,
      city: form.city.trim(),
      website: website.length > 0 ? website : undefined,
      // Cleared explicitly rather than omitted: a producer who deletes the
      // year means "I no longer want this shown", and omitting would leave
      // the old value in place.
      foundedYear: founded.length > 0 ? Number.parseInt(founded, 10) : null,
    };
    return UpdateProducerProfileInput.safeParse(raw);
  }, [form]);

  const onSave = async () => {
    if (saving) return;
    // Same pattern as profile-edit — gather every blocking reason and surface
    // via toast instead of leaving the user stuck on a silently-disabled
    // button. See profile-edit.tsx onSave for the full rationale.
    if (!form) return;
    const reasons: string[] = [];
    if (form.companyName.trim().length < 2) {
      reasons.push(t('profile.errors.companyNameRequired'));
    }
    if (form.city.trim().length < 1) {
      reasons.push(t('profile.errors.cityRequired'));
    }
    if (patch && !patch.success) {
      reasons.push(...formatZodIssues(patch.error.issues, t));
    }
    if (reasons.length > 0) {
      toast.showErrors(reasons);
      return;
    }
    if (!patch || !patch.success) return; // tsc narrowing
    setSaving(true);
    try {
      await updateProducerProfile(patch.data);
      toast.showSuccess(
        t('profile.saveSuccess', { defaultValue: 'Profile saved.' }),
      );
      safeBack(router, '/(tabs)');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await clearSession();
        router.replace('/welcome');
        return;
      }
      toast.showServerError(
        err instanceof ApiError ? err.message : t('profile.errors.save'),
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </View>
    );
  }

  if (loadError || !form) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[5] }}>
          <Stack gap={4} style={{ alignItems: 'center' }}>
            <Text variant="h3" tone="primary" align="center">
              {t('profile.errors.title')}
            </Text>
            <Text variant="body" tone="secondary" align="center">
              {loadError}
            </Text>
            <Button label={t('common.back')} variant="secondary" size="md" onPress={() => safeBack(router, '/(tabs)')} />
          </Stack>
        </View>
      </View>
    );
  }

  const canSave =
    patch?.success === true && form.companyName.trim().length >= 2 && form.city.trim().length >= 1 && !saving;

  const isFreelance = form.companyType === ProducerCompanyTypes.FREELANCE;
  const nameLabel = isFreelance
    ? t('producerWizard.identity.freelanceName')
    : t('producerWizard.identity.companyName');

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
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
        {/* Cancel (not back) — discards unsaved edits, so the visible label
            and the a11y label both say Cancel. */}
        <Pressable
          onPress={() => safeBack(router, '/(tabs)')}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('common.cancel')}
        >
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
          contentContainerStyle={{ paddingHorizontal: space[5], paddingBottom: space[16] }}
          keyboardShouldPersistTaps="handled"
        >
          <Stack gap={4}>
            {/* ROLE — single decision: company archetype. */}
            <ExpandableCard
              title={t('profile.editSections.role')}
              summary={t(`producerWizard.role.options.${form.companyType}.title`)}
            >
              <Stack gap={3}>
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
            </ExpandableCard>

            {/* PROFILE — name + location + website (matches the wizard's "profile" step). */}
            <ExpandableCard
              title={t('profile.editSections.profile')}
              summary={[
                form.companyName,
                locationLabel(form.city, form.governorate, lang),
                form.website || null,
              ]
                .filter(Boolean)
                .join(' · ')}
            >
              <Stack gap={4}>
                <Input
                  label={nameLabel}
                  value={form.companyName}
                  onChangeText={(v) => setForm((p) => (p ? { ...p, companyName: v } : p))}
                  maxLength={120}
                  autoCapitalize="words"
                />
                <GovernorateChips
                  selected={form.governorate}
                  onChange={(g) => setForm((p) => (p ? { ...p, governorate: g, city: '' } : p))}
                />
                <CityChips
                  governorate={form.governorate}
                  selected={form.city}
                  onChange={(c) => setForm((p) => (p ? { ...p, city: c } : p))}
                />
                <Input
                  label={t('profile.producer.foundedYearLabel')}
                  value={form.foundedYear}
                  onChangeText={(v) =>
                    setForm((p) =>
                      p ? { ...p, foundedYear: v.replace(/[^\d]/g, '').slice(0, 4) } : p,
                    )
                  }
                  keyboardType="numeric"
                  placeholder={t('profile.producer.foundedYearPlaceholder')}
                  helper={t('profile.producer.foundedYearHelper')}
                />
                <Input
                  label={t('producerWizard.presence.website')}
                  value={form.website}
                  onChangeText={(v) => setForm((p) => (p ? { ...p, website: v } : p))}
                  placeholder={t('producerWizard.presence.websitePlaceholder')}
                  autoCapitalize="none"
                  keyboardType="url"
                />
              </Stack>
            </ExpandableCard>

            <Button
              label={t('profile.save')}
              variant="primary"
              size="lg"
              fullWidth
              loading={saving}
              // Always tappable while not saving — onSave surfaces the reasons.
              disabled={saving}
              onPress={onSave}
            />
          </Stack>
        </ScrollView>
      </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

// =============================================================================
// Helpers — chip groups extracted so the main render stays readable.
// =============================================================================
function GovernorateChips({
  selected,
  onChange,
}: {
  selected: EgyptGovernorate;
  onChange: (g: EgyptGovernorate) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const [showAll, setShowAll] = useState(false);
  // If the current selection isn't in the popular set, expand by default
  // so the chip is visible without forcing the user to hunt for it.
  const visible =
    showAll || !POPULAR_GOVERNORATES.includes(selected)
      ? EgyptGovernorates
      : POPULAR_GOVERNORATES;
  const showAllVisible =
    !showAll && POPULAR_GOVERNORATES.includes(selected) && visible.length < EgyptGovernorates.length;

  return (
    <Stack gap={2}>
      <Text variant="label" tone="secondary">
        {t('wizard.location.governorate')}
      </Text>
      <View style={styles.chipWrap}>
        {visible.map((g) => (
          <Chip key={g} label={governorateLabel(g, lang)} selected={selected === g} size="sm" onPress={() => onChange(g)} />
        ))}
        {showAllVisible ? (
          <Chip
            label={t('wizard.identity.showAll')}
            selected={false}
            size="sm"
            onPress={() => setShowAll(true)}
          />
        ) : null}
      </View>
    </Stack>
  );
}

function CityChips({
  governorate,
  selected,
  onChange,
}: {
  governorate: EgyptGovernorate;
  selected: string;
  onChange: (c: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const cities = MajorCities[governorate];
  return (
    <Stack gap={2}>
      <Text variant="label" tone="secondary">
        {t('wizard.location.city')}
      </Text>
      <View style={styles.chipWrap}>
        {cities.map((c) => (
          <Chip
            key={c}
            label={cityLabel(c, lang)}
            selected={selected === c}
            size="sm"
            onPress={() => onChange(c)}
          />
        ))}
      </View>
    </Stack>
  );
}

// =============================================================================
// ExpandableCard — same pattern used in profile-edit.tsx. Inline duplicate
// for now; extract to src/design/components/ExpandableCard.tsx if a third
// caller appears.
// =============================================================================
function ExpandableCard({
  title,
  summary,
  children,
}: {
  title: string;
  summary: string;
  children: React.ReactNode;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  // Solid Surface — see profile-edit.tsx ExpandableCard rationale: live
  // BlurView inside a ScrollView re-renders per scroll frame on iOS.
  return (
    <Surface padding={4} radiusKey="lg" variant="outlined">
      <Pressable onPress={() => setOpen((s) => !s)} hitSlop={4}>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: space[3],
          }}
        >
          <View style={{ flex: 1 }}>
            <Text variant="label" tone="tertiary" weight="600" style={{ letterSpacing: 0.6 }}>
              {title.toUpperCase()}
            </Text>
            <View style={{ height: 4 }} />
            <Text variant="body" tone="primary" numberOfLines={open ? undefined : 1}>
              {summary || ' '}
            </Text>
          </View>
          <Text variant="h2" tone="accent" weight="700" style={{ color: theme.accent }}>
            {open ? '−' : '+'}
          </Text>
        </View>
      </Pressable>
      {open ? (
        <View style={{ marginTop: space[4], gap: space[4] }}>{children}</View>
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});
