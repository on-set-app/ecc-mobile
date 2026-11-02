import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  Chip,
  Input,
  KeyboardAvoider,
  ProgressBar,
  Stack,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { cityLabel, governorateLabel, isEgyptGovernorate } from '@/src/lib/location-labels';
import {
  createProject,
  getProject,
  PROJECT_ERROR_CODES,
  updateProject,
} from '@/src/lib/project-client';
import { projectEditNeedsReview, type ProjectReviewedFields } from '@/src/lib/live-edit-review';
import { projectSaveErrorMessages } from '@/src/lib/project-save-error';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { formatZodIssues } from '@/src/lib/zod-i18n';
import { PROJECT_WIZARD_STEPS_TOTAL } from '@/src/shared/constants/wizard';
import { CreateProjectInput } from '@/src/shared/dto/project';
import { ProjectTypeValues, type ProjectType } from '@/src/shared/enums';
import { EgyptGovernorates, MajorCities, type EgyptGovernorate } from '@/src/shared/taxonomy/egypt';

// =============================================================================
// Q2.7 (P-03): this screen is step 1 of the wizard AND the edit form for a
// project's identity. Passing `?id=` loads that project, prefills, and PATCHes
// instead of creating — which is what makes step 2's location tappable.
// Before this, step 2 told the producer to "discard this draft and start a new
// project" to change a city, because routing back here would have minted a
// second orphaned DRAFT.
//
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
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editingId = typeof id === 'string' && id.length > 0 ? id : null;

  const [form, setForm] = useState<FormState>(INITIAL);
  const [showAllGovernorates, setShowAllGovernorates] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // Only an edit has anything to wait for; a fresh project renders at once.
  const [prefilling, setPrefilling] = useState(editingId !== null);
  // Whether this project was live when the form opened — the difference
  // between "your call went back to review" and "your draft saved".
  const [wasPublished, setWasPublished] = useState(false);
  // The live call's reviewed fields as approved, to warn before a save that
  // would send it back to review.
  const [approved, setApproved] = useState<ProjectReviewedFields | null>(null);
  const toast = useToast();
  const confirmSheet = useConfirmSheet();

  useEffect(() => {
    if (!editingId) return;
    let cancelled = false;
    (async () => {
      try {
        const project = await getProject(editingId);
        if (cancelled) return;
        setWasPublished(project.status === 'PUBLISHED');
        setApproved({
          title: project.title,
          description: project.description,
          type: project.type,
          city: project.city,
          governorate: project.governorate,
        });
        setForm({
          title: project.title,
          type: project.type,
          description: project.description,
          // A governorate stored before the taxonomy landed (or by an older
          // client) would not match any chip. Dropping it to null makes the
          // producer re-pick rather than silently PATCHing a value the
          // server now rejects.
          governorate: isEgyptGovernorate(project.governorate)
            ? project.governorate
            : null,
          // Same for a city typed before cities became a picker: the server
          // now refuses anything outside the governorate's list.
          city:
            isEgyptGovernorate(project.governorate) &&
            MajorCities[project.governorate].includes(project.city)
              ? project.city
              : null,
        });
        // A city outside the popular four means the chip row has to be
        // expanded or the producer's own governorate is invisible.
        if (!POPULAR_GOVERNORATES.includes(project.governorate as EgyptGovernorate)) {
          setShowAllGovernorates(true);
        }
      } catch (err) {
        if (cancelled) return;
        toast.showServerError(
          err instanceof ApiError ? err.message : t('projects.errors.load'),
        );
        safeBack(router, '/(tabs)/projects');
      } finally {
        if (!cancelled) setPrefilling(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Load once per project id; `toast`/`router`/`t` are stable enough that
    // re-running on their identity would refetch and clobber a mid-edit form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingId]);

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
    const data = parsed.data;
    // A live call whose title, description or location changes is hidden
    // from talent until a moderator approves it again. Say so first.
    if (editingId && wasPublished && approved && projectEditNeedsReview(approved, data)) {
      confirmSheet.show({
        title: t('projects.new.liveEditConfirmTitle'),
        message: t('projects.new.liveEditConfirmBody'),
        actions: [
          {
            label: t('projects.new.liveEditConfirmCta'),
            variant: 'primary',
            onPress: () => void save(data),
          },
        ],
        cancelLabel: t('common.cancel'),
      });
      return;
    }
    await save(data);
  };

  const save = async (data: CreateProjectInput) => {
    setSubmitting(true);
    try {
      if (editingId) {
        const updated = await updateProject(editingId, data);
        // P-44 / decision G: a title or description change on a live call
        // sends it back to moderation, so the producer is told — the detail
        // screen they land on will show PENDING_REVIEW and they should know
        // why before they see it.
        if (updated.status === 'PENDING_REVIEW' && wasPublished) {
          toast.showInfo(t('projects.new.backToReview'));
        }
        // Back to whatever sent us here — step 2 from the wizard, the
        // project itself from a live edit. Both refetch on focus.
        safeBack(router, `/projects/${editingId}`);
        return;
      }
      const created = await createProject(data);
      // Step 1 → Step 2 (Logistics). The detail view ([id]/index.tsx) is no
      // longer the wizard exit; it's the read view + DRAFT re-entry hub.
      router.replace({ pathname: '/projects/[id]/logistics', params: { id: created.id } } as never);
    } catch (err) {
      // The one refusal worth naming: the call moved into moderation (or was
      // closed) between this screen loading and Save. "Couldn't save the
      // draft" would be both wrong and unhelpful.
      if (err instanceof ApiError && err.code === PROJECT_ERROR_CODES.NotEditable) {
        toast.showError(t('projects.new.errors.notEditable'));
      } else {
        const lines = err instanceof ApiError ? projectSaveErrorMessages(err, t) : null;
        if (lines && lines.length > 0) toast.showErrors(lines);
        else toast.showError(t('projects.new.errors.generic'));
      }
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
            onPress={() =>
              safeBack(
                router,
                editingId ? `/projects/${editingId}/logistics` : '/(tabs)/projects',
              )
            }
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('common.cancel')}
          >
            <Text variant="label" tone="secondary">
              {t('common.cancel')}
            </Text>
          </Pressable>
          {/* Editing an existing project's identity is not "step 1 of 4" —
              the producer came sideways from step 2, not forward through the
              wizard, and a progress bar that reads 1/4 would suggest they
              had lost the work behind them. */}
          {editingId ? null : (
            <Text variant="caption" tone="tertiary">
              {t('projects.new.stepLabel', { current: 1, total: STEPS_TOTAL })}
            </Text>
          )}
        </View>
        {editingId ? null : <ProgressBar value={1} max={STEPS_TOTAL} />}
      </View>

      {prefilling ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      ) : (
      <KeyboardAvoider>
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
                {editingId ? t('projects.new.editTitle') : t('projects.new.title')}
              </Text>
              <Text variant="body" tone="secondary">
                {editingId ? t('projects.new.editSubtitle') : t('projects.new.subtitle')}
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
                    label={governorateLabel(g, lang)}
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
                      label={cityLabel(c, lang)}
                      selected={form.city === c}
                      onPress={() => setForm((p) => ({ ...p, city: c }))}
                    />
                  ))}
                </View>
              </Stack>
            ) : null}
          </Stack>
        </ScrollView>
      </KeyboardAvoider>
      )}

      <View style={{ paddingHorizontal: space[5], paddingBottom: space[6], paddingTop: space[3] }}>
        <Button
          label={
            editingId
              ? t('projects.new.saveChanges')
              : t('projects.new.saveAndContinue')
          }
          variant="primary"
          size="lg"
          fullWidth
          loading={submitting}
          disabled={prefilling}
          onPress={onSubmit}
        />
      </View>
      </SafeAreaView>
    </View>
  );
}

export default withProducerRoute(NewProjectScreen);
