import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
} from 'react-native';

import {
  Chip,
  HeaderTextButton,
  Input,
  ListGroup,
  ListRow,
  NativeHeader,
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
import { isRoleAgeBelowAdult, roleSaveErrorKind } from '@/src/lib/role-error-codes';
import { projectSaveErrorMessages } from '@/src/lib/project-save-error';
import { roleEditNeedsReview, type RoleReviewedFields } from '@/src/lib/live-edit-review';
import { roleAgeBelowFloor } from '@/src/lib/role-age-rule';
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
        } else if (isRoleAgeBelowAdult(err)) {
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
  // Presented as a modal: form-sheet grammar in the native bar — Cancel
  // leading, the verb trailing (Add for a new role, Save for an edit). No
  // second save button at the bottom.
  const onCancel = () => safeBack(router, '/(tabs)/projects');
  const header = (
    <NativeHeader
      title={isEdit ? t('projects.role.modal.editTitle') : t('projects.role.modal.createTitle')}
      hideBack
      gestureEnabled={!submitting}
      left={() => <HeaderTextButton label={t('common.cancel')} onPress={onCancel} />}
      right={() => (
        <HeaderTextButton
          label={isEdit ? t('projects.roleModal.save') : t('projects.roleModal.add')}
          emphasized
          disabled={loading || submitting}
          onPress={onSubmit}
        />
      )}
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
      ? skills.map((s) => skillLabel(s, lang)).join(lang === 'ar' ? '، ' : ', ')
      : t('projects.role.skills.none');

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {header}

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{
            paddingHorizontal: space[4],
            paddingTop: space[2],
            paddingBottom: space[12],
            gap: space[8],
          }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Basics ---------------------------------------------------- */}
          <Stack gap={4}>
            <SectionTitle label={t('projects.role.section.basics')} />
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
              maxLength={120}
              error={fieldErrors.title}
            />
            <FieldBlock label={t('projects.role.categoryLabel')} error={fieldErrors.category}>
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
            </FieldBlock>
            <Input
              label={t('projects.role.headcountLabel')}
              value={form.headcount}
              onChangeText={(v) => setField('headcount', v.replace(/[^\d]/g, '').slice(0, 2))}
              keyboardType="numeric"
              helper={t('projects.role.headcountHelper')}
              error={fieldErrors.headcount}
            />
          </Stack>

          {/* Who ------------------------------------------------------- */}
          <Stack gap={4}>
            <SectionTitle label={t('projects.role.section.specs')} />
            {/* Men or women: two views of one answer, so a segmented
                control (pilot R-07). Unset until the producer picks. */}
            <FieldBlock label={t('projects.role.genderLabel')} error={fieldErrors.gender}>
              <Segment<RoleGender>
                value={form.gender}
                onChange={(g) => setField('gender', g)}
                options={RoleGenderValues.map((g) => ({
                  value: g,
                  label: t(`projects.role.genderOptions.${g}`),
                }))}
              />
            </FieldBlock>
            <FieldBlock label={t('projects.role.ageLabel')} helper={t('projects.role.ageHelper')}>
              <Stack direction="row" gap={3}>
                <View style={{ flex: 1 }}>
                  <Input
                    placeholder={t('projects.role.ageMinPlaceholder')}
                    accessibilityLabel={`${t('projects.role.ageLabel')}: ${t('projects.role.ageMinPlaceholder')}`}
                    value={form.ageMin}
                    onChangeText={(v) => setField('ageMin', v.replace(/[^\d]/g, '').slice(0, 3))}
                    keyboardType="numeric"
                    error={fieldErrors.ageMin}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Input
                    placeholder={t('projects.role.ageMaxPlaceholder')}
                    accessibilityLabel={`${t('projects.role.ageLabel')}: ${t('projects.role.ageMaxPlaceholder')}`}
                    value={form.ageMax}
                    onChangeText={(v) => setField('ageMax', v.replace(/[^\d]/g, '').slice(0, 3))}
                    keyboardType="numeric"
                    error={fieldErrors.ageMax}
                  />
                </View>
              </Stack>
            </FieldBlock>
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
                onChangeText={(v) => setField('payAmountEgp', v.replace(/[^\d]/g, '').slice(0, 8))}
                keyboardType="numeric"
                helper={t('projects.role.payAmountHelper')}
                error={fieldErrors.payAmountEgp}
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
              error={fieldErrors.description}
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

/** A section heading: headline, sentence case, no eyebrow (DESIGN.md). */
function SectionTitle({ label }: { label: string }) {
  return (
    <Text variant="headline" accessibilityRole="header">
      {label}
    </Text>
  );
}

/** A non-text field (chips, segment, paired inputs) with Input's label anatomy. */
function FieldBlock({
  label,
  helper,
  error,
  children,
}: {
  label: string;
  helper?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text variant="subhead" tone="secondary">
        {label}
      </Text>
      {children}
      {error ? (
        <Text variant="footnote" tone="danger">
          {error}
        </Text>
      ) : helper ? (
        <Text variant="footnote" tone="secondary">
          {helper}
        </Text>
      ) : null}
    </View>
  );
}

export default withProducerRoute(RoleBuilderScreen);
