import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  ScrollView,
  View,
  type HostInstance,
  type ScrollViewInstance,
} from 'react-native';

import {
  BottomBar,
  Button,
  Chip,
  FieldError,
  FormMessage,
  Input,
  KeyboardAvoider,
  NativeHeader,
  Stack,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { useFormErrors } from '@/src/design/use-form-errors';
import { ApiError } from '@/src/lib/api';
import {
  createProject,
  getProject,
  PROJECT_ERROR_CODES,
  updateProject,
} from '@/src/lib/project-client';
import { projectEditNeedsReview, type ProjectReviewedFields } from '@/src/lib/live-edit-review';
import {
  PROJECT_IDENTITY_FIELDS,
  projectIdentityErrors,
  projectIdentityInput,
} from '@/src/lib/project-identity-form';
import { projectSaveFormErrors } from '@/src/lib/project-save-error';
import { hasUnsavedIdentityInput } from '@/src/lib/project-wizard-leave';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { useWizardLeaveGuard } from '@/src/screens/projects/useWizardLeaveGuard';
import { WizardSteps } from '@/src/screens/projects/WizardSteps';
import { PROJECT_WIZARD_STEPS } from '@/src/shared/constants/wizard';
import { CreateProjectInput } from '@/src/shared/dto/project';
import { ProjectTypeValues, type ProjectType } from '@/src/shared/enums';

// =============================================================================
// Q2.7 (P-03): this screen is step 1 of the wizard AND the edit form for a
// project's identity. Passing `?id=` loads that project, prefills, and PATCHes
// instead of creating, so editing never mints a second orphaned DRAFT.
//
// Production round 2 (decision 1): the location moved to step 2 (Dates &
// location). This step asks only for the title, type and description, and a
// new project is created without a place — submit asks for it later.
//
// Decision 9: leaving a new project with something typed asks "Discard this
// project?" (useWizardLeaveGuard); the edit form never asks.
//
// New project — Sprint 1 = step 1 only (Identity). Saves a DRAFT and routes
// the producer to /projects/[id] where they can continue editing or come
// back to add roles in Sprint 2.
//
// Steps 2-3 (Logistics + Roles) and step 4 (Review/Submit) ship in
// Sprints 2 and 3 respectively.
//
// ON-SET 2 (R-03): native bar with Cancel leading (step 1 of a multi-step
// flow), the shared WizardSteps bar, one content heading, and the one primary
// action in the bottom bar.
// =============================================================================

interface FormState {
  title: string;
  type: ProjectType | null;
  description: string;
}

const INITIAL: FormState = {
  title: '',
  type: null,
  description: '',
};

function NewProjectScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editingId = typeof id === 'string' && id.length > 0 ? id : null;

  const [form, setForm] = useState<FormState>(INITIAL);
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
  const scrollRef = useRef<ScrollViewInstance>(null);
  // Round 4 (F): each field says what is wrong under it — when it is left,
  // and all of them on Save — instead of a stack of toasts.
  const formErrors = useFormErrors({
    order: PROJECT_IDENTITY_FIELDS,
    errors: projectIdentityErrors(form, t),
    values: form,
    scrollRef,
  });
  const { allowLeave } = useWizardLeaveGuard({
    step: PROJECT_WIZARD_STEPS.IDENTITY,
    isEditing: editingId !== null,
    hasUnsavedInput: hasUnsavedIdentityInput(form),
  });

  useEffect(() => {
    if (!editingId) return;
    let cancelled = false;
    (async () => {
      try {
        const project = await getProject(editingId);
        if (cancelled) return;
        setWasPublished(project.status === 'PUBLISHED');
        // The location is edited on Dates & location now, which warns about
        // its own review consequence; this form compares only what it sends.
        setApproved({
          title: project.title,
          description: project.description,
          type: project.type,
        });
        setForm({
          title: project.title,
          type: project.type,
          description: project.description,
        });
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
    if (!formErrors.validate()) return;
    const parsed = CreateProjectInput.safeParse(projectIdentityInput(form));
    if (!parsed.success) return; // validate() above has the same schema
    const data = parsed.data;
    // A live call whose title, type or description changes is hidden from
    // talent until a moderator approves it again. Say so first.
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
      // Saved: the replace is not a "discard".
      allowLeave();
      router.replace({ pathname: '/projects/[id]/logistics', params: { id: created.id } } as never);
    } catch (err) {
      // The one refusal worth naming: the call moved into moderation (or was
      // closed) between this screen loading and Save. "Couldn't save the
      // draft" would be both wrong and unhelpful. It is said above Save,
      // like any refusal tied to no field; field refusals go under the
      // field. Only a failure (no reply, a server error) is a toast.
      if (err instanceof ApiError && err.code === PROJECT_ERROR_CODES.NotEditable) {
        formErrors.setMessage(t('projects.new.errors.notEditable'));
        return;
      }
      const mapped =
        err instanceof ApiError
          ? projectSaveFormErrors(err, t, { fields: PROJECT_IDENTITY_FIELDS })
          : null;
      if (mapped) formErrors.showServerErrors(mapped);
      else toast.showError(t('projects.new.errors.generic'));
    } finally {
      setSubmitting(false);
    }
  };

  // Cancel abandons the composer (step 1) or the edit; there is no Back
  // here. The leave guard asks first when typed input would be lost.
  const onCancel = () =>
    safeBack(router, editingId ? `/projects/${editingId}` : '/(tabs)/projects');

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {/* Multi-step grammar: Cancel leading on step 1, never Back and X
          together. Editing a saved project's identity is not "step 1 of 4"
          — the producer came sideways, not forward through the composer —
          so it gets its own title and no step bar. */}
      <NativeHeader
        title={editingId ? t('projects.new.editTitle') : t('projects.navTitles.new')}
        hideBack
        leftAction={{ label: t('common.cancel'), onPress: onCancel }}
      />

      {prefilling ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      ) : (
      <KeyboardAvoider>
        <ScrollView
          ref={scrollRef}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: space[4],
            paddingTop: space[2],
            paddingBottom: space[8],
            gap: space[6],
          }}
          keyboardShouldPersistTaps="handled"
        >
          {editingId ? (
            <WithPageIllustration kind="script">
              <Text variant="subhead" tone="secondary">
                {t('projects.new.editSubtitle')}
              </Text>
            </WithPageIllustration>
          ) : (
            <Stack gap={5}>
              <WizardSteps current={PROJECT_WIZARD_STEPS.IDENTITY} />
              <WithPageIllustration kind="script">
                <Text variant="title1" accessibilityRole="header">
                  {t('projects.new.title')}
                </Text>
              </WithPageIllustration>
            </Stack>
          )}

          <Input
            label={t('projects.new.titleLabel')}
            placeholder={t('projects.new.titlePlaceholder')}
            value={form.title}
            onChangeText={(v) => setForm((p) => ({ ...p, title: v }))}
            ref={formErrors.inputRef('title')}
            onBlur={() => formErrors.blur('title')}
            error={formErrors.errorFor('title')}
            maxLength={120}
          />

          <ChipGroup
            label={t('projects.new.typeLabel')}
            error={formErrors.errorFor('type')}
            fieldRef={formErrors.fieldRef('type')}
          >
            {ProjectTypeValues.map((tp) => (
              <Chip
                key={tp}
                label={t(`projects.types.${tp}`)}
                selected={form.type === tp}
                onPress={() => setForm((p) => ({ ...p, type: tp }))}
              />
            ))}
          </ChipGroup>

          <Input
            label={t('projects.new.descriptionLabel')}
            placeholder={t('projects.new.descriptionPlaceholder')}
            value={form.description}
            onChangeText={(v) => setForm((p) => ({ ...p, description: v.slice(0, 5000) }))}
            ref={formErrors.inputRef('description')}
            onBlur={() => formErrors.blur('description')}
            error={formErrors.errorFor('description')}
            multiline
            maxLength={5000}
          />
        </ScrollView>
      </KeyboardAvoider>
      )}

      <BottomBar>
        <FormMessage ref={formErrors.messageRef()} message={formErrors.message} />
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
      </BottomBar>
    </View>
  );
}

/** A field label (same subhead as Input's) over a wrapping row of chips, and its error. */
function ChipGroup({
  label,
  error,
  fieldRef,
  children,
}: {
  label: string;
  error?: string;
  fieldRef?: (node: HostInstance | null) => void;
  children: ReactNode;
}) {
  return (
    <View ref={fieldRef} collapsable={false} style={{ gap: space[2] }}>
      <Text variant="subhead" tone="secondary">
        {label}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>{children}</View>
      {error ? <FieldError message={error} /> : null}
    </View>
  );
}

export default withProducerRoute(NewProjectScreen);
