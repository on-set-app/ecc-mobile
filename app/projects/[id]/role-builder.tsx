import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
  type ScrollViewInstance,
} from 'react-native';

import {
  Chip,
  FormMessage,
  Input,
  ListGroup,
  ListRow,
  SheetHeader,
  Segment,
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
import { numericInput } from '@/src/lib/numeric-input';
import { getProject } from '@/src/lib/project-client';
import { addRole, updateRole } from '@/src/lib/role-client';
import {
  isRoleAgeBelowAdult,
  roleRangeConflictField,
  roleSaveErrorKind,
  type RoleRangeMaxField,
} from '@/src/lib/role-error-codes';
import { projectSaveFormErrors } from '@/src/lib/project-save-error';
import { roleEditNeedsReview, type RoleReviewedFields } from '@/src/lib/live-edit-review';
import { roleAgeBelowFloor } from '@/src/lib/role-age-rule';
import {
  LOOK_MEASURES,
  RANGE_INPUT_ERRORS,
  ROLE_LOOK_BOUNDS,
  clearEmptyRangeSides,
  parseRangeInput,
  type LookMeasure,
  type RangeInputError,
} from '@/src/lib/role-look';
import { toggleDialect } from '@/src/lib/dialect-sections';
import { localizeRefineMessage } from '@/src/lib/zod-i18n';
import { numberRange } from '@/src/lib/bidi';
import {
  DIALECT_LABEL_FAMILIES,
  DialectChecklist,
} from '@/src/screens/dialects/DialectChecklist';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import {
  RoleSkillPicker,
  type RoleSkillSlot,
} from '@/src/screens/projects/RoleSkillPicker';
import { FieldBlock, RangeField, SectionTitle } from '@/src/screens/projects/RoleFormFields';
import {
  AddRoleInput,
  UpdateRoleInput,
  type RoleView,
} from '@/src/shared/dto/project';
import {
  ProjectStatuses,
  RoleGenderValues,
  RolePayStatusValues,
  type Dialect,
  type ProjectStatus,
  type RoleGender,
  type RolePayStatus,
  type TalentCategory,
} from '@/src/shared/enums';
import { skillLabels } from '@/src/lib/skill-labels';
import { offeredCategories } from '@/src/lib/talent-types';
import { useSkillTaxonomy } from '@/src/store/skill-taxonomy';

// =============================================================================
// RoleBuilderForm — modal route (R-07). Native bar: Cancel leading, Add or
// Save trailing; headline section titles; skills as list rows. Two modes:
//   /projects/[id]/role-builder                      → create
//   /projects/[id]/role-builder?roleId=<id>          → edit
//
// Five eyebrow-grouped sections: basics / specs / skills+dialects / pay /
// description. payAmountEgp Input only mounts when payStatus === 'PAID'
// (the conditional render is the source of truth — no animation needed
// for Sprint 2; the explicit-null patch on submit guarantees the merged
// invariant is never violated).
//
// Error surfacing:
//   400 (Zod, server or client) → field-level error props
//   409 (cross-state)           → bottom error band with colloquial preamble
// =============================================================================

interface FormState {
  title: string;
  headcount: string; // string in form, parsed to number on submit
  // Production round 1 (decision 4): a role asks for men or women and must
  // say which. Null only until the producer picks — a legacy OTHER / unset
  // row seeds as null and has to be answered before it can be saved.
  gender: RoleGender | null;
  ageMin: string;
  ageMax: string;
  // Production round 2 (decision 14): optional look ranges, empty = open.
  heightMin: string;
  heightMax: string;
  weightMin: string;
  weightMax: string;
  category: TalentCategory | null;
  requiredSkills: string[];
  preferredSkills: string[];
  dialects: Set<Dialect>;
  payStatus: RolePayStatus;
  payAmountEgp: string;
  description: string;
}

// Factory — never share mutable references (Set, []) across mounts. A const
// at module scope would be reused as the same reference across every
// useState(initial) call, leaking mutations between concurrent role-builder
// screens or between mount/unmount/remount cycles.
const MAX_DIALECTS = 5;
const MAX_PAY_EGP = 10_000_000;

const makeInitialForm = (): FormState => ({
  title: '',
  headcount: '1',
  gender: null,
  ageMin: '',
  ageMax: '',
  heightMin: '',
  heightMax: '',
  weightMin: '',
  weightMax: '',
  category: null,
  requiredSkills: [],
  preferredSkills: [],
  dialects: new Set(),
  payStatus: 'PAID',
  payAmountEgp: '',
  description: '',
});

function isRoleGender(value: string | null): value is RoleGender {
  return value !== null && (RoleGenderValues as readonly string[]).includes(value);
}

const numberText = (value: number | null): string => (value !== null ? String(value) : '');

/** Digits only (an Arabic keyboard's ٠–٩ read as 0–9), at most three: every bound the builder takes is < 1000. */
const RANGE_INPUT_MAX_DIGITS = 3;
const digitsOnly = (value: string): string =>
  numericInput(value, RANGE_INPUT_MAX_DIGITS);

/** The form boxes of each look measure. */
const LOOK_FORM_KEYS = {
  [LOOK_MEASURES.HEIGHT]: { min: 'heightMin', max: 'heightMax' },
  [LOOK_MEASURES.WEIGHT]: { min: 'weightMin', max: 'weightMax' },
} as const satisfies Record<LookMeasure, { min: keyof FormState; max: keyof FormState }>;

/** A 409 merged-range refusal, as the form box to mark. */
const CONFLICT_FORM_KEY = {
  ageMax: 'ageMax',
  heightMaxCm: 'heightMax',
  weightMaxKg: 'weightMax',
} as const satisfies Record<RoleRangeMaxField, keyof FormState>;

function roleViewToForm(role: RoleView): FormState {
  return {
    title: role.title,
    headcount: String(role.headcount),
    // OTHER and null are no longer answers a role can give; start unselected
    // so the producer has to choose before saving.
    gender: isRoleGender(role.gender) ? role.gender : null,
    ageMin: role.ageMin !== null ? String(role.ageMin) : '',
    ageMax: role.ageMax !== null ? String(role.ageMax) : '',
    heightMin: numberText(role.heightMinCm),
    heightMax: numberText(role.heightMaxCm),
    weightMin: numberText(role.weightMinKg),
    weightMax: numberText(role.weightMaxKg),
    category: role.category,
    requiredSkills: [...role.requiredSkills],
    preferredSkills: [...role.preferredSkills],
    dialects: new Set(role.dialects),
    // Legacy DEFERRED / BARTER read as UNPAID — the only other answer the
    // builder offers, and what the data migration maps them to.
    payStatus: role.payStatus === 'PAID' ? 'PAID' : 'UNPAID',
    payAmountEgp:
      role.payStatus === 'PAID' && role.payAmountEgp !== null ? String(role.payAmountEgp) : '',
    description: role.description,
  };
}

/** The fields that can carry an error, in screen order. */
const ROLE_FIELDS = [
  'title',
  'category',
  'headcount',
  'gender',
  'ageMin',
  'ageMax',
  'heightMin',
  'heightMax',
  'weightMin',
  'weightMax',
  'payAmountEgp',
  'description',
] as const satisfies readonly (keyof FormState)[];

type RoleField = (typeof ROLE_FIELDS)[number];

type FieldErrors = Partial<Record<RoleField, string>>;

/** Where the role schema's paths sit on this form. */
const ROLE_ISSUE_ALIASES: Readonly<Record<string, RoleField>> = {
  heightMinCm: 'heightMin',
  heightMaxCm: 'heightMax',
  weightMinKg: 'weightMin',
  weightMaxKg: 'weightMax',
};

/**
 * Statuses whose roles the server still lets a producer touch. PUBLISHED is
 * in the list on purpose: a live call's roles can be added and edited, and
 * the reviewed changes send it back to review (QA 2026-11-02, see
 * live-edit-review.ts); PENDING_REVIEW and CLOSED are not.
 */
const ROLE_EDITABLE_STATUSES: readonly string[] = ['DRAFT', 'REJECTED', 'PUBLISHED'];


function RoleBuilderScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme();
  const router = useRouter();
  const { id, roleId } = useLocalSearchParams<{ id: string; roleId?: string }>();
  const isEdit = Boolean(roleId);
  // Skill labels follow the admin-managed taxonomy.
  const { index: skillIndex } = useSkillTaxonomy();

  const [form, setForm] = useState<FormState>(makeInitialForm);
  // P-44: the role builder opened a blank "NEW ROLE" form for a project
  // sitting in moderation, where the server refuses every write. The check
  // needs the project, so the screen loads it in both modes now, not only
  // when editing an existing role.
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const seededRef = useRef(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  // Production round 1: a PUBLISHED call's roles are editable, and a title
  // or description change sends the call back to review (same rule as the
  // project's own text, P-44). Kept so the screen can warn before it saves.
  const [projectStatus, setProjectStatus] = useState<ProjectStatus | null>(null);
  // The reviewed fields as the admin approved them; null for a new role.
  const [reviewedRole, setReviewedRole] = useState<RoleReviewedFields | null>(null);
  // Round 4 set 3 (B1, §1.2): new picks come from the nine types. A role
  // saved with MODEL keeps it, shown as "Modeling (any type)", but MODEL is
  // never offered otherwise. No old-server fallback here: only a talent's
  // own profile says which server this is, so producers always get the
  // nine and rely on the backend deploying set 3 first.
  const [heldCategory, setHeldCategory] = useState<TalentCategory | null>(null);
  const isLive = projectStatus === 'PUBLISHED';
  // The sheet is part of the composer (wizard step 3) only on a draft; the
  // costume art marks the wizard, so a live call's role sheet goes without.
  const inWizard = projectStatus === ProjectStatuses.DRAFT;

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
      if (isEdit && roleId) {
        const role = project.roles.find((r) => r.id === roleId);
        if (!role) {
          toast.showError(t('projects.role.errors.notFound'), { id: 'role-not-found' });
          setLoading(false);
          return;
        }
        setForm(roleViewToForm(role));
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
    } catch (err) {
      toast.showError(
        err instanceof ApiError ? err.message : t('projects.role.errors.generic'),
        { id: 'role-load' },
      );
    } finally {
      setLoading(false);
    }
  }, [id, roleId, isEdit, router, t, toast]);

  useFocusEffect(
    useCallback(() => {
      void seedFromServer();
    }, [seedFromServer]),
  );

  // ---------------------------------------------------------------------------
  // Form helpers
  // ---------------------------------------------------------------------------
  const setField = useCallback(<K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  }, []);

  const onToggleDialect = useCallback((d: Dialect) => {
    setForm((prev) => ({
      ...prev,
      dialects: new Set(toggleDialect([...prev.dialects], d, MAX_DIALECTS)),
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
  // Intermediate raw shape — superset of AddRoleInput. The edit path needs
  // `payAmountEgp: number | null` (to clear the column when flipping away
  // from PAID), while the create path needs `number | undefined` (PAID's
  // amount or absent). Each consumer parses with its own Zod schema.
  type RawPatch = Omit<AddRoleInput, 'payAmountEgp'> & {
    payAmountEgp: number | null | undefined;
  };

  const buildPatch = (): { ok: true; patch: RawPatch } | { ok: false; errors: FieldErrors } => {
    const errors: FieldErrors = {};
    if (form.title.trim().length < 2 || form.title.trim().length > 120) {
      errors.title = t('projects.role.errors.title');
    }
    if (!form.category) {
      errors.category = t('projects.role.errors.category');
    }
    if (!form.gender) {
      errors.gender = t('projects.role.errors.gender');
    }
    const headcount = Number.parseInt(form.headcount, 10);
    if (!Number.isFinite(headcount) || headcount < 1 || headcount > 99) {
      errors.headcount = t('projects.role.errors.headcount');
    }
    const ageMin = form.ageMin.trim() ? Number.parseInt(form.ageMin, 10) : undefined;
    const ageMax = form.ageMax.trim() ? Number.parseInt(form.ageMax, 10) : undefined;
    if (
      (ageMin !== undefined && (Number.isNaN(ageMin) || ageMin < 0 || ageMin > 120)) ||
      (ageMax !== undefined && (Number.isNaN(ageMax) || ageMax < 0 || ageMax > 120)) ||
      (ageMin !== undefined && ageMax !== undefined && ageMin > ageMax)
    ) {
      errors.ageMin = t('projects.role.errors.ageRange');
      errors.ageMax = t('projects.role.errors.ageRange');
    }
    // Every role is 18+: each bound below the floor carries the line itself.
    if (!errors.ageMin && roleAgeBelowFloor(ageMin, undefined)) {
      errors.ageMin = t('projects.role.errors.adultAgeFloor');
    }
    if (!errors.ageMax && roleAgeBelowFloor(undefined, ageMax)) {
      errors.ageMax = t('projects.role.errors.adultAgeFloor');
    }
    // Decision 14: the look ranges, checked the way the server will.
    const lookError = (measure: LookMeasure, error: RangeInputError | null) => {
      if (error === null) return undefined;
      if (error === RANGE_INPUT_ERRORS.ORDER) return t('projects.role.errors.rangeOrder');
      const bounds = ROLE_LOOK_BOUNDS[measure];
      return t(`projects.role.errors.${measure}Bounds`, {
        range: numberRange(bounds.min, bounds.max),
      });
    };
    const height = parseRangeInput(form.heightMin, form.heightMax, ROLE_LOOK_BOUNDS.height);
    const weight = parseRangeInput(form.weightMin, form.weightMax, ROLE_LOOK_BOUNDS.weight);
    for (const [measure, range] of [
      [LOOK_MEASURES.HEIGHT, height],
      [LOOK_MEASURES.WEIGHT, weight],
    ] as const) {
      const keys = LOOK_FORM_KEYS[measure];
      const minError = lookError(measure, range.minError);
      const maxError = lookError(measure, range.maxError);
      if (minError) errors[keys.min] = minError;
      if (maxError) errors[keys.max] = maxError;
    }
    if (form.description.trim().length < 10 || form.description.trim().length > 5000) {
      errors.description = t('projects.role.errors.description');
    }
    // Production round 1: the amount is optional even when PAID — a paid
    // role without a figure reads "Paid". Only a typed value is checked, and
    // it must be positive: PAID + 0 EGP is a contradiction, not an amount.
    let payAmountEgp: number | null = null;
    if (form.payStatus === 'PAID' && form.payAmountEgp.trim()) {
      const v = Number.parseInt(form.payAmountEgp, 10);
      if (!Number.isFinite(v) || v <= 0 || v > MAX_PAY_EGP) {
        errors.payAmountEgp = t('projects.role.errors.payAmount');
      } else {
        payAmountEgp = v;
      }
    }
    if (Object.keys(errors).length > 0) return { ok: false, errors };

    const patch: RawPatch = {
      title: form.title.trim(),
      headcount,
      // safe — guarded above
      gender: form.gender as RoleGender,
      ageMin,
      ageMax,
      heightMinCm: height.min ?? undefined,
      heightMaxCm: height.max ?? undefined,
      weightMinKg: weight.min ?? undefined,
      weightMaxKg: weight.max ?? undefined,
      // safe — guarded above
      category: form.category as TalentCategory,
      requiredSkills: form.requiredSkills,
      preferredSkills: form.preferredSkills,
      // Every role is 18+ (decision 2026-11-02): there is no age group to
      // pick, so every save says ADULT — a legacy KID row becomes ADULT.
      ageGroup: 'ADULT',
      dialects: Array.from(form.dialects),
      payStatus: form.payStatus,
      payAmountEgp: form.payStatus === 'PAID' ? (payAmountEgp ?? undefined) : undefined,
      description: form.description.trim(),
    };
    return { ok: true, patch };
  };

  // Round 4 (F): every field checked when it is left, all on Save; each
  // line clears as soon as its field is fixed.
  const built = buildPatch();
  const formErrors = useFormErrors({
    order: ROLE_FIELDS,
    errors: built.ok ? {} : built.errors,
    values: form,
    scrollRef,
  });

  const onSubmit = () => {
    if (!id) return;
    // Q2.11 (P-20): this used to fan every Zod issue out into its own
    // toast. An empty save produced four of them, stacked over the form,
    // and they stayed after the fields were fixed. Round 4 (F): the errors
    // are under their fields only; validate() brings the first into view
    // and has the screen reader say how many there are.
    if (!formErrors.validate() || !built.ok) return;

    // On a live call, adding a role or changing its title, description,
    // pay, gender or age sends the whole call back to review, and talent
    // cannot see it until it is approved. Warn before saving.
    const needsReview =
      isLive &&
      roleEditNeedsReview(isEdit ? reviewedRole : null, {
        title: built.patch.title,
        description: built.patch.description,
        gender: built.patch.gender,
        ageMin: built.patch.ageMin ?? null,
        ageMax: built.patch.ageMax ?? null,
        payStatus: built.patch.payStatus,
        payAmountEgp: built.patch.payAmountEgp ?? null,
        heightMinCm: built.patch.heightMinCm ?? null,
        heightMaxCm: built.patch.heightMaxCm ?? null,
        weightMinKg: built.patch.weightMinKg ?? null,
        weightMaxKg: built.patch.weightMaxKg ?? null,
      });
    if (needsReview) {
      confirmSheet.show({
        title: t('projects.role.liveEdit.confirmTitle'),
        message: t(
          isEdit ? 'projects.role.liveEdit.confirmBody' : 'projects.role.liveEdit.confirmBodyAdd',
        ),
        actions: [
          {
            label: t('projects.role.liveEdit.confirmCta'),
            variant: 'primary',
            onPress: () => void save(built.patch, true),
          },
        ],
        cancelLabel: t('common.cancel'),
      });
      return;
    }
    void save(built.patch, false);
  };

  const save = async (patch: RawPatch, sendsToReview: boolean) => {
    if (!id) return;
    setSubmitting(true);
    try {
      if (isEdit && roleId) {
        // For PATCH we explicitly send payAmountEgp: null when not PAID so the
        // merged-state invariant on the server can never be tripped by a
        // flip-without-clear. This matches §3.11 of the UX spec. Likewise an
        // emptied age / height / weight box is sent as null: an absent key
        // would leave the stored bound in place.
        const updatePatch = UpdateRoleInput.parse(
          clearEmptyRangeSides({
            ...patch,
            payAmountEgp: patch.payStatus === 'PAID' ? (patch.payAmountEgp ?? null) : null,
          }),
        );
        await updateRole(roleId, updatePatch);
      } else {
        const createPatch = AddRoleInput.parse({
          ...patch,
          payAmountEgp: patch.payAmountEgp ?? undefined,
        });
        await addRole(id, createPatch);
      }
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
      safeBack(router, '/(tabs)/projects');
    } catch (err) {
      // Round 4 (F): a refusal about a field goes under it; one tied to no
      // field is said at the top of the form, under the Save it answers
      // (this sheet's primary action is in its bar). Only a failure — no
      // reply, a server error, a role that is gone — is a toast.
      const saveFailed = t(isEdit ? 'projects.role.errors.saveEdit' : 'projects.role.errors.saveCreate');
      const kind = err instanceof ApiError ? roleSaveErrorKind(err) : null;
      if (kind === 'notEditable') {
        formErrors.setMessage(t('projects.role.errors.roleNotEditable'));
      } else if (err instanceof ApiError) {
        if (kind === 'crossState') {
          // Cross-state invariant: a range the server checked against the
          // stored row marks its box, in the user's words; any other is
          // said above the form so it stays until the producer acts.
          const conflictField = roleRangeConflictField(err.message);
          const localized = localizeRefineMessage(err.message, t);
          formErrors.showServerErrors(
            conflictField
              ? {
                  fields: {
                    [CONFLICT_FORM_KEY[conflictField]]: localized ?? t('projects.role.errors.rangeOrder'),
                  },
                  message: null,
                }
              : {
                  fields: {},
                  message: localized ?? t('projects.role.errors.crossState', { detail: err.message }),
                },
          );
        } else if (isRoleAgeBelowAdult(err)) {
          formErrors.showServerErrors({
            fields: { ageMin: t('projects.role.errors.adultAgeFloor') },
            message: null,
          });
        } else if (err.status === 400) {
          // Server-side Zod echo, translated (never the raw English).
          const mapped = projectSaveFormErrors(err, t, {
            fields: ROLE_FIELDS,
            aliases: ROLE_ISSUE_ALIASES,
          });
          if (mapped) formErrors.showServerErrors(mapped);
          else toast.showError(saveFailed);
        } else if (err.status === 404) {
          toast.showError(t('projects.role.errors.notFound'), { id: 'role-not-found' });
        } else {
          toast.showError(saveFailed);
        }
      } else {
        toast.showError(saveFailed);
      }
    } finally {
      setSubmitting(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  // Presented as a modal: form-sheet grammar in the native bar — Cancel
  // leading, the verb trailing (Add for a new role, Save for an edit). No
  // second save button at the bottom.
  const onCancel = () => safeBack(router, '/(tabs)/projects');
  const header = (
    <SheetHeader
      title={isEdit ? t('projects.role.modal.editTitle') : t('projects.role.modal.createTitle')}
      leftAction={{ label: t('common.cancel'), onPress: onCancel }}
      rightAction={{
        label: isEdit ? t('projects.roleModal.save') : t('projects.roleModal.add'),
        emphasized: true,
        disabled: loading || submitting,
        onPress: onSubmit,
      }}
    />
  );

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        {header}
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      </View>
    );
  }

  const skillsSummary = (skills: readonly string[]) =>
    skills.length > 0
      ? skillLabels(skillIndex, skills, lang).join(lang === 'ar' ? '، ' : ', ')
      : t('projects.role.skills.none');

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {header}

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scrollRef}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{
            paddingHorizontal: space[4],
            paddingTop: space[2],
            paddingBottom: space[12],
            gap: space[8],
          }}
          keyboardShouldPersistTaps="handled"
        >
          <FormMessage ref={formErrors.messageRef()} message={formErrors.message} />

          {/* Basics ---------------------------------------------------- */}
          <Stack gap={4}>
            <WithPageIllustration kind="costume-tag" visible={inWizard}>
              <SectionTitle label={t('projects.role.section.basics')} />
            </WithPageIllustration>
            {isLive ? (
              <Text variant="footnote" tone="secondary">
                {t('projects.role.liveEdit.note')}
              </Text>
            ) : null}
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
            >
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                {offeredCategories('unknown', heldCategory ? [heldCategory] : []).map((c) => (
                  <Chip
                    key={c}
                    label={t(`projects.role.categoryOptions.${c}`, { defaultValue: c })}
                    selected={form.category === c}
                    onPress={() => setField('category', c)}
                  />
                ))}
              </View>
            </FieldBlock>
            <Input
              label={t('projects.role.headcountLabel')}
              value={form.headcount}
              onChangeText={(v) => setField('headcount', numericInput(v, 2))}
              keyboardType="numeric"
              helper={t('projects.role.headcountHelper')}
              ref={formErrors.inputRef('headcount')}
              onBlur={() => formErrors.blur('headcount')}
              error={formErrors.errorFor('headcount')}
            />
          </Stack>

          {/* Who ------------------------------------------------------- */}
          <Stack gap={4}>
            <SectionTitle label={t('projects.role.section.specs')} />
            {/* Men or women: two views of one answer, so a segmented
                control (pilot R-07). Unset until the producer picks. */}
            <FieldBlock
              label={t('projects.role.genderLabel')}
              error={formErrors.errorFor('gender')}
              fieldRef={formErrors.fieldRef('gender')}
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
            <RangeField
              label={t('projects.role.ageLabel')}
              helper={t('projects.role.ageHelper')}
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

          {/* Skills + dialects ----------------------------------------- */}
          <Stack gap={4}>
            <SectionTitle label={t('projects.role.section.skillsDialects')} />
            {/* Skills are facts, not chips (HIG audit S14): one row per slot
                with the chosen skills as its subtitle; the picker sheet does
                the adding and removing. */}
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
            {/* Decision 12: a grouped list — Egyptian, Arabic, then Other. */}
            <DialectChecklist
              labelFamily={DIALECT_LABEL_FAMILIES.ROLE}
              label={t('projects.role.dialectsLabel')}
              helper={t('projects.role.dialectsHelper')}
              selected={form.dialects}
              onToggle={onToggleDialect}
              max={MAX_DIALECTS}
            />
          </Stack>

          {/* Pay ------------------------------------------------------- */}
          <Stack gap={4}>
            <SectionTitle label={t('projects.role.section.pay')} />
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
            {form.payStatus === 'PAID' ? (
              <Input
                label={t('projects.role.payAmountLabel')}
                prefix={t('common.currencyEgp')}
                value={form.payAmountEgp}
                onChangeText={(v) => setField('payAmountEgp', numericInput(v, 8))}
                keyboardType="numeric"
                helper={t('projects.role.payAmountHelper')}
                ref={formErrors.inputRef('payAmountEgp')}
                onBlur={() => formErrors.blur('payAmountEgp')}
                error={formErrors.errorFor('payAmountEgp')}
              />
            ) : null}
          </Stack>

          {/* Description ----------------------------------------------- */}
          <Stack gap={4}>
            <SectionTitle label={t('projects.role.section.description')} />
            <Input
              accessibilityLabel={t('projects.role.descriptionLabel')}
              placeholder={t('projects.role.descriptionPlaceholder')}
              value={form.description}
              onChangeText={(v) => setField('description', v.slice(0, 5000))}
              multiline
              style={{ minHeight: 120 }}
              ref={formErrors.inputRef('description')}
              onBlur={() => formErrors.blur('description')}
              error={formErrors.errorFor('description')}
            />
          </Stack>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Keyed on the slot so reopening always stages from the committed
          list — a Modal that keeps its state would hand the producer back
          the draft they just cancelled. */}
      {openSlot ? (
        <RoleSkillPicker
          key={openSlot}
          visible
          slot={openSlot}
          value={openSlot === 'required' ? form.requiredSkills : form.preferredSkills}
          otherList={openSlot === 'required' ? form.preferredSkills : form.requiredSkills}
          onClose={() => setOpenSlot(null)}
          onDone={(next) => commitSkills(openSlot, next)}
        />
      ) : null}
    </View>
  );
}

export default withProducerRoute(RoleBuilderScreen);
