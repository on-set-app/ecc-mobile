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
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  Chip,
  Input,
  ProgressBar,
  Stack,
  Text,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { createProject } from '@/src/lib/project-client';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { formatZodIssues } from '@/src/lib/zod-i18n';
import { PROJECT_WIZARD_STEPS_TOTAL } from '@/src/shared/constants/wizard';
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
  title: string;
  type: ProjectType | null;
  description: string;
  governorate: EgyptGovernorate | null;
  city: string | null;
}

const INITIAL: FormState = {
  title: '',
  type: null,
  description: '',
  governorate: null,
  city: null,
};

// STEPS_TOTAL hoisted to a shared constant so all 4 wizard files
// (identity / logistics / roles / review) stay in lockstep.
const STEPS_TOTAL = PROJECT_WIZARD_STEPS_TOTAL;

function NewProjectScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();

  const [form, setForm] = useState<FormState>(INITIAL);
  const [showAllGovernorates, setShowAllGovernorates] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const toast = useToast();

  const onSubmit = async () => {
    // Collect every issue at once so the toast stack can surface all of them
    // simultaneously — far more useful than the old "first error wins" UX.
    const issues: string[] = [];
    if (!form.type) issues.push(t('projects.new.errors.type'));
    if (!form.governorate || !form.city) issues.push(t('projects.new.errors.location'));
    const parsed = CreateProjectInput.safeParse({
      title: form.title.trim(),
      type: form.type ?? undefined,
      description: form.description.trim(),
      city: form.city ?? '',
      governorate: form.governorate ?? '',
    });
    if (!parsed.success) {
      issues.push(...formatZodIssues(parsed.error.issues, t));
    }
    if (issues.length > 0) {
      // The manual checks above and the schema can both object to the same
      // field (an unpicked type fails `!form.type` and Zod's enum), so
      // de-duplicate before the toast stack renders one reason twice.
      toast.showErrors([...new Set(issues)]);
      return;
    }
    if (!parsed.success) return; // for tsc — guarded above
    setSubmitting(true);
    try {
      const created = await createProject(parsed.data);
      // Step 1 → Step 2 (Logistics). The detail view ([id]/index.tsx) is no
      // longer the wizard exit; it's the read view + DRAFT re-entry hub.
      router.replace({ pathname: '/projects/[id]/logistics', params: { id: created.id } } as never);
    } catch (err) {
      toast.showServerError(
        err instanceof ApiError ? err.message : t('projects.new.errors.generic'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const visibleGovernorates = showAllGovernorates ? EgyptGovernorates : POPULAR_GOVERNORATES;
  const cities = form.governorate ? MajorCities[form.governorate] : [];

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: space[5], paddingTop: space[3], gap: space[3] }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          {/* Cancel (not back) — abandons the wizard, so the visible label
              and the a11y label both say Cancel. */}
          <Pressable
            onPress={() => safeBack(router, '/(tabs)/projects')}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('common.cancel')}
          >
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
              label={t('projects.new.titleLabel')}
              placeholder={t('projects.new.titlePlaceholder')}
              value={form.title}
              onChangeText={(v) => setForm((p) => ({ ...p, title: v }))}
              maxLength={120}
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
              label={t('projects.new.descriptionLabel')}
              placeholder={t('projects.new.descriptionPlaceholder')}
              value={form.description}
              onChangeText={(v) => setForm((p) => ({ ...p, description: v.slice(0, 5000) }))}
              multiline
              maxLength={5000}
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
      </SafeAreaView>
    </View>
  );
}

export default withProducerRoute(NewProjectScreen);
