import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, View, type ScrollViewInstance } from 'react-native';

import {
  BottomBar,
  Button,
  FormMessage,
  Input,
  KeyboardAvoider,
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
import {
  PROJECT_TYPE_ERROR_COPY,
  projectSaveFormErrors,
  refusedProjectTypeKey,
} from '@/src/lib/project-save-error';
import type { ProjectTypeSupport } from '@/src/lib/project-type-store';
import {
  choiceAfterRefusal,
  choiceOfProject,
  type ProjectTypeChoice,
} from '@/src/lib/project-types';
import { hasUnsavedIdentityInput } from '@/src/lib/project-wizard-leave';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { ProjectPage } from '@/src/screens/projects/ProjectPage';
import { useWizardLeaveGuard } from '@/src/screens/projects/useWizardLeaveGuard';
import { ProjectTypePicker } from '@/src/screens/projects/ProjectTypePicker';
import { WizardSteps } from '@/src/screens/projects/WizardSteps';
import { PROJECT_WIZARD_STEPS } from '@/src/shared/constants/wizard';
import { CreateProjectInput, UpdateProjectInput } from '@/src/shared/dto/project';
import {
  ensureProjectTypesFresh,
  getProjectTypes,
  refreshProjectTypes,
} from '@/src/store/project-types';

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
// UI/UX step 4a: the page header (Cancel on step 1, Back when editing; the
// title), the shared WizardSteps bar, the fields, and the one primary action
// in the bottom bar with "Save as draft" under it: a new project can be saved
// and left on its project page instead of walking on to Dates & location.
//
// Round 4 set 3 (contract §3.3): the type comes from the admin-managed
// project-type list (ProjectTypePicker). A new server is sent `typeKey`, an
// old one (no list) `type`; an edit sends the type only when it changed, so
// a project whose type was archived later stays editable. A refused key
// (PROJECT_TYPE_INVALID) is said under the field, the list is re-read, and
// the key is no longer offered: the producer picks again.
// =============================================================================

interface FormState {
  title: string;
  type: ProjectTypeChoice | null;
  description: string;
}

/** Where a new project goes once saved: the next wizard step, or its page. */
type AfterCreate = 'continue' | 'draft';

type SaveBody =
  | { readonly kind: 'create'; readonly data: CreateProjectInput }
  | { readonly kind: 'update'; readonly data: UpdateProjectInput };

/** saveBody: the picked type can't be said to this server (a field error). */
const SAVE_BODY_TYPE_UNSAYABLE = 'type-unsayable';
/** saveBody: the schema refused something else (the generic error). */
const SAVE_BODY_UNPARSABLE = 'unparsable';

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
  // Which button's request is in flight: that one spins, the other waits.
  const [submitting, setSubmitting] = useState<AfterCreate | null>(null);
  // Only an edit has anything to wait for; a fresh project renders at once.
  const [prefilling, setPrefilling] = useState(editingId !== null);
  // Whether this project was live when the form opened — the difference
  // between "your call went back to review" and "your draft saved".
  const [wasPublished, setWasPublished] = useState(false);
  // The live call's reviewed fields as approved, to warn before a save that
  // would send it back to review.
  const [approved, setApproved] = useState<ProjectReviewedFields | null>(null);
  // The project's type when the edit opened: kept in the picker even if
  // archived, and the baseline for "did the type change".
  const [initialType, setInitialType] = useState<ProjectTypeChoice | null>(null);
  // Keys the server refused (PROJECT_TYPE_INVALID); no longer offered.
  const [refusedTypeKeys, setRefusedTypeKeys] = useState<ReadonlySet<string>>(() => new Set());
  // How many times the producer picked a type. A server error under the
  // type stays until they pick again — not when the screen drops the
  // refused key from the form itself.
  const [typePicks, setTypePicks] = useState(0);
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const scrollRef = useRef<ScrollViewInstance>(null);
  // Round 4 (F): each field says what is wrong under it — when it is left,
  // and all of them on Save — instead of a stack of toasts.
  const formErrors = useFormErrors({
    order: PROJECT_IDENTITY_FIELDS,
    errors: projectIdentityErrors(form, t, refusedTypeKeys),
    values: { title: form.title, description: form.description, type: typePicks },
    scrollRef,
  });
  const { allowLeave } = useWizardLeaveGuard({
    step: PROJECT_WIZARD_STEPS.IDENTITY,
    isEditing: editingId !== null,
    hasUnsavedInput: hasUnsavedIdentityInput({ ...form, type: form.type?.key ?? null }),
  });

  useEffect(() => {
    if (!editingId) return;
    let cancelled = false;
    (async () => {
      try {
        const project = await getProject(editingId);
        if (cancelled) return;
        setWasPublished(project.status === 'PUBLISHED');
        const types = getProjectTypes();
        const type = choiceOfProject(project, types.index, types.support);
        setInitialType(type);
        // The location is edited on Dates & location now, which warns about
        // its own review consequence; this form compares only what it sends.
        setApproved({
          title: project.title,
          description: project.description,
          type: type.key,
        });
        setForm({
          title: project.title,
          type,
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

  const onSubmit = async (after: AfterCreate = 'continue') => {
    if (!formErrors.validate() || !form.type) return;
    // The body depends on the server (§3.7): wait for a recent check.
    setSubmitting(after);
    const { support } = await ensureProjectTypesFresh();
    setSubmitting(null);
    const body = saveBody(support);
    if (body === SAVE_BODY_TYPE_UNSAYABLE) {
      // A type this server cannot be told (a new key, and no list there).
      formErrors.showServerErrors({
        fields: { type: t(PROJECT_TYPE_ERROR_COPY.INVALID) },
        message: null,
      });
      return;
    }
    if (body === SAVE_BODY_UNPARSABLE) {
      // validate() checked these fields; anything else is not the type's fault.
      toast.showError(t('projects.new.errors.generic'));
      return;
    }
    // A live call whose title, type or description changes is hidden from
    // talent until a moderator approves it again. Say so first.
    const reviewed = { title: form.title, description: form.description, type: form.type.key };
    if (editingId && wasPublished && approved && projectEditNeedsReview(approved, reviewed)) {
      confirmSheet.show({
        title: t('projects.new.liveEditConfirmTitle'),
        message: t('projects.new.liveEditConfirmBody'),
        actions: [
          {
            label: t('projects.new.liveEditConfirmCta'),
            variant: 'primary',
            onPress: () => void save(body, after),
          },
        ],
        cancelLabel: t('common.cancel'),
      });
      return;
    }
    await save(body, after);
  };

  /** The body for this server, parsed by the shared schema. */
  const saveBody = (
    support: ProjectTypeSupport,
  ): SaveBody | typeof SAVE_BODY_TYPE_UNSAYABLE | typeof SAVE_BODY_UNPARSABLE => {
    const input = projectIdentityInput(form, {
      support,
      initial: editingId ? initialType : null,
    });
    if (!input) return SAVE_BODY_TYPE_UNSAYABLE;
    if (editingId) {
      const parsed = UpdateProjectInput.safeParse(input);
      return parsed.success ? { kind: 'update', data: parsed.data } : SAVE_BODY_UNPARSABLE;
    }
    const parsed = CreateProjectInput.safeParse(input);
    return parsed.success ? { kind: 'create', data: parsed.data } : SAVE_BODY_UNPARSABLE;
  };

  const save = async (body: SaveBody, after: AfterCreate) => {
    setSubmitting(after);
    try {
      if (editingId && body.kind === 'update') {
        const updated = await updateProject(editingId, body.data);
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
      if (body.kind !== 'create') return;
      const created = await createProject(body.data);
      // Step 1 → Step 2 (Logistics). The detail view ([id]/index.tsx) is no
      // longer the wizard exit; it's the read view + DRAFT re-entry hub.
      // Saved: the replace is not a "discard". "Save as draft" leaves it on
      // its project page, whose steps say what is still missing.
      allowLeave();
      if (after === 'draft') {
        toast.showSuccess(t('projects.new.draftSaved'));
        router.replace({ pathname: '/projects/[id]', params: { id: created.id } } as never);
        return;
      }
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
      if (err instanceof ApiError && err.code === PROJECT_ERROR_CODES.TypeInvalid) {
        // Said under the type field (below); the list is re-read, the
        // refused key is no longer offered and leaves the form, so the
        // producer picks again (or keeps the project's own type).
        const refusedKey = refusedProjectTypeKey(err) ?? form.type?.key ?? null;
        if (refusedKey) {
          const refused = new Set(refusedTypeKeys).add(refusedKey);
          setRefusedTypeKeys(refused);
          setForm((p) => ({ ...p, type: choiceAfterRefusal(p.type, initialType, refused) }));
        }
        void refreshProjectTypes();
      }
      const mapped =
        err instanceof ApiError
          ? projectSaveFormErrors(err, t, {
              fields: PROJECT_IDENTITY_FIELDS,
              aliases: { typeKey: 'type' },
            })
          : null;
      if (mapped) formErrors.showServerErrors(mapped);
      else toast.showError(t('projects.new.errors.generic'));
    } finally {
      setSubmitting(null);
    }
  };

  // Cancel abandons the composer (step 1 of the flow), Back the edit. The
  // leave guard asks first when typed input would be lost.
  const onBack = () =>
    safeBack(router, editingId ? `/projects/${editingId}` : '/(tabs)/projects');

  return (
    <ProjectPage
      title={editingId ? t('projects.new.editTitle') : t('projects.navTitles.new')}
      onBack={onBack}
      backKind={editingId ? 'back' : 'cancel'}
      bottomBar={
        <BottomBar>
          <FormMessage ref={formErrors.messageRef()} message={formErrors.message} />
          <Button
            label={editingId ? t('projects.new.saveChanges') : t('projects.new.saveAndContinue')}
            variant="primary"
            size="lg"
            fullWidth
            loading={submitting === 'continue'}
            disabled={prefilling || submitting === 'draft'}
            onPress={() => void onSubmit('continue')}
          />
          {editingId ? null : (
            <Button
              label={t('projects.new.saveDraft')}
              variant="ghost"
              size="md"
              fullWidth
              loading={submitting === 'draft'}
              disabled={submitting === 'continue'}
              onPress={() => void onSubmit('draft')}
            />
          )}
        </BottomBar>
      }
    >
      {prefilling ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      ) : (
        <KeyboardAvoider>
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={{
              flexGrow: 1,
              paddingHorizontal: space[4],
              paddingTop: space[2],
              paddingBottom: space[8],
              gap: space[6],
            }}
            keyboardShouldPersistTaps="handled"
          >
            {/* Editing a saved project's identity is not "step 1 of 4" —
                the producer came sideways, not forward through the
                composer — so it gets a line of context and no step bar.
                The page art (decision 11) leads either way. */}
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
                  <Text variant="title2" accessibilityRole="header">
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

            <ProjectTypePicker
              label={t('projects.new.typeLabel')}
              value={form.type}
              onChange={(type) => {
                setTypePicks((n) => n + 1);
                setForm((p) => ({ ...p, type }));
              }}
              keep={initialType?.key ?? null}
              exclude={refusedTypeKeys}
              error={formErrors.errorFor('type')}
              fieldRef={formErrors.fieldRef('type')}
            />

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
    </ProjectPage>
  );
}

export default withProducerRoute(NewProjectScreen);
