import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
} from 'react-native';

import {
  Button,
  Chip,
  GlassBackdrop,
  Input,
  ProgressBar,
  Stack,
  Text,
} from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { createProject } from '@/src/lib/project-client';
import { CreateProjectInput } from '@/src/shared/dto/project';
import { ProjectTypeValues, type ProjectType } from '@/src/shared/enums';
import { EgyptGovernorates, MajorCities, type EgyptGovernorate } from '@/src/shared/taxonomy/egypt';

// =============================================================================
// New project — Sprint 1 = step 1 only (Identity). Saves a DRAFT and routes
// the producer to /projects/[id] where they can continue editing or come
// back to add roles in Sprint 2.
//
// Steps 2-3 (Logistics + Roles) and step 4 (Review/Submit) ship in
// Sprints 2 and 3 respectively. The wizard infrastructure (step header,
// ProgressBar, two-step shell) is in place so adding steps is mechanical.
// =============================================================================

const POPULAR_GOVERNORATES: readonly EgyptGovernorate[] = [
  'Cairo',
  'Giza',
  'Alexandria',
  'Qalyubia',
];

interface FormState {
  titleAr: string;
  titleEn: string;
  type: ProjectType | null;
  descriptionAr: string;
  descriptionEn: string;
  governorate: EgyptGovernorate | null;
  city: string | null;
}

const INITIAL: FormState = {
  titleAr: '',
  titleEn: '',
  type: null,
  descriptionAr: '',
  descriptionEn: '',
  governorate: null,
  city: null,
};

const STEPS_TOTAL = 3;

export default function NewProjectScreen() {
  const { t } = useTranslation();
  const router = useRouter();

  const [form, setForm] = useState<FormState>(INITIAL);
  const [showAllGovernorates, setShowAllGovernorates] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async () => {
    setError(null);
    if (!form.type) {
      setError(t('projects.new.errors.type'));
      return;
    }
    if (!form.governorate || !form.city) {
      setError(t('projects.new.errors.location'));
      return;
    }
    const parsed = CreateProjectInput.safeParse({
      titleAr: form.titleAr.trim(),
      titleEn: form.titleEn.trim() || undefined,
      type: form.type,
      descriptionAr: form.descriptionAr.trim(),
      descriptionEn: form.descriptionEn.trim() || undefined,
      city: form.city,
      governorate: form.governorate,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? t('projects.new.errors.generic'));
      return;
    }
    setSubmitting(true);
    try {
      const created = await createProject(parsed.data);
      // Step 1 → Step 2 (Logistics). The detail view ([id]/index.tsx) is no
      // longer the wizard exit; it's the read view + DRAFT re-entry hub.
      router.replace({ pathname: '/projects/[id]/logistics', params: { id: created.id } } as never);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('projects.new.errors.generic'));
    } finally {
      setSubmitting(false);
    }
  };

  const visibleGovernorates = showAllGovernorates ? EgyptGovernorates : POPULAR_GOVERNORATES;
  const cities = form.governorate ? MajorCities[form.governorate] : [];

  return (
    <GlassBackdrop>
      <View style={{ paddingHorizontal: space[5], paddingTop: space[3], gap: space[3] }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Pressable onPress={() => router.back()} hitSlop={12}>
            <Text variant="label" tone="secondary">
              {t('common.cancel')}
            </Text>
          </Pressable>
          <Text variant="caption" tone="tertiary">
            {t('projects.new.stepLabel', { current: 1, total: STEPS_TOTAL })}
          </Text>
        </View>
        <ProgressBar value={1} max={STEPS_TOTAL} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: space[5],
            paddingTop: space[6],
            paddingBottom: space[8],
          }}
          keyboardShouldPersistTaps="handled"
        >
          <Stack gap={6}>
            <Stack gap={2}>
              <Text variant="display" tone="primary">
                {t('projects.new.title')}
              </Text>
              <Text variant="body" tone="secondary">
                {t('projects.new.subtitle')}
              </Text>
            </Stack>

            <Input
              label={t('projects.new.titleArLabel')}
              placeholder={t('projects.new.titleArPlaceholder')}
              value={form.titleAr}
              onChangeText={(v) => setForm((p) => ({ ...p, titleAr: v }))}
              maxLength={120}
            />
            <Input
              label={t('projects.new.titleEnLabel')}
              placeholder={t('projects.new.titleEnPlaceholder')}
              value={form.titleEn}
              onChangeText={(v) => setForm((p) => ({ ...p, titleEn: v }))}
              maxLength={120}
              helper={t('common.optional')}
            />

            <Stack gap={2}>
              <Text variant="label" tone="secondary">
                {t('projects.new.typeLabel')}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                {ProjectTypeValues.map((tp) => (
                  <Chip
                    key={tp}
                    label={t(`projects.types.${tp}`)}
                    selected={form.type === tp}
                    onPress={() => setForm((p) => ({ ...p, type: tp }))}
                  />
                ))}
              </View>
            </Stack>

            <Input
              label={t('projects.new.descriptionArLabel')}
              placeholder={t('projects.new.descriptionArPlaceholder')}
              value={form.descriptionAr}
              onChangeText={(v) => setForm((p) => ({ ...p, descriptionAr: v.slice(0, 5000) }))}
              multiline
              maxLength={5000}
            />
            <Input
              label={t('projects.new.descriptionEnLabel')}
              placeholder={t('projects.new.descriptionEnPlaceholder')}
              value={form.descriptionEn}
              onChangeText={(v) => setForm((p) => ({ ...p, descriptionEn: v.slice(0, 5000) }))}
              multiline
              maxLength={5000}
              helper={t('common.optional')}
            />

            <Stack gap={2}>
              <Text variant="label" tone="secondary">
                {t('projects.new.governorateLabel')}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                {visibleGovernorates.map((g) => (
                  <Chip
                    key={g}
                    label={g}
                    selected={form.governorate === g}
                    onPress={() => setForm((p) => ({ ...p, governorate: g, city: null }))}
                  />
                ))}
                {!showAllGovernorates ? (
                  <Chip
                    label={t('wizard.identity.showAll')}
                    selected={false}
                    onPress={() => setShowAllGovernorates(true)}
                  />
                ) : null}
              </View>
            </Stack>

            {form.governorate ? (
              <Stack gap={2}>
                <Text variant="label" tone="secondary">
                  {t('projects.new.cityLabel')}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                  {cities.map((c) => (
                    <Chip
                      key={c}
                      label={c}
                      selected={form.city === c}
                      onPress={() => setForm((p) => ({ ...p, city: c }))}
                    />
                  ))}
                </View>
              </Stack>
            ) : null}

            {error ? (
              <Text variant="caption" tone="danger">
                {error}
              </Text>
            ) : null}
          </Stack>
        </ScrollView>
      </KeyboardAvoidingView>

      <View style={{ paddingHorizontal: space[5], paddingBottom: space[6], paddingTop: space[3] }}>
        <Button
          label={t('projects.new.saveAndContinue')}
          variant="primary"
          size="lg"
          fullWidth
          loading={submitting}
          onPress={onSubmit}
        />
      </View>
    </GlassBackdrop>
  );
}
