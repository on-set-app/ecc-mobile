import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type ScrollViewInstance } from 'react-native';

import {
  BottomBar,
  Button,
  Chip,
  ConfirmAnchor,
  Disclosure,
  FormMessage,
  Input,
  KeyboardScrollView,
  ListGroup,
  ListRow,
  Notice,
  Segment,
  Stack,
  Text,
  useConfirmSheet,
  useToast,
  useScrollUnderNavBar,
} from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { useDiscardGuard } from '@/src/design/use-discard-guard';
import { useFormErrors } from '@/src/design/use-form-errors';
import { ApiError } from '@/src/lib/api';
import { numericInput } from '@/src/lib/numeric-input';
import { roleAgeGroupOptions } from '@/src/lib/guardian-minors';
import { getProject } from '@/src/lib/project-client';
import { addRole, updateRole } from '@/src/lib/role-client';
import { roleEditNeedsReview, type RoleReviewedFields } from '@/src/lib/live-edit-review';
import {
  ROLE_FORM_FIELDS,
  ROLE_MAX_DIALECTS,
  checkRoleForm,
  makeInitialRoleForm,
  roleCreateBody,
  roleIsForMinors,
  roleSaveFailureToFormErrors,
  roleUpdateBody,
  roleViewToForm,
  type RoleFormState,
  type RoleRawPatch,
} from '@/src/lib/role-form';
import { toggleDialect } from '@/src/lib/dialect-sections';
import {
  DIALECT_LABEL_FAMILIES,
  DialectChecklist,
} from '@/src/screens/dialects/DialectChecklist';
import { withProducerRoute } from '@/src/lib/route-guard';
import {
  isRoleAddDeadlineRefusal,
  roleBuilderMode,
  ROLE_ADD_REFUSED_COPY,
} from '@/src/lib/role-add-window';
import { safeBack } from '@/src/lib/safe-back';
import { isFormDirty } from '@/src/lib/unsaved-changes';
import { verificationGateRoute } from '@/src/lib/verification-gate';
import { VERIFY_PRODUCER_ROUTE } from '@/src/lib/verification-routes';
import {
  RoleSkillPicker,
  type RoleSkillSlot,
} from '@/src/screens/projects/RoleSkillPicker';
import { ProjectPage, ProjectPageState } from '@/src/screens/projects/ProjectPage';
import { AgeGroupField, FieldBlock, RangeField } from '@/src/screens/projects/RoleFormFields';
import type { AddRoleInput, UpdateRoleInput } from '@/src/shared/dto/project';
import {
  RoleGenderValues,
  RolePayStatusValues,
  type Dialect,
  type ProjectStatus,
  type RoleGender,
  type RolePayStatus,
  type TalentCategory,
} from '@/src/shared/enums';
import { skillLabels } from '@/src/lib/skill-labels';
import {
  displayTalentCategory,
  offeredCategories,
  pickOneCategory,
  talentCategoryLabel,
} from '@/src/lib/talent-types';
import { useGuardianMinors } from '@/src/store/public-features';
import { useSkillTaxonomy } from '@/src/store/skill-taxonomy';
import { NUMBER_KEYBOARD } from '@/src/design/number-keyboard';

// =============================================================================
// RoleBuilderForm (R-07) — the design's Create role, a pushed page in the
// ProjectPage frame (Back, "Create role" / "Edit role", the bottom bar).
//   /projects/[id]/role-builder                      → create
//   /projects/[id]/role-builder?roleId=<id>          → edit
//
// One form in the design's order: role name, talent type, gender (required,
// so never behind the disclosure), how many, playing age, "Appearance &
// availability" (a disclosure: height, weight), skills and dialects, description, indicative compensation, age
// eligibility and its Notice. The trait and taxonomy groups wait for the
// backend. payAmountEgp only mounts when payStatus === 'PAID' (the explicit-
// null patch on submit guarantees the merged invariant is never violated).
// A new role on a draft goes on to Review project ("Save role" comes back
// to the project page instead); an edit, or a role on a live call, saves.
// The project's application deadline lives on the project form.
//
// Error surfacing (src/lib/role-form.ts decides, useFormErrors shows):
//   client checks, the schema check before sending, a 400's issues → under
//     their field (skills, dialects and pay status included), scrolled to;
//   anything tied to no field (409, offline, 5xx, a field not on screen)
//     → the one form message, in the bottom bar above the button.
//
// B7: while the guardian switch is on, the producer says who the role is
// for (Adults 18+ | Guardian-managed minors only). A role for minors needs
// an upper age and both ages 17 or under, and a verified account (the form
// message then offers verification). Off, nothing is asked and every save
// says ADULT, as before.
// =============================================================================

type FormState = RoleFormState;

/** What a save does next: Review project (a new role on a draft), or back to the project. */
type NextStep = 'review' | 'back';

/** Digits only (an Arabic keyboard's ٠–٩ read as 0–9), at most three: every bound the builder takes is < 1000. */
const RANGE_INPUT_MAX_DIGITS = 3;
const digitsOnly = (value: string): string =>
  numericInput(value, RANGE_INPUT_MAX_DIGITS);

/**
 * Statuses whose roles the server still lets a producer touch. PUBLISHED is
 * in the list on purpose: a live call's roles can be added and edited, and
 * the reviewed changes send it back to review (QA 2026-11-02, see
 * live-edit-review.ts); PENDING_REVIEW and CLOSED are not.
 */
const ROLE_EDITABLE_STATUSES: readonly string[] = ['DRAFT', 'REJECTED', 'PUBLISHED'];


function RoleBuilderScreen() {
  const underNavBar = useScrollUnderNavBar();
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const router = useRouter();
  const { id, roleId } = useLocalSearchParams<{ id: string; roleId?: string }>();
  const isEdit = Boolean(roleId);
  // Skill labels follow the admin-managed taxonomy.
  const { index: skillIndex } = useSkillTaxonomy();

  const [form, setForm] = useState<FormState>(makeInitialRoleForm);
  // The form as it opened (blank, or the role being edited): what
  // "unsaved" is measured against.
  const [loadedForm, setLoadedForm] = useState<FormState>(makeInitialRoleForm);
  // P-44: the role builder opened a blank "NEW ROLE" form for a project
  // sitting in moderation, where the server refuses every write. The check
  // needs the project, so the screen loads it in both modes now, not only
  // when editing an existing role.
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  // Which bottom-bar button saved: on to Review project, or back.
  const [nextStep, setNextStep] = useState<NextStep>('review');
  const [appearanceForced, setAppearanceForced] = useState(false);
  // Add stays blocked until the project is loaded (its status decides the
  // review warning); a failed load says so with a Retry.
  const [loaded, setLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  // Opened to add a role after the call's deadline day (a deep link, or a
  // list loaded before midnight): say so in place of the form.
  const [addClosed, setAddClosed] = useState(false);
  // The last refusal was a role for minors from an unverified account.
  const [offerVerify, setOfferVerify] = useState(false);
  // State lags a render behind: a double tap on Add would send twice.
  const submittingRef = useRef(false);
  const seededRef = useRef(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const guardianMinors = useGuardianMinors();
  const ageGroupOptions = roleAgeGroupOptions(guardianMinors);
  const forMinors = roleIsForMinors(form, guardianMinors);
  // Round 4 (F): every field checked when it is left, all on Add; each
  // line clears as soon as its field is fixed.
  const built = checkRoleForm(form, t, guardianMinors);
  const formErrors = useFormErrors({
    order: ROLE_FORM_FIELDS,
    errors: built.ok ? {} : built.errors,
    values: form,
    scrollRef,
  });

  // Production round 1: a PUBLISHED call's roles are editable, and a title
  // or description change sends the call back to review (same rule as the
  // project's own text, P-44). Kept so the screen can warn before it saves.
  const [projectStatus, setProjectStatus] = useState<ProjectStatus | null>(null);
  // The reviewed fields as the admin approved them; null for a new role.
  const [reviewedRole, setReviewedRole] = useState<RoleReviewedFields | null>(null);
  // New picks come from the design's 5 (TALENT_CATEGORY_CHOICES). A role
  // saved with a value they fold away (EXTRA, a modeling type) shows as its
  // chip (Actor, Model) and keeps its stored value unless another chip is
  // picked (pickOneCategory). No old-server fallback here: only a talent's
  // own profile says which server this is.
  const [heldCategory, setHeldCategory] = useState<TalentCategory | null>(null);
  const isLive = projectStatus === 'PUBLISHED';
  // Leaving with unsaved changes asks "Discard your changes?" (Back, the
  // edge swipe, Android's back); held while a save is in flight. Not while
  // the form is loading, failed to load, or closed to new roles.
  const { allowLeave } = useDiscardGuard({
    dirty: isFormDirty(loadedForm, form),
    busy: submitting,
    enabled: loaded && !addClosed,
  });

  // Load existing role on edit mode (find within the project's roles array).
  const seedFromServer = useCallback(async () => {
    if (!id || seededRef.current) return;
    try {
      const project = await getProject(id);
      // P-44 / decision G: roles can be added to a live call and edited on a
      // draft, but a project in moderation is frozen — an admin is reading
      // exactly these rows. Say so and leave, rather than let the producer
      // fill a form the server will refuse.
      if (!ROLE_EDITABLE_STATUSES.includes(project.status)) {
        toast.showError(t('projects.role.errors.frozen'), { id: 'role-frozen' });
        safeBack(router, `/projects/${id}`);
        return;
      }
      setProjectStatus(project.status);
      const mode = roleBuilderMode({ isEdit, project });
      if (mode.kind === 'addClosed') {
        // Settled: a refocus must not fetch and read it out again.
        seededRef.current = true;
        setAddClosed(true);
        // The form message (read out on iOS), in place of the form.
        formErrors.setMessage(t(mode.copy));
        return;
      }
      if (isEdit && roleId) {
        const role = project.roles.find((r) => r.id === roleId);
        if (!role) {
          formErrors.setMessage(t('projects.role.errors.notFound'));
          setLoading(false);
          return;
        }
        const seeded = roleViewToForm(role);
        setForm(seeded);
        setLoadedForm(seeded);
        setHeldCategory(role.category);
        setReviewedRole({
          title: role.title,
          description: role.description,
          gender: role.gender,
          ageMin: role.ageMin,
          ageMax: role.ageMax,
          payStatus: role.payStatus,
          payAmountEgp: role.payAmountEgp,
          heightMinCm: role.heightMinCm,
          heightMaxCm: role.heightMaxCm,
          weightMinKg: role.weightMinKg,
          weightMaxKg: role.weightMaxKg,
        });
      }
      seededRef.current = true;
      setLoaded(true);
    } catch {
      // Said on the form, next to Add, with a Retry: the form can't be
      // saved until the role and its call have loaded.
      setLoadFailed(true);
      formErrors.setMessage(t('projects.role.errors.generic'));
    } finally {
      setLoading(false);
    }
    // formErrors is a fresh object each render; its setMessage only writes
    // state and scrolls through stable refs, so the first one serves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, roleId, isEdit, router, t, toast]);

  useFocusEffect(
    useCallback(() => {
      void seedFromServer();
    }, [seedFromServer]),
  );

  const retryLoad = () => {
    setLoadFailed(false);
    formErrors.setMessage(null);
    setLoading(true);
    void seedFromServer();
  };

  // ---------------------------------------------------------------------------
  // Form helpers
  // ---------------------------------------------------------------------------
  const setField = useCallback(<K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  }, []);

  const onToggleDialect = useCallback((d: Dialect) => {
    setForm((prev) => ({
      ...prev,
      dialects: new Set(toggleDialect([...prev.dialects], d, ROLE_MAX_DIALECTS)),
    }));
  }, []);

  // The picker is a modal over one slot at a time; null means closed.
  const [openSlot, setOpenSlot] = useState<RoleSkillSlot | null>(null);

  const commitSkills = useCallback(
    (slot: RoleSkillSlot, next: readonly string[]) => {
      setForm((prev) =>
        slot === 'required'
          ? { ...prev, requiredSkills: [...next] }
          : { ...prev, preferredSkills: [...next] },
      );
      setOpenSlot(null);
    },
    [],
  );

  // ---------------------------------------------------------------------------
  // Submit
  // ---------------------------------------------------------------------------
  const onSubmit = (step: NextStep) => {
    if (!id || !loaded || addClosed || submittingRef.current) return;
    setNextStep(step);
    // Q2.11 (P-20): this used to fan every Zod issue out into its own
    // toast. Round 4 (F): the errors are under their fields only; validate()
    // brings the first into view and has the screen reader say how many.
    if (!formErrors.validate() || !built.ok) return;
    // The body is checked against the schema the server uses before it is
    // sent (and before the review warning), so a schema issue lands on its
    // field instead of being thrown out of save().
    const body = isEdit ? roleUpdateBody(built.patch, t) : roleCreateBody(built.patch, t);
    if (!body.ok) {
      formErrors.showServerErrors(body.errors);
      return;
    }

    // On a live call, adding a role or changing its title, description,
    // pay, gender or age sends the whole call back to review, and talent
    // cannot see it until it is approved. Warn before saving.
    if (needsReview(built.patch)) {
      confirmSheet.show({
        anchor: `role-save-${step}`,
        title: t('projects.role.liveEdit.confirmTitle'),
        message: t(
          isEdit ? 'projects.role.liveEdit.confirmBody' : 'projects.role.liveEdit.confirmBodyAdd',
        ),
        actions: [
          {
            label: t('projects.role.liveEdit.confirmCta'),
            variant: 'primary',
            onPress: () => void save(body.body, true, step),
          },
        ],
        cancelLabel: t('common.cancel'),
      });
      return;
    }
    void save(body.body, false, step);
  };

  const needsReview = (patch: RoleRawPatch) =>
    isLive &&
    roleEditNeedsReview(isEdit ? reviewedRole : null, {
      title: patch.title,
      description: patch.description,
      gender: patch.gender,
      ageMin: patch.ageMin ?? null,
      ageMax: patch.ageMax ?? null,
      payStatus: patch.payStatus,
      payAmountEgp: patch.payAmountEgp ?? null,
      heightMinCm: patch.heightMinCm ?? null,
      heightMaxCm: patch.heightMaxCm ?? null,
      weightMinKg: patch.weightMinKg ?? null,
      weightMaxKg: patch.weightMaxKg ?? null,
    });

  const save = async (body: AddRoleInput | UpdateRoleInput, sendsToReview: boolean, step: NextStep) => {
    if (!id || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setOfferVerify(false);
    try {
      if (isEdit && roleId) await updateRole(roleId, body as UpdateRoleInput);
      else await addRole(id, body as AddRoleInput);
      // Saved: leaving is not a discard.
      allowLeave();
      if (isLive) {
        // A live call's roles are edited from the project screen, not the
        // wizard: land back there and say what happened.
        if (sendsToReview) toast.showInfo(t('projects.role.liveEdit.backToReview'));
        else {
          toast.showSuccess(
            t(isEdit ? 'projects.role.liveEdit.saved' : 'projects.role.liveEdit.added'),
          );
        }
        router.dismissTo({ pathname: '/projects/[id]', params: { id } } as never);
        return;
      }
      // A new role on a draft: on to Review project, in this page's place
      // (Back from there is the project page).
      if (step === 'review' && !isEdit && projectStatus === 'DRAFT') {
        router.replace({ pathname: '/projects/[id]/review', params: { id } } as never);
        return;
      }
      safeBack(router, `/projects/${id}`);
    } catch (err) {
      // Released only on failure: after a save the sheet is on its way out.
      submittingRef.current = false;
      if (__DEV__ && err instanceof ApiError) {
        // The code and status only — never the body (it can carry PII).
        console.warn('[role-save] refused', err.status, err.code ?? '(no code)');
      }
      const refusal =
        err instanceof ApiError
          ? { status: err.status, code: err.code, message: err.message, params: err.params }
          : null;
      if (isRoleAddDeadlineRefusal(refusal, isEdit)) {
        // The deadline went by while the form was open: the form goes, as
        // if it had been opened after the deadline, and Add is off.
        setAddClosed(true);
        formErrors.setMessage(t(ROLE_ADD_REFUSED_COPY));
        return;
      }
      // Round 4 (F): a refusal about a field goes under it; anything else,
      // a failed request included, is the form message under Add.
      // A verification gate (for a role for minors, or any other) offers
      // the way to verification under the message, never a bare refusal.
      setOfferVerify(verificationGateRoute(refusal) !== null);
      formErrors.showServerErrors(roleSaveFailureToFormErrors(refusal, t, isEdit, forMinors));
    } finally {
      setSubmitting(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  // A pushed page in the ProjectPage frame, as Edit project: Back leading,
  // the title, and the bottom bar. A new role on a draft goes on to Review
  // project (the design's next step), with "Save role" to come back to the
  // project page; an edit, or a role added to a live call, saves.
  const backHref: Href = id ? `/projects/${id}` : '/(tabs)/projects';
  const appearanceOpen =
    Boolean(form.heightMin || form.heightMax || form.weightMin || form.weightMax) ||
    (['heightMin', 'heightMax', 'weightMin', 'weightMax'] as const).some((field) =>
      Boolean(formErrors.errorFor(field)),
    );
  // Once something in it is set or wrong, the disclosure opens (remounted
  // open) and stays so: an error is never hidden behind it.
  if (appearanceOpen && !appearanceForced) setAppearanceForced(true);
  const goesToReview = !isEdit && projectStatus === 'DRAFT';
  const blocked = loading || !loaded || addClosed;
  const title = isEdit ? t('projects.role.modal.editTitle') : t('projects.role.modal.createTitle');
  const bottomBar = (
    <BottomBar>
      <FormMessage
        ref={formErrors.messageRef()}
        message={formErrors.message}
        action={
          loadFailed
            ? { label: t('common.retry'), onPress: retryLoad }
            : offerVerify
              ? { label: t('projects.role.verifyCta'), onPress: () => router.push(VERIFY_PRODUCER_ROUTE as never) }
              : undefined
        }
      />
      {addClosed ? null : (
        <>
          <ConfirmAnchor id="role-save-review">
            <Button
              label={
                goesToReview
                  ? t('projects.role.reviewCta')
                  : isEdit
                    ? t('projects.role.modal.saveEdit')
                    : t('projects.role.modal.saveCreate')
              }
              variant="primary"
              size="lg"
              fullWidth
              loading={submitting && nextStep === 'review'}
              disabled={blocked || (submitting && nextStep !== 'review')}
              onPress={() => onSubmit('review')}
            />
          </ConfirmAnchor>
          {goesToReview ? (
            <ConfirmAnchor id="role-save-back">
              <Button
                label={t('projects.role.modal.saveCreate')}
                variant="ghost"
                size="md"
                fullWidth
                loading={submitting && nextStep === 'back'}
                disabled={blocked || (submitting && nextStep !== 'back')}
                onPress={() => onSubmit('back')}
              />
            </ConfirmAnchor>
          ) : null}
        </>
      )}
    </BottomBar>
  );

  if (addClosed || loading) {
    return (
      <ProjectPage title={title} backFallback={backHref} bottomBar={addClosed ? bottomBar : undefined}>
        {loading ? <ProjectPageState error={null} errorTitle={title} /> : null}
      </ProjectPage>
    );
  }

  const skillsSummary = (skills: readonly string[]) =>
    skills.length > 0
      ? skillLabels(skillIndex, skills, lang).join(lang === 'ar' ? '، ' : ', ')
      : t('projects.role.skills.none');

  return (
    <ProjectPage
      title={title}
      backFallback={backHref}
      bottomBar={bottomBar}
      underNavBar
      overlays={
        // Keyed on the slot so reopening always stages from the committed
        // list — a Modal that keeps its state would hand the producer back
        // the draft they just cancelled.
        openSlot ? (
          <RoleSkillPicker
            key={openSlot}
            visible
            slot={openSlot}
            value={openSlot === 'required' ? form.requiredSkills : form.preferredSkills}
            otherList={openSlot === 'required' ? form.preferredSkills : form.requiredSkills}
            onClose={() => setOpenSlot(null)}
            onDone={(next) => commitSkills(openSlot, next)}
          />
        ) : null
      }
    >
      <KeyboardScrollView
        {...underNavBar}
        ref={scrollRef}
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[8],
          gap: space[6],
        }}
        keyboardShouldPersistTaps="handled"
      >
        {isLive ? (
          <Text variant="subhead" tone="secondary">
            {t('projects.role.liveEdit.note')}
          </Text>
        ) : null}

        {/* 1. Role name, 2. Talent type, gender, then how many. */}
        <Input
          label={t('projects.role.titleLabel')}
          placeholder={t('projects.role.titlePlaceholder')}
          value={form.title}
          onChangeText={(v) => setField('title', v)}
          ref={formErrors.inputRef('title')}
          onBlur={() => formErrors.blur('title')}
          maxLength={120}
          error={formErrors.errorFor('title')}
        />
        <FieldBlock
          label={t('projects.role.categoryLabel')}
          error={formErrors.errorFor('category')}
          fieldRef={formErrors.fieldRef('category')}
          errorRef={formErrors.errorRef('category')}
        >
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
            {offeredCategories('unknown', heldCategory ? [heldCategory] : []).map((c) => (
              <Chip
                key={c}
                label={talentCategoryLabel(t, c)}
                selected={form.category !== null && displayTalentCategory(form.category) === c}
                onPress={() => setField('category', pickOneCategory(form.category, c))}
              />
            ))}
          </View>
        </FieldBlock>
        {/* Gender is required, so it sits in the open beside Talent type
            (never inside the closed disclosure) and its error shows here.
            Men or women: two views of one answer, so a segmented control
            (pilot R-07). Unset until the producer picks. */}
        <FieldBlock
          label={t('projects.role.genderLabel')}
          error={formErrors.errorFor('gender')}
          fieldRef={formErrors.fieldRef('gender')}
          errorRef={formErrors.errorRef('gender')}
        >
          <Segment<RoleGender>
            value={form.gender}
            onChange={(g) => setField('gender', g)}
            options={RoleGenderValues.map((g) => ({
              value: g,
              label: t(`projects.role.genderOptions.${g}`),
            }))}
          />
        </FieldBlock>
        <Input
          label={t('projects.role.headcountLabel')}
          value={form.headcount}
          onChangeText={(v) => setField('headcount', numericInput(v, 2))}
          keyboardType={NUMBER_KEYBOARD}
          helper={t('projects.role.headcountHelper')}
          ref={formErrors.inputRef('headcount')}
          onBlur={() => formErrors.blur('headcount')}
          error={formErrors.errorFor('headcount')}
        />

        {/* 3. Playing age. */}
        <RangeField
          label={t('projects.role.ageLabel')}
          helper={t(
            ageGroupOptions.length === 0
              ? 'projects.role.ageHelper'
              : forMinors
                ? 'projects.role.ageHelperKid'
                : 'projects.role.ageHelperAdult',
          )}
          min={form.ageMin}
          max={form.ageMax}
          minError={formErrors.errorFor('ageMin')}
          maxError={formErrors.errorFor('ageMax')}
          minRef={formErrors.inputRef('ageMin')}
          maxRef={formErrors.inputRef('ageMax')}
          onBlurMin={() => formErrors.blur('ageMin')}
          onBlurMax={() => formErrors.blur('ageMax')}
          onChangeMin={(v) => setField('ageMin', digitsOnly(v))}
          onChangeMax={(v) => setField('ageMax', digitsOnly(v))}
        />

        {/* 4. "Appearance & availability": the look the role asks for.
            Open when anything in it is set or wrong, so an error is never
            hidden behind it. */}
        <Disclosure
          key={appearanceForced ? 'appearance-open' : 'appearance'}
          title={t('projects.role.section.appearance')}
          initiallyOpen={appearanceForced}
        >
          <Stack gap={4} style={{ paddingHorizontal: space[3] + 2, paddingBottom: space[4] }}>
            {/* Decision 14: the look, optional — same two boxes as age. */}
            <RangeField
              label={t('projects.role.heightLabel')}
              min={form.heightMin}
              max={form.heightMax}
              minError={formErrors.errorFor('heightMin')}
              maxError={formErrors.errorFor('heightMax')}
              minRef={formErrors.inputRef('heightMin')}
              maxRef={formErrors.inputRef('heightMax')}
              onBlurMin={() => formErrors.blur('heightMin')}
              onBlurMax={() => formErrors.blur('heightMax')}
              onChangeMin={(v) => setField('heightMin', digitsOnly(v))}
              onChangeMax={(v) => setField('heightMax', digitsOnly(v))}
            />
            <RangeField
              label={t('projects.role.weightLabel')}
              helper={t('projects.role.lookHelper')}
              min={form.weightMin}
              max={form.weightMax}
              minError={formErrors.errorFor('weightMin')}
              maxError={formErrors.errorFor('weightMax')}
              minRef={formErrors.inputRef('weightMin')}
              maxRef={formErrors.inputRef('weightMax')}
              onBlurMin={() => formErrors.blur('weightMin')}
              onBlurMax={() => formErrors.blur('weightMax')}
              onChangeMin={(v) => setField('weightMin', digitsOnly(v))}
              onChangeMax={(v) => setField('weightMax', digitsOnly(v))}
            />
          </Stack>
        </Disclosure>

        {/* 5. Skills and dialects. Skills are facts, not chips (HIG audit
            S14): one row per slot with the chosen skills as its subtitle;
            the picker sheet does the adding and removing. Each list's error
            goes under the group (Required first); the two blocks share its
            place as their scroll target. */}
        <FieldBlock
          error={formErrors.errorFor('preferredSkills')}
          fieldRef={formErrors.fieldRef('preferredSkills')}
          errorRef={formErrors.errorRef('preferredSkills')}
        >
          <FieldBlock
            error={formErrors.errorFor('requiredSkills')}
            fieldRef={formErrors.fieldRef('requiredSkills')}
            errorRef={formErrors.errorRef('requiredSkills')}
          >
            <ListGroup footer={t('projects.role.skills.requiredHelper')}>
              <ListRow
                title={t('projects.role.skills.requiredLabel')}
                subtitle={skillsSummary(form.requiredSkills)}
                onPress={() => setOpenSlot('required')}
                accessibilityHint={t('projects.role.skills.choose')}
              />
              <ListRow
                title={t('projects.role.skills.preferredLabel')}
                subtitle={skillsSummary(form.preferredSkills)}
                onPress={() => setOpenSlot('preferred')}
                accessibilityHint={t('projects.role.skills.choose')}
              />
            </ListGroup>
          </FieldBlock>
        </FieldBlock>
        {/* Decision 12: a grouped list — Egyptian, Arabic, then Other. */}
        <View ref={formErrors.fieldRef('dialects')} collapsable={false}>
          <DialectChecklist
            labelFamily={DIALECT_LABEL_FAMILIES.ROLE}
            label={t('projects.role.dialectsLabel')}
            helper={t('projects.role.dialectsHelper')}
            error={formErrors.errorFor('dialects')}
            errorRef={formErrors.errorRef('dialects')}
            selected={form.dialects}
            onToggle={onToggleDialect}
            max={ROLE_MAX_DIALECTS}
          />
        </View>

        {/* 6. Role description. */}
        <Input
          label={t('projects.role.descriptionLabel')}
          placeholder={t('projects.role.descriptionPlaceholder')}
          value={form.description}
          onChangeText={(v) => setField('description', v.slice(0, 5000))}
          multiline
          style={{ minHeight: 120 }}
          ref={formErrors.inputRef('description')}
          onBlur={() => formErrors.blur('description')}
          error={formErrors.errorFor('description')}
        />

        {/* 7. Indicative compensation (optional). */}
        <FieldBlock
          label={t('projects.role.section.pay')}
          error={formErrors.errorFor('payStatus')}
          fieldRef={formErrors.fieldRef('payStatus')}
          errorRef={formErrors.errorRef('payStatus')}
        >
          <Segment<RolePayStatus>
            value={form.payStatus}
            onChange={(v) => {
              setField('payStatus', v);
              if (v !== 'PAID') setField('payAmountEgp', '');
            }}
            options={RolePayStatusValues.map((v) => ({
              value: v,
              label: t(`projects.role.payStatus.${v}`),
            }))}
          />
        </FieldBlock>
        {form.payStatus === 'PAID' ? (
          <Input
            label={t('projects.role.payAmountLabel')}
            prefix={t('common.currencyEgp')}
            value={form.payAmountEgp}
            onChangeText={(v) => setField('payAmountEgp', numericInput(v, 8))}
            keyboardType={NUMBER_KEYBOARD}
            helper={t('projects.role.payAmountHelper')}
            ref={formErrors.inputRef('payAmountEgp')}
            onBlur={() => formErrors.blur('payAmountEgp')}
            error={formErrors.errorFor('payAmountEgp')}
          />
        ) : null}

        {/* 8. Age eligibility (B7, while the guardian switch is on), and the
            design's closing note about minors. */}
        <AgeGroupField
          options={ageGroupOptions}
          value={form.ageGroup}
          onChange={(group) => {
            // The verify offer was for the other choice.
            setOfferVerify(false);
            setField('ageGroup', group);
          }}
          disabled={submitting}
        />
        {ageGroupOptions.length > 0 ? <Notice message={t('projects.role.ageGroupKidNote')} /> : null}
      </KeyboardScrollView>
    </ProjectPage>
  );
}

export default withProducerRoute(RoleBuilderScreen);
