import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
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
  Segment,
  Stack,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { ChecklistField } from '@/src/design/components/ChecklistField';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { getProject } from '@/src/lib/project-client';
import { addRole, updateRole } from '@/src/lib/role-client';
import { ROLE_ERROR_CODES, roleSaveErrorKind } from '@/src/lib/role-error-codes';
import { projectSaveErrorMessages } from '@/src/lib/project-save-error';
import { roleEditNeedsReview, type RoleReviewedFields } from '@/src/lib/live-edit-review';
import { adultRoleAgeBelowFloor } from '@/src/lib/role-age-rule';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import {
  RoleSkillPicker,
  type RoleSkillSlot,
} from '@/src/screens/projects/RoleSkillPicker';
import {
  AddRoleInput,
  UpdateRoleInput,
  type RoleView,
} from '@/src/shared/dto/project';
import {
  DialectValues,
  RoleGenderValues,
  RolePayStatusValues,
  TalentCategoryValues,
  type Dialect,
  type ProjectStatus,
  type RoleGender,
  type RolePayStatus,
  type TalentCategory,
} from '@/src/shared/enums';
import { skillLabel } from '@/src/shared/taxonomy/skills';

// =============================================================================
// RoleBuilderForm — full-screen modal route. Two modes:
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
  category: TalentCategory | null;
  requiredSkills: string[];
  preferredSkills: string[];
  // ON-SET Phase 9. Null means the producer did not say — which is what
  // every role written before the composer holds, and is not the same as
  // ADULT. KID is not selectable here; see the radio below.
  ageGroup: 'ADULT' | null;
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
  category: null,
  requiredSkills: [],
  preferredSkills: [],
  ageGroup: null,
  dialects: new Set(),
  payStatus: 'PAID',
  payAmountEgp: '',
  description: '',
});

function isRoleGender(value: string | null): value is RoleGender {
  return value !== null && (RoleGenderValues as readonly string[]).includes(value);
}

function roleViewToForm(role: RoleView): FormState {
  return {
    title: role.title,
    headcount: String(role.headcount),
    // OTHER and null are no longer answers a role can give; start unselected
    // so the producer has to choose before saving.
    gender: isRoleGender(role.gender) ? role.gender : null,
    ageMin: role.ageMin !== null ? String(role.ageMin) : '',
    ageMax: role.ageMax !== null ? String(role.ageMax) : '',
    category: role.category,
    requiredSkills: [...role.requiredSkills],
    preferredSkills: [...role.preferredSkills],
    // KID rows exist in the database but cannot be edited back through this
    // form, so a KID role seeds as "not said" rather than silently becoming
    // ADULT on the next save. Nothing publishes KID today.
    ageGroup: role.ageGroup === 'ADULT' ? 'ADULT' : null,
    dialects: new Set(role.dialects),
    // Legacy DEFERRED / BARTER read as UNPAID — the only other answer the
    // builder offers, and what the data migration maps them to.
    payStatus: role.payStatus === 'PAID' ? 'PAID' : 'UNPAID',
    payAmountEgp:
      role.payStatus === 'PAID' && role.payAmountEgp !== null ? String(role.payAmountEgp) : '',
    description: role.description,
  };
}

type FieldErrors = Partial<Record<keyof FormState | 'general', string>>;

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

  const [form, setForm] = useState<FormState>(makeInitialForm);
  // P-44: the role builder opened a blank "NEW ROLE" form for a project
  // sitting in moderation, where the server refuses every write. The check
  // needs the project, so the screen loads it in both modes now, not only
  // when editing an existing role.
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const seededRef = useRef(false);
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  // Production round 1: a PUBLISHED call's roles are editable, and a title
  // or description change sends the call back to review (same rule as the
  // project's own text, P-44). Kept so the screen can warn before it saves.
  const [projectStatus, setProjectStatus] = useState<ProjectStatus | null>(null);
  // The reviewed fields as the admin approved them; null for a new role.
  const [reviewedRole, setReviewedRole] = useState<RoleReviewedFields | null>(null);
  const isLive = projectStatus === 'PUBLISHED';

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
        setReviewedRole({
          title: role.title,
          description: role.description,
          gender: role.gender,
          ageMin: role.ageMin,
          ageMax: role.ageMax,
          payStatus: role.payStatus,
          payAmountEgp: role.payAmountEgp,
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
    setFieldErrors((prev) => {
      if (!(key in prev)) return prev;
      const { [key]: _drop, ...rest } = prev;
      return rest;
    });
  }, []);

  const toggleDialect = useCallback((d: Dialect) => {
    setForm((prev) => {
      const next = new Set(prev.dialects);
      if (next.has(d)) next.delete(d);
      else if (next.size < MAX_DIALECTS) next.add(d);
      return { ...prev, dialects: next };
    });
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

  const removeSkill = useCallback((slot: RoleSkillSlot, skill: string) => {
    setForm((prev) =>
      slot === 'required'
        ? { ...prev, requiredSkills: prev.requiredSkills.filter((s) => s !== skill) }
        : { ...prev, preferredSkills: prev.preferredSkills.filter((s) => s !== skill) },
    );
  }, []);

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
    if (!errors.ageMin && adultRoleAgeBelowFloor(form.ageGroup, ageMin, ageMax)) {
      errors.ageMin = t('projects.role.errors.adultAgeFloor');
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
      // safe — guarded above
      category: form.category as TalentCategory,
      requiredSkills: form.requiredSkills,
      preferredSkills: form.preferredSkills,
      // Only ever SENT as ADULT. A null here means "the producer did not
      // say", and patching that null would clear whatever the row holds —
      // including the KID value this form cannot show. Omitting leaves it
      // alone, which is the honest behaviour for a field the UI can't edit.
      ageGroup: form.ageGroup === 'ADULT' ? 'ADULT' : undefined,
      dialects: Array.from(form.dialects),
      payStatus: form.payStatus,
      payAmountEgp: form.payStatus === 'PAID' ? (payAmountEgp ?? undefined) : undefined,
      description: form.description.trim(),
    };
    return { ok: true, patch };
  };

  const onSubmit = () => {
    if (!id) return;
    setFieldErrors({});

    const built = buildPatch();
    if (!built.ok) {
      setFieldErrors(built.errors);
      // Q2.11 (P-20): this used to fan every Zod issue out into its own
      // toast as well. An empty save produced four of them, stacked over
      // the form and covering the Save button, and they stayed there after
      // the fields were fixed because a toast has no idea the form changed.
      // The inline errors already say both where and what, and they clear
      // on edit; one summary line says how many are left to look for.
      const count = Object.values(built.errors).filter(Boolean).length;
      toast.showError(t('projects.role.errors.fixFields', { count }), {
        id: 'role-builder-validation',
      });
      return;
    }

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
        // flip-without-clear. This matches §3.11 of the UX spec.
        const updatePatch = UpdateRoleInput.parse({
          ...patch,
          payAmountEgp: patch.payStatus === 'PAID' ? (patch.payAmountEgp ?? null) : null,
        });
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
      const kind = err instanceof ApiError ? roleSaveErrorKind(err) : null;
      if (kind === 'notEditable') {
        toast.showError(t('projects.role.errors.roleNotEditable'), { id: 'role-not-editable' });
      } else if (err instanceof ApiError) {
        if (kind === 'crossState') {
          // Cross-state invariant — persistent toast so the producer reads
          // the conflict before it disappears.
          toast.showServerError(
            t('projects.role.errors.crossState', { detail: err.message }),
          );
        } else if (err.code === ROLE_ERROR_CODES.AgeBelowAdult) {
          setFieldErrors((prev) => ({ ...prev, ageMin: t('projects.role.errors.adultAgeFloor') }));
          toast.showError(t('projects.role.errors.adultAgeFloor'));
        } else if (err.status === 400) {
          // Server-side Zod echo, translated (never the raw English).
          const lines = projectSaveErrorMessages(err, t);
          if (lines && lines.length > 0) toast.showErrors(lines);
          else toast.showError(t(isEdit ? 'projects.role.errors.saveEdit' : 'projects.role.errors.saveCreate'));
        } else if (err.status === 404) {
          toast.showError(t('projects.role.errors.notFound'), { id: 'role-not-found' });
        } else {
          toast.showError(t(isEdit ? 'projects.role.errors.saveEdit' : 'projects.role.errors.saveCreate'));
        }
      } else {
        toast.showError(
          isEdit
            ? t('projects.role.errors.saveEdit')
            : t('projects.role.errors.saveCreate'),
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
      {/* Header sliver — modals don't show step counter, just title + cancel */}
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingHorizontal: space[5],
          paddingTop: space[3],
          paddingBottom: space[3],
        }}
      >
        {/* Cancel (not back) — abandons the role form, so the visible label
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
        <Text variant="caption" tone="tertiary" weight="600" style={{ letterSpacing: 0.6 }}>
          {(isEdit
            ? t('projects.role.modal.editTitle')
            : t('projects.role.modal.createTitle')).toUpperCase()}
        </Text>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: space[5],
            paddingTop: space[2],
            paddingBottom: space[10],
          }}
          keyboardShouldPersistTaps="handled"
        >
          <Stack gap={5}>
            {/* SECTION 1 — basics ----------------------------------------- */}
            <SectionHeader label={t('projects.role.section.basics')} />
            {isLive ? (
              <Text variant="caption" tone="tertiary">
                {t('projects.role.liveEdit.note')}
              </Text>
            ) : null}
            <Stack gap={3}>
              <Input
                label={t('projects.role.titleLabel')}
                placeholder={t('projects.role.titlePlaceholder')}
                value={form.title}
                onChangeText={(v) => setField('title', v)}
                maxLength={120}
                error={fieldErrors.title}
              />
              <Input
                label={t('projects.role.headcountLabel')}
                value={form.headcount}
                onChangeText={(v) => setField('headcount', v.replace(/[^\d]/g, '').slice(0, 2))}
                keyboardType="numeric"
                helper={t('projects.role.headcountHelper')}
                error={fieldErrors.headcount}
              />
            </Stack>

            {/* SECTION 2 — specs ------------------------------------------ */}
            <SectionHeader label={t('projects.role.section.specs')} />
            <Stack gap={4}>
              <Stack gap={2}>
                <Text variant="label" tone="secondary">
                  {t('projects.role.genderLabel')}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                  {RoleGenderValues.map((g) => (
                    <Chip
                      key={g}
                      label={t(`projects.role.genderOptions.${g}`)}
                      selected={form.gender === g}
                      onPress={() => setField('gender', g)}
                    />
                  ))}
                </View>
                {fieldErrors.gender ? (
                  <Text variant="caption" tone="danger">
                    {fieldErrors.gender}
                  </Text>
                ) : null}
              </Stack>

              {/* Adult / Kid. KID exists in the schema and is refused at
                  every input boundary until kid accounts ship — a casting
                  call for minors that nothing downstream is built to protect
                  is worse than none, so the option is visible and locked
                  rather than hidden and forgotten. */}
              <Stack gap={2}>
                <Text variant="label" tone="secondary">
                  {t('projects.role.ageGroupLabel')}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                  <Chip
                    label={t('projects.role.ageGroupOptions.ADULT')}
                    selected={form.ageGroup === 'ADULT'}
                    onPress={() => setField('ageGroup', 'ADULT')}
                  />
                  <Chip
                    label={t('projects.role.ageGroupOptions.KID')}
                    selected={false}
                    disabled
                  />
                </View>
                <Text variant="caption" tone="tertiary">
                  {t('projects.role.ageGroupKidHelper')}
                </Text>
              </Stack>

              <Stack gap={2}>
                <Text variant="label" tone="secondary">
                  {t('projects.role.ageLabel')}
                </Text>
                <Stack direction="row" gap={3}>
                  <View style={{ flex: 1 }}>
                    <Input
                      placeholder={t('projects.role.ageMinPlaceholder')}
                      value={form.ageMin}
                      onChangeText={(v) =>
                        setField('ageMin', v.replace(/[^\d]/g, '').slice(0, 3))
                      }
                      keyboardType="numeric"
                      error={fieldErrors.ageMin}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Input
                      placeholder={t('projects.role.ageMaxPlaceholder')}
                      value={form.ageMax}
                      onChangeText={(v) =>
                        setField('ageMax', v.replace(/[^\d]/g, '').slice(0, 3))
                      }
                      keyboardType="numeric"
                      error={fieldErrors.ageMax}
                    />
                  </View>
                </Stack>
              </Stack>

              <Stack gap={2}>
                <Text variant="label" tone="secondary">
                  {t('projects.role.categoryLabel')}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                  {TalentCategoryValues.map((c) => (
                    <Chip
                      key={c}
                      label={t(`projects.role.categoryOptions.${c}`)}
                      selected={form.category === c}
                      onPress={() => setField('category', c)}
                    />
                  ))}
                </View>
                {fieldErrors.category ? (
                  <Text variant="caption" tone="danger">
                    {fieldErrors.category}
                  </Text>
                ) : null}
              </Stack>
            </Stack>

            {/* SECTION 3 — skills + dialects ------------------------------- */}
            <SectionHeader label={t('projects.role.section.skillsDialects')} />
            <Stack gap={4}>
              <SkillSlotField
                label={t('projects.role.skills.requiredLabel')}
                helper={t('projects.role.skills.requiredHelper')}
                skills={form.requiredSkills}
                lang={lang}
                onEdit={() => setOpenSlot('required')}
                onRemove={(s) => removeSkill('required', s)}
                removeLabel={(skill) => t('projects.role.skills.removeA11y', { skill })}
                editLabel={t('projects.role.skills.choose')}
                emptyLabel={t('projects.role.skills.none')}
              />

              <SkillSlotField
                label={t('projects.role.skills.preferredLabel')}
                helper={t('projects.role.skills.preferredHelper')}
                skills={form.preferredSkills}
                lang={lang}
                onEdit={() => setOpenSlot('preferred')}
                onRemove={(s) => removeSkill('preferred', s)}
                removeLabel={(skill) => t('projects.role.skills.removeA11y', { skill })}
                editLabel={t('projects.role.skills.choose')}
                emptyLabel={t('projects.role.skills.none')}
              />

              <ChecklistField<Dialect>
                label={t('projects.role.dialectsLabel')}
                helper={t('projects.role.dialectsHelper')}
                options={DialectValues.map((d) => ({
                  value: d,
                  label: t(`projects.role.dialectOptions.${d}`),
                }))}
                selected={form.dialects}
                onToggle={toggleDialect}
                max={MAX_DIALECTS}
              />
            </Stack>

            {/* SECTION 4 — pay ------------------------------------------- */}
            <SectionHeader label={t('projects.role.section.pay')} />
            <Stack gap={3}>
              <Text variant="label" tone="secondary">
                {t('projects.role.payStatusLabel')}
              </Text>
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
                  onChangeText={(v) =>
                    setField('payAmountEgp', v.replace(/[^\d]/g, '').slice(0, 8))
                  }
                  keyboardType="numeric"
                  helper={t('projects.role.payAmountHelper')}
                  error={fieldErrors.payAmountEgp}
                />
              ) : null}
            </Stack>

            {/* SECTION 5 — description ----------------------------------- */}
            <SectionHeader label={t('projects.role.section.description')} />
            <Stack gap={3}>
              <Input
                label={t('projects.role.descriptionLabel')}
                placeholder={t('projects.role.descriptionPlaceholder')}
                value={form.description}
                onChangeText={(v) => setField('description', v.slice(0, 5000))}
                multiline
                style={{ minHeight: 100, paddingTop: space[3] }}
                error={fieldErrors.description}
              />
            </Stack>
          </Stack>
        </ScrollView>
      </KeyboardAvoidingView>

      <View
        style={{
          paddingHorizontal: space[5],
          paddingBottom: space[6],
          paddingTop: space[3],
        }}
      >
        <Button
          label={
            isEdit
              ? t('projects.role.modal.saveEdit')
              : t('projects.role.modal.saveCreate')
          }
          variant="primary"
          size="lg"
          fullWidth
          loading={submitting}
          onPress={onSubmit}
        />
      </View>
      </SafeAreaView>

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

// =============================================================================
// One skill slot: the chips already chosen (each removable in place) plus the
// button that opens the picker. Values a producer typed as free text before
// the composer existed render here through skillLabel's fallback — they are
// removable but not re-addable, which is the only way to keep them from
// vanishing on the first edit of an old role.
// =============================================================================
function SkillSlotField({
  label,
  helper,
  skills,
  lang,
  editLabel,
  emptyLabel,
  onEdit,
  onRemove,
  removeLabel,
}: {
  label: string;
  helper: string;
  skills: readonly string[];
  lang: 'ar' | 'en';
  editLabel: string;
  emptyLabel: string;
  onEdit: () => void;
  onRemove: (skill: string) => void;
  removeLabel: (skill: string) => string;
}) {
  return (
    <Stack gap={2}>
      <Text variant="label" tone="secondary">
        {label}
      </Text>
      {skills.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {skills.map((s) => (
            // onPress goes to the Chip itself: a Pressable wrapped around it
            // never fired, because the Chip's own Pressable took the touch.
            <Chip
              key={s}
              label={`${skillLabel(s, lang)}  ✕`}
              selected
              size="sm"
              hitSlop={4}
              onPress={() => onRemove(s)}
              accessibilityLabel={removeLabel(skillLabel(s, lang))}
            />
          ))}
        </View>
      ) : (
        <Text variant="caption" tone="tertiary">
          {emptyLabel}
        </Text>
      )}
      <View style={{ alignSelf: 'flex-start' }}>
        <Button label={editLabel} variant="secondary" size="md" onPress={onEdit} />
      </View>
      <Text variant="caption" tone="tertiary">
        {helper}
      </Text>
    </Stack>
  );
}

function SectionHeader({ label }: { label: string }) {
  return (
    <Text
      variant="caption"
      tone="tertiary"
      weight="600"
      style={{ letterSpacing: 0.6 }}
    >
      {label.toUpperCase()}
    </Text>
  );
}

export default withProducerRoute(RoleBuilderScreen);
